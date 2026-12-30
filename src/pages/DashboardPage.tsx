import { useMemo, useState } from 'react';
import { computeSurplus, summarizeExpenses } from '../domain/expenses';
import { formatCents } from '../domain/money';
import {
  getCurrentPeriod,
  getPeriodsForYear,
  todayISO,
  type Period,
} from '../domain/periods';
import { summarizeIncome } from '../domain/summary';
import { computeFreeSurplus, summarizeSavings } from '../domain/savings';
import { useIncomeEntries, useIncomeSources } from '../hooks/useIncome';
import { useExpenses, useFixedExpenses } from '../hooks/useExpenses';
import { useSavingsContributions } from '../hooks/useSavings';
import { useSettings } from '../hooks/useSettings';

const dayFmt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });
const monthFmt = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' });

function fmtDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return dayFmt.format(new Date(y, m - 1, d));
}

type View = 'quincena' | 'mes';

const FIXED_FREQUENCY_LABEL: Record<'per-period' | 'monthly', string> = {
  'per-period': 'Cada quincena',
  monthly: 'Mensual',
};

/** Badge text: "Mensual · 2ª" when a monthly expense targets a later quincena. */
function fixedBadge(fixed: { frequency: 'per-period' | 'monthly'; periodIndex?: number }): string {
  const suffix =
    fixed.frequency === 'monthly' && (fixed.periodIndex ?? 1) > 1
      ? ` · ${fixed.periodIndex}ª`
      : '';
  return `${FIXED_FREQUENCY_LABEL[fixed.frequency]}${suffix}`;
}

