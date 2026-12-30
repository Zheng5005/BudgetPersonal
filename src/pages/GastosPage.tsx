import { useState } from 'react';
import { db, type FixedExpense } from '../db/schema';
import { formatCents, parseDollarsToCents } from '../domain/money';
import { todayISO } from '../domain/periods';
import { useExpenses, useFixedExpenses } from '../hooks/useExpenses';

type Frequency = 'per-period' | 'monthly';

const FREQUENCY_LABEL: Record<Frequency, string> = {
  'per-period': 'Cada quincena',
  monthly: 'Mensual',
};

export default function GastosPage() {
  const fixedExpenses = useFixedExpenses();
  const expenses = useExpenses();

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<Frequency>('per-period');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fixedError, setFixedError] = useState<string | null>(null);

  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayISO());
  const [looseAmount, setLooseAmount] = useState('');
  const [expenseError, setExpenseError] = useState<string | null>(null);

  if (!fixedExpenses || !expenses) return <p>Cargando…</p>;

  function resetFixedForm() {
    setName('');
    setAmount('');
    setFrequency('per-period');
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
    const fixed: FixedExpense = {
      id: editingId ?? crypto.randomUUID(),
      name: trimmed,
      amountCents: parsed,
      frequency,
      active: existing ? existing.active : true,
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
                <span className="badge">{FREQUENCY_LABEL[f.frequency]}</span>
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
