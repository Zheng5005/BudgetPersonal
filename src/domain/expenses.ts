import type { Expense, FixedExpense } from '../db/schema';
import { isDateInPeriod, isFirstPeriodOfMonth, type Period } from './periods';

export interface ExpenseSummary {
  /** Sum of active per-period fixed amounts (unit, before multiplying). */
  perPeriodCents: number;
  /** Sum of active monthly fixed amounts (unit, charged once per month). */
  monthlyCents: number;
  /** Fixed expenses applied to the given periods. */
  fixedCents: number;
  /** Loose expenses dated inside the given periods. */
  looseCents: number;
  totalCents: number;
}

/**
 * Expenses applied to the given periods. Per-period fixed expenses are
 * charged once per period; monthly fixed expenses only in the first
 * quincena of each month (so the monthly view charges them once).
 */
export function summarizeExpenses(
  fixed: FixedExpense[],
  loose: Expense[],
  periods: Period[],
  paydays: number[],
): ExpenseSummary {
  const active = fixed.filter((f) => f.active);
  const perPeriodCents = active
    .filter((f) => f.frequency === 'per-period')
    .reduce((sum, f) => sum + f.amountCents, 0);
  const monthlyCents = active
    .filter((f) => f.frequency === 'monthly')
    .reduce((sum, f) => sum + f.amountCents, 0);

  const firstOfMonthCount = periods.filter((p) =>
    isFirstPeriodOfMonth(p, paydays),
  ).length;
  const fixedCents = perPeriodCents * periods.length + monthlyCents * firstOfMonthCount;

  const looseCents = loose
    .filter((e) => periods.some((p) => isDateInPeriod(e.date, p)))
    .reduce((sum, e) => sum + e.amountCents, 0);

  return {
    perPeriodCents,
    monthlyCents,
    fixedCents,
    looseCents,
    totalCents: fixedCents + looseCents,
  };
}

/** What is left from real income after the period's expenses. */
export function computeSurplus(actualCents: number, expenses: ExpenseSummary): number {
  return actualCents - expenses.totalCents;
}