export default function DashboardPage() {
  const settings = useSettings();
  const sources = useIncomeSources();
  const entries = useIncomeEntries();
  const fixedExpenses = useFixedExpenses();
  const looseExpenses = useExpenses();
  const contributions = useSavingsContributions();
  const [view, setView] = useState<View>('quincena');
  const [periodKey, setPeriodKey] = useState<string | null>(null);
  const [monthAnchor, setMonthAnchor] = useState<{ year: number; month: number } | null>(null);

  const paydays = settings?.paydays;
  const currentKey = settings
    ? getCurrentPeriod(todayISO(), settings.paydays).key
    : null;
  const selectedKey = periodKey ?? currentKey;
  const allPeriods = useMemo(() => {
    if (!paydays || !selectedKey) return [];
    const year = Number(selectedKey.slice(0, 4));
    return [
      ...getPeriodsForYear(year - 1, paydays),
      ...getPeriodsForYear(year, paydays),
      ...getPeriodsForYear(year + 1, paydays),
    ];
  }, [paydays, selectedKey]);

  if (
    !settings ||
    !sources ||
    !entries ||
    !fixedExpenses ||
    !looseExpenses ||
    !contributions
  )
    return <p>Cargando…</p>;

  const current = getCurrentPeriod(todayISO(), settings.paydays);
  const index = allPeriods.findIndex((p) => p.key === selectedKey);
  const selected: Period = index >= 0 ? allPeriods[index] : current;
  const month = monthAnchor ?? {
    year: Number(selected.start.slice(0, 4)),
    month: selected.month,
  };

  const periods =
    view === 'quincena'
      ? [selected]
      : getPeriodsForYear(month.year, settings.paydays).filter((p) => p.month === month.month);
  const summary = summarizeIncome(sources, entries, periods);
  const expenseSummary = summarizeExpenses(fixedExpenses, looseExpenses, periods, settings.paydays);
  const savings = summarizeSavings(contributions, periods);
  const surplus = computeFreeSurplus(
    computeSurplus(summary.actualCents, expenseSummary),
    savings.totalCents,
  );

  const label =
    view === 'quincena'
      ? `${fmtDay(selected.start)} – ${fmtDay(selected.end)} ${selected.end.slice(0, 4)}`
      : monthFmt.format(new Date(month.year, month.month - 1, 1));

  function goPrev() {
    if (view === 'quincena') {
      if (index > 0) setPeriodKey(allPeriods[index - 1].key);
    } else {
      setMonthAnchor(
        month.month === 1
          ? { year: month.year - 1, month: 12 }
          : { year: month.year, month: month.month - 1 },
      );
    }
  }

  function goNext() {
    if (view === 'quincena') {
      if (index >= 0 && index < allPeriods.length - 1) setPeriodKey(allPeriods[index + 1].key);
    } else {
      setMonthAnchor(
        month.month === 12
          ? { year: month.year + 1, month: 1 }
          : { year: month.year, month: month.month + 1 },
      );
    }
  }

  function switchView(next: View) {
    if (next === 'mes') {
      setMonthAnchor({
        year: Number(selected.start.slice(0, 4)),
        month: selected.month,
      });
    }
    setView(next);
  }

  const diff = summary.differenceCents;

  return (
    <section aria-labelledby="dashboard-title">
      <h2 id="dashboard-title">Dashboard</h2>

      <div className="period-toolbar">
        <div className="view-toggle" role="group" aria-label="Vista">
          <button
            type="button"
            aria-pressed={view === 'quincena'}
            onClick={() => switchView('quincena')}
          >
            Quincena
          </button>
          <button
            type="button"
            aria-pressed={view === 'mes'}
            onClick={() => switchView('mes')}
          >
            Mes
          </button>
        </div>
        <div className="period-nav">
          <button type="button" onClick={goPrev} disabled={view === 'quincena' && index <= 0}>
            Anterior
          </button>
          <p className="period-label" aria-live="polite">
            {label}
          </p>
          <button type="button" onClick={goNext}>
            Siguiente
          </button>
        </div>
      </div>

      <div className="cards">
        <div className="card" aria-label="Esperado">
          <h3>Esperado</h3>
          <p className="amount">{formatCents(summary.expectedCents)}</p>
        </div>
        <div className="card" aria-label="Real">
          <h3>Real</h3>
          <p className="amount">{formatCents(summary.actualCents)}</p>
        </div>
        <div className="card" aria-label="Diferencia">
          <h3>Diferencia</h3>
          <p className={`amount ${diff >= 0 ? 'pos' : 'neg'}`}>
            {diff >= 0 ? '+' : '-'}
            {formatCents(Math.abs(diff))}
          </p>
        </div>
        <div className="card" aria-label="Gastos">
          <h3>Gastos</h3>
          <p className="amount">{formatCents(expenseSummary.totalCents)}</p>
        </div>
        <div className="card" aria-label="Ahorro">
          <h3>Ahorro</h3>
          <p className="amount">{formatCents(savings.totalCents)}</p>
        </div>
        <div className="card" aria-label="Sobrante">
          <h3>Sobrante</h3>
          <p className={`amount ${surplus >= 0 ? 'pos' : 'neg'}`}>
            {formatCents(surplus)}
          </p>
        </div>
      </div>

      {sources.length === 0 ? (
        <p>Agregá fuentes de ingreso para ver tu presupuesto.</p>
      ) : (
        <>
          <h3>Por fuente</h3>
          <div className="rows-head">
            <span className="row-main">Fuente</span>
            <span className="row-amount">Esperado</span>
            <span className="row-amount">Real</span>
          </div>
          <ul className="ruled rows">
            {summary.bySource.map((s) => (
              <li key={s.sourceId} aria-label={s.name}>
                <span className="row-main">
                  <strong>{s.name}</strong>
                  <span className="badge">
                    {s.kind === 'fixed' ? 'Fijo' : 'Espontáneo'}
                  </span>
                </span>
                <span className="row-amount" title="Esperado">
                  {s.kind === 'fixed' ? formatCents(s.expectedCents) : '—'}
                </span>
                <span className="row-amount" title="Real">
                  {formatCents(s.actualCents)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>Gastos del periodo</h3>
      {expenseSummary.byFixed.length === 0 && expenseSummary.looseInPeriods.length === 0 ? (
        <p>No hay gastos en este periodo.</p>
      ) : (
        <>
          <div className="rows-head">
            <span className="row-main">Concepto</span>
            <span className="row-amount">Monto</span>
          </div>
          <ul className="ruled rows">
          {expenseSummary.byFixed.map((f) => (
            <li key={f.id} aria-label={f.name}>
              <span className="row-main">
                <strong>{f.name}</strong>
                <span className="badge">{fixedBadge(f)}</span>
              </span>
              <span className="row-amount">{formatCents(f.appliedCents)}</span>
            </li>
          ))}
          {expenseSummary.looseInPeriods.map((e) => (
            <li
              key={e.id}
              aria-label={`${e.date} ${e.description} ${formatCents(e.amountCents)}`}
            >
              <span className="row-main">
                <span className="row-date">{e.date}</span>
                <strong>{e.description}</strong>
              </span>
              <span className="row-amount">{formatCents(e.amountCents)}</span>
            </li>
          ))}
          <li aria-label="Total">
            <span className="row-main">
              <strong>Total</strong>
            </span>
            <span className="row-amount">{formatCents(expenseSummary.totalCents)}</span>
          </li>
          </ul>
        </>
      )}
    </section>
  );
}