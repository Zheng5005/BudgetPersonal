import { useState } from 'react';
import { db, type FixedExpense } from '../db/schema';
import { formatCents, parseDollarsToCents } from '../domain/money';
import { todayISO } from '../domain/periods';
import { useExpenses, useFixedExpenses } from '../hooks/useExpenses';
import { useSettings } from '../hooks/useSettings';

type Frequency = 'per-period' | 'monthly';

const FREQUENCY_LABEL: Record<Frequency, string> = {
  'per-period': 'Cada quincena',
  monthly: 'Mensual',
};

const QUINCENA_LABEL: Record<number, string> = {
  1: 'Primera quincena',
  2: 'Segunda quincena',
  3: 'Tercera quincena',
  4: 'Cuarta quincena',
  5: 'Quinta quincena',
  6: 'Sexta quincena',
};

function quincenaLabel(index: number): string {
  return QUINCENA_LABEL[index] ?? `${index}ª quincena`;
}

/** Badge text: "Mensual · 2ª" when a monthly expense targets a later quincena. */
function frequencyBadge(fixed: FixedExpense): string {
  const suffix =
    fixed.frequency === 'monthly' && (fixed.periodIndex ?? 1) > 1
      ? ` · ${fixed.periodIndex}ª`
      : '';
  return `${FREQUENCY_LABEL[fixed.frequency]}${suffix}`;
}

