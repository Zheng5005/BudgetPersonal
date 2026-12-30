import { useState } from 'react';
import { db, type IncomeSource } from '../db/schema';
import { formatCents, parseDollarsToCents } from '../domain/money';
import { todayISO } from '../domain/periods';
import { useIncomeEntries, useIncomeSources } from '../hooks/useIncome';

type Kind = 'fixed' | 'spontaneous';

export default function IngresosPage() {
  const sources = useIncomeSources();
  const entries = useIncomeEntries();

  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>('fixed');
  const [expected, setExpected] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);

  const [depositSource, setDepositSource] = useState('');
  const [depositDate, setDepositDate] = useState(todayISO());
  const [depositAmount, setDepositAmount] = useState('');
  const [depositNote, setDepositNote] = useState('');
  const [depositError, setDepositError] = useState<string | null>(null);

  if (!sources || !entries) return <p>Cargando…</p>;

  function resetSourceForm() {
    setName('');
    setKind('fixed');
    setExpected('');
    setEditingId(null);
  }

  async function handleSaveSource() {
    const trimmed = name.trim();
    if (!trimmed) {
      setSourceError('El nombre de la fuente es obligatorio.');
      return;
    }
    let expectedCents = 0;
    if (kind === 'fixed') {
      const parsed = parseDollarsToCents(expected);
      if (parsed === null) {
        setSourceError('El monto esperado debe ser un número válido en dólares.');
        return;
      }
      expectedCents = parsed;
    }
    const existing = editingId ? sources!.find((s) => s.id === editingId) : undefined;
    const source: IncomeSource = {
      id: editingId ?? crypto.randomUUID(),
      name: trimmed,
      kind,
      expectedCents,
      active: existing ? existing.active : true,
    };
    await db.incomeSources.put(source);
    setSourceError(null);
    resetSourceForm();
  }

  function startEdit(source: IncomeSource) {
    setEditingId(source.id);
    setName(source.name);
    setKind(source.kind);
    setExpected(source.kind === 'fixed' ? String(source.expectedCents / 100) : '');
    setSourceError(null);
  }

  async function toggleActive(source: IncomeSource) {
    await db.incomeSources.put({ ...source, active: !source.active });
  }

  async function deleteSource(source: IncomeSource) {
    const ok = confirm(
      `¿Eliminar "${source.name}"? También se eliminan sus depósitos registrados.`,
    );
    if (!ok) return;
    await db.incomeEntries.where('sourceId').equals(source.id).delete();
    await db.incomeSources.delete(source.id);
    if (editingId === source.id) resetSourceForm();
  }

  async function handleAddDeposit() {
    const sourceId = depositSource || sources![0]?.id;
    if (!sourceId) {
      setDepositError('Primero agregá una fuente de ingreso.');
      return;
    }
    const parsed = parseDollarsToCents(depositAmount);
    if (parsed === null || parsed <= 0) {
      setDepositError('El monto del depósito debe ser un número mayor que cero.');
      return;
    }
    if (!depositDate) {
      setDepositError('La fecha del depósito es obligatoria.');
      return;
    }
    await db.incomeEntries.add({
      id: crypto.randomUUID(),
      sourceId,
      date: depositDate,
      amountCents: parsed,
      ...(depositNote.trim() ? { note: depositNote.trim() } : {}),
    });
    setDepositError(null);
    setDepositAmount('');
    setDepositNote('');
  }

  const sourceName = (id: string) => sources!.find((s) => s.id === id)?.name ?? '—';

  return (
    <section aria-labelledby="ingresos-title">
      <h2 id="ingresos-title">Ingresos</h2>

      <h3>Fuentes de ingreso</h3>
      <div className="entry-form">
        <label>
          Nombre
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Sueldo, freelance…"
          />
        </label>
        <label>
          Tipo
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            <option value="fixed">Fijo</option>
            <option value="spontaneous">Espontáneo</option>
          </select>
        </label>
        {kind === 'fixed' && (
          <label>
            Monto esperado por quincena
            <input
              type="text"
              inputMode="decimal"
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
              placeholder="1000.00"
            />
          </label>
        )}
        <div className="form-actions">
          <button type="button" className="primary" onClick={handleSaveSource}>
            {editingId ? 'Guardar cambios' : 'Agregar fuente'}
          </button>
          {editingId && (
            <button type="button" onClick={resetSourceForm}>
              Cancelar
            </button>
          )}
          {sourceError && <span role="alert">{sourceError}</span>}
        </div>
      </div>

      {sources.length === 0 ? (
        <p>Todavía no hay fuentes de ingreso.</p>
      ) : (
        <ul className="ruled rows">
          {sources.map((s) => (
            <li key={s.id} aria-label={s.name}>
              <span className="row-main">
                <strong>{s.name}</strong>
                <span className="badge">{s.kind === 'fixed' ? 'Fijo' : 'Espontáneo'}</span>
                {!s.active && <span className="badge badge-off">Inactiva</span>}
              </span>
              <span className="row-amount">
                {s.kind === 'fixed' ? formatCents(s.expectedCents) : '—'}
              </span>
              <span className="row-actions">
                <button type="button" onClick={() => startEdit(s)}>
                  Editar
                </button>
                <button type="button" onClick={() => toggleActive(s)}>
                  {s.active ? 'Desactivar' : 'Activar'}
                </button>
                <button type="button" onClick={() => deleteSource(s)}>
                  Eliminar
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <h3>Depósitos</h3>
      <div className="entry-form">
        <label>
          Fuente
          <select
            value={depositSource || sources[0]?.id || ''}
            onChange={(e) => setDepositSource(e.target.value)}
          >
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fecha
          <input
            type="date"
            value={depositDate}
            onChange={(e) => setDepositDate(e.target.value)}
          />
        </label>
        <label>
          Monto
          <input
            type="text"
            inputMode="decimal"
            value={depositAmount}
            onChange={(e) => setDepositAmount(e.target.value)}
            placeholder="250.00"
          />
        </label>
        <label>
          Nota (opcional)
          <input
            type="text"
            value={depositNote}
            onChange={(e) => setDepositNote(e.target.value)}
          />
        </label>
        <div className="form-actions">
          <button type="button" className="primary" onClick={handleAddDeposit}>
            Registrar depósito
          </button>
          {depositError && <span role="alert">{depositError}</span>}
        </div>
      </div>

      {entries.length === 0 ? (
        <p>Todavía no hay depósitos.</p>
      ) : (
        <ul className="ruled rows">
          {entries.map((e) => (
            <li
              key={e.id}
              aria-label={`${e.date} ${sourceName(e.sourceId)} ${formatCents(e.amountCents)}`}
            >
              <span className="row-main">
                <span className="row-date">{e.date}</span>
                <strong>{sourceName(e.sourceId)}</strong>
                {e.note && <span className="row-note">{e.note}</span>}
              </span>
              <span className="row-amount">{formatCents(e.amountCents)}</span>
              <span className="row-actions">
                <button
                  type="button"
                  onClick={() => db.incomeEntries.delete(e.id)}
                >
                  Eliminar
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}