import type { SavingsContribution } from '../db/schema';
import type { Period } from './periods';

export interface SavingsSummary {
  /** Sum of the contributions of the given periods, in cents. */
  totalCents: number;
  /** Sum per period key, only for the keys of the given periods. */
  byPeriodKey: Record<string, number>;
}

/**
 * The savings of the given periods. Contributions of other periods (other
 * months, other years) are ignored. The upsert keeps one record per period
 * key, but the sum is defensive in case there is more than one.
 */
export function summarizeSavings(
  contributions: SavingsContribution[],
  periods: Period[],
): SavingsSummary {
  const keys = new Set(periods.map((p) => p.key));
  const byPeriodKey: Record<string, number> = {};
  let totalCents = 0;

  for (const contribution of contributions) {
    if (!keys.has(contribution.periodKey)) continue;
    byPeriodKey[contribution.periodKey] =
      (byPeriodKey[contribution.periodKey] ?? 0) + contribution.amountCents;
    totalCents += contribution.amountCents;
  }

  return { totalCents, byPeriodKey };
}

/** Amount contributed in a single period; 0 when there is no contribution. */
export function periodContribution(
  contributions: SavingsContribution[],
  periodKey: string,
): number {
  return contributions
    .filter((c) => c.periodKey === periodKey)
    .reduce((sum, c) => sum + c.amountCents, 0);
}

/** What is left from the surplus once the contribution is saved. */
export function computeFreeSurplus(
  surplusCents: number,
  contributionCents: number,
): number {
  return surplusCents - contributionCents;
}
