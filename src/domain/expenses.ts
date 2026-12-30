import type { Expense, FixedExpense } from '../db/schema';
import { isDateInPeriod, periodSlot, type Period } from './periods';

/** An active fixed expense and the amount it is charged for the given periods. */
export interface FixedExpenseApplied {
  id: string;
  name: string;
  frequency: 'per-period' | 'monthly';
  /** 1-based quincena of the month a monthly expense is charged in. */
  periodIndex?: number;
  /** Amount charged for the given periods. */
  appliedCents: number;
}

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
  /** Active fixed expenses charged for the given periods. */
  byFixed: FixedExpenseApplied[];
  /** Loose expenses dated inside the given periods, oldest first. */
  looseInPeriods: Expense[];
}

/**
 * Number of periods where a monthly fixed expense is charged. It is charged
 * in the quincena it targets (the first one by default); when the month has
 * fewer quincenas than the target, the last quincena is charged instead, so
 * a monthly expense is never skipped.
 */
function monthlyMatches(
  fixed: FixedExpense,
  slots: { slot: number; count: number }[],
): number {
  const target = fixed.periodIndex ?? 1;
  return slots.filter(
    ({ slot, count }) => slot > 0 && slot === Math.min(target, count),
  ).length;
}

/**
 * Expenses applied to the given periods. Per-period fixed expenses are
 * charged once per period; monthly fixed expenses only in the quincena of
 * the month they target (so the monthly view charges them once).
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

  const slots = periods.map((p) => periodSlot(p, paydays));

  const byFixed: FixedExpenseApplied[] = active
    .map((f): FixedExpenseApplied => ({
      id: f.id,
      name: f.name,
      frequency: f.frequency,
      ...(f.periodIndex === undefined ? {} : { periodIndex: f.periodIndex }),
      appliedCents:
        f.frequency === 'per-period'
          ? f.amountCents * periods.length
          : f.amountCents * monthlyMatches(f, slots),
    }))
    .filter((x) => x.appliedCents > 0);

  const fixedCents = byFixed.reduce((sum, x) => sum + x.appliedCents, 0);

  const looseInPeriods = loose
    .filter((e) => periods.some((p) => isDateInPeriod(e.date, p)))
    .sort((a, b) =>
      a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? -1 : 1,
    );
  const looseCents = looseInPeriods.reduce((sum, e) => sum + e.amountCents, 0);

  return {
    perPeriodCents,
    monthlyCents,
    fixedCents,
    looseCents,
    totalCents: fixedCents + looseCents,
    byFixed,
    looseInPeriods,
  };
}

/** What is left from real income after the period's expenses. */
export function computeSurplus(actualCents: number, expenses: ExpenseSummary): number {
  return actualCents - expenses.totalCents;
}