export default function GastosPage() {
  const fixedExpenses = useFixedExpenses();
  const expenses = useExpenses();
  const settings = useSettings();

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<Frequency>('per-period');
  const [periodIndex, setPeriodIndex] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fixedError, setFixedError] = useState<string | null>(null);

  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayISO());
  const [looseAmount, setLooseAmount] = useState('');
  const [expenseError, setExpenseError] = useState<string | null>(null);

  /** Number of quincenas the configured paydays produce in a month. */
  const quincenaCount = settings ? new Set(settings.paydays).size : 0;
  const selectedIndex = quincenaCount > 0 ? Math.min(periodIndex, quincenaCount) : periodIndex;

  if (!fixedExpenses || !expenses) return <p>Cargando…</p>;

  function resetFixedForm() {
    setName('');
    setAmount('');
    setFrequency('per-period');
    setPeriodIndex(1);
    setEditingId(null);
  }

  async function handleSaveFixed() {
    const trimmed = name.trim();
    if (!trimmed) {
      setFixedError('El nombre del gasto es obligatorio.');
      return;
    }
    const parsed = parseDollarsToCents(amount);
    if (parsed === null) {
      setFixedError('El monto debe ser un número válido en dólares.');
      return;
    }
    const existing = editingId
      ? fixedExpenses!.find((f) => f.id === editingId)
      : undefined;
    const maxIndex = quincenaCount > 0 ? quincenaCount : Math.max(periodIndex, 1);
    const target = Math.min(Math.max(periodIndex, 1), maxIndex);
    const fixed: FixedExpense = {
      id: editingId ?? crypto.randomUUID(),
      name: trimmed,
      amountCents: parsed,
      frequency,
      active: existing ? existing.active : true,
      ...(frequency === 'monthly' ? { periodIndex: target } : {}),
    };
    await db.fixedExpenses.put(fixed);
    setFixedError(null);
    resetFixedForm();
  }

  function startEdit(fixed: FixedExpense) {
    setEditingId(fixed.id);
    setName(fixed.name);
    setAmount(String(fixed.amountCents / 100));
    setFrequency(fixed.frequency);
    setPeriodIndex(fixed.periodIndex ?? 1);
    setFixedError(null);
  }

  async function toggleActive(fixed: FixedExpense) {
    await db.fixedExpenses.put({ ...fixed, active: !fixed.active });
  }

  async function deleteFixed(fixed: FixedExpense) {
    await db.fixedExpenses.delete(fixed.id);
    if (editingId === fixed.id) resetFixedForm();
  }

  async function handleAddExpense() {
    const trimmed = description.trim();
    if (!trimmed) {
      setExpenseError('La descripción es obligatoria.');
      return;
    }
    const parsed = parseDollarsToCents(looseAmount);
    if (parsed === null || parsed <= 0) {
      setExpenseError('El monto del gasto debe ser un número mayor que cero.');
      return;
    }
    if (!date) {
      setExpenseError('La fecha del gasto es obligatoria.');
      return;
    }
    await db.expenses.add({
      id: crypto.randomUUID(),
      date,
      description: trimmed,
      amountCents: parsed,
    });
    setExpenseError(null);
    setDescription('');
    setLooseAmount('');
  }

  return (
    <section aria-labelledby="gastos-title">
      <h2 id="gastos-title">Gastos</h2>

      <h3>Gastos fijos</h3>
      <div className="entry-form">
        <label>
          Nombre
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alquiler, luz…"
          />
        </label>
        <label>
          Monto
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="500.00"
          />
        </label>
        <label>
          Frecuencia
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as Frequency)}
          >
            <option value="per-period">Cada quincena</option>
            <option value="monthly">Mensual</option>
          </select>
        </label>
        {frequency === 'monthly' && settings && (
          <label>
            Quincena del mes
            <select
              value={String(selectedIndex)}
              onChange={(e) => setPeriodIndex(Number(e.target.value))}
            >
              {Array.from({ length: quincenaCount }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {quincenaLabel(n)}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="form-actions">
          <button type="button" className="primary" onClick={handleSaveFixed}>
            {editingId ? 'Guardar cambios' : 'Agregar gasto fijo'}
          </button>
          {editingId && (
            <button type="button" onClick={resetFixedForm}>
              Cancelar
            </button>
          )}
          {fixedError && <span role="alert">{fixedError}</span>}
        </div>
      </div>

      {fixedExpenses.length === 0 ? (
        <p>Todavía no hay gastos fijos.</p>
      ) : (
        <ul className="ruled rows">
          {fixedExpenses.map((f) => (
            <li key={f.id} aria-label={f.name}>
              <span className="row-main">
                <strong>{f.name}</strong>
                <span className="badge">{frequencyBadge(f)}</span>
                {!f.active && <span className="badge badge-off">Inactivo</span>}
              </span>
              <span className="row-amount">{formatCents(f.amountCents)}</span>
              <span className="row-actions">
                <button type="button" onClick={() => startEdit(f)}>
                  Editar
                </button>
                <button type="button" onClick={() => toggleActive(f)}>
                  {f.active ? 'Desactivar' : 'Activar'}
                </button>
                <button type="button" onClick={() => deleteFixed(f)}>
                  Eliminar
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <h3>Gastos sueltos</h3>
      <div className="entry-form">
        <label>
          Descripción
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Supermercado…"
          />
        </label>
        <label>
          Fecha
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          Monto del gasto
          <input
            type="text"
            inputMode="decimal"
            value={looseAmount}
            onChange={(e) => setLooseAmount(e.target.value)}
            placeholder="25.00"
          />
        </label>
        <div className="form-actions">
          <button type="button" className="primary" onClick={handleAddExpense}>
            Registrar gasto
          </button>
          {expenseError && <span role="alert">{expenseError}</span>}
        </div>
      </div>

      {expenses.length === 0 ? (
        <p>Todavía no hay gastos sueltos.</p>
      ) : (
        <ul className="ruled rows">
          {expenses.map((x) => (
            <li
              key={x.id}
              aria-label={`${x.date} ${x.description} ${formatCents(x.amountCents)}`}
            >
              <span className="row-main">
                <span className="row-date">{x.date}</span>
                <strong>{x.description}</strong>
              </span>
              <span className="row-amount">{formatCents(x.amountCents)}</span>
              <span className="row-actions">
                <button
                  type="button"
                  onClick={() => db.expenses.delete(x.id)}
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
