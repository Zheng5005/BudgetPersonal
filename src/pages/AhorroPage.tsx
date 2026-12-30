import { useMemo, useState } from 'react';
import { db } from '../db/schema';
import { computeSurplus, summarizeExpenses } from '../domain/expenses';
import { formatCents, parseDollarsToCents } from '../domain/money';
import { getPeriodsForYear, type Period } from '../domain/periods';
import { periodContribution, summarizeSavings } from '../domain/savings';
import { summarizeIncome } from '../domain/summary';
import { useIncomeEntries, useIncomeSources } from '../hooks/useIncome';
import { useExpenses, useFixedExpenses } from '../hooks/useExpenses';
import { useSavingsContributions } from '../hooks/useSavings';
import { useSettings } from '../hooks/useSettings';

const dayFmt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });

function fmtDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return dayFmt.format(new Date(y, m - 1, d));
}

export default function AhorroPage() {
  const settings = useSettings();
  const sources = useIncomeSources();
  const entries = useIncomeEntries();
  const fixedExpenses = useFixedExpenses();
  const looseExpenses = useExpenses();
  const contributions = useSavingsContributions();

  const [year, setYear] = useState(() => new Date().getFullYear());
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  const periods = useMemo(
    () => (settings ? getPeriodsForYear(year, settings.paydays) : []),
    [settings, year],
  );

  if (
    !settings ||
    !sources ||
    !entries ||
    !fixedExpenses ||
    !looseExpenses ||
    !contributions
  ) {
    return <p>Cargando…</p>;
  }

  const savings = summarizeSavings(contributions, periods);
  const selected = periods.find((p) => p.key === selectedKey);

  /** Surplus of the selected period alone, never negative. */
  const suggestion = selected
    ? Math.max(
        0,
        computeSurplus(
          summarizeIncome(sources, entries, [selected]).actualCents,
          summarizeExpenses(fixedExpenses, looseExpenses, [selected], settings.paydays),
        ),
      )
    : 0;

  function changeYear(delta: number) {
    setYear((y) => y + delta);
    setSelectedKey(null);
    setAmount('');
    setError(null);
  }

  const openForm = (period: Period) => {
    const cents = periodContribution(contributions, period.key);
    setSelectedKey(period.key);
    setAmount(cents > 0 ? String(cents / 100) : '');
    setError(null);
  };

  function closeForm() {
    setSelectedKey(null);
    setAmount('');
    setError(null);
  }

  async function handleSave() {
    if (!selected) return;
    const parsed = parseDollarsToCents(amount);
    if (parsed === null) {
      setError('El monto del aporte debe ser un número válido en dólares.');
      return;
    }
    if (parsed === 0) {
      await db.savingsContributions.delete(selected.key);
    } else {
      await db.savingsContributions.put({
        id: selected.key,
        periodKey: selected.key,
        amountCents: parsed,
      });
    }
    closeForm();
  }

  return (
    <section aria-labelledby="ahorro-title">
      <h2 id="ahorro-title">Ahorro</h2>

      <div className="period-toolbar">
        <div className="period-nav">
          <button type="button" onClick={() => changeYear(-1)}>
            Anterior
          </button>
          <p className="period-label" aria-live="polite">
            {year}
          </p>
          <button type="button" onClick={() => changeYear(1)}>
            Siguiente
          </button>
        </div>
      </div>

      <div className="cards">
        <div className="card" aria-label="Acumulado del año">
          <h3>Acumulado del año</h3>
          <p className="amount">{formatCents(savings.totalCents)}</p>
        </div>
      </div>

      <h3>Aporte por quincena</h3>

      {selected && (
        <div className="entry-form">
          <p>Sobrante del periodo: {formatCents(suggestion)}</p>
          <label>
            Monto del aporte
            <input
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
            />
          </label>
          <div className="form-actions">
            <button type="button" className="primary" onClick={handleSave}>
              Guardar aporte
            </button>
            <button type="button" onClick={closeForm}>
              Cancelar
            </button>
            {error && <span role="alert">{error}</span>}
          </div>
        </div>
      )}

      <ul className="ruled rows">
        {periods.map((period) => {
          const cents = periodContribution(contributions, period.key);
          return (
            <li key={period.key} aria-label={`${period.start} – ${period.end}`}>
              <span className="row-main">
                <span className="row-date">
                  {`${fmtDay(period.start)} – ${fmtDay(period.end)}`}
                </span>
                {cents > 0 ? <strong>{formatCents(cents)}</strong> : <span>—</span>}
              </span>
              <span className="row-actions">
                <button type="button" onClick={() => openForm(period)}>
                  {cents > 0 ? 'Editar' : 'Aportar'}
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
