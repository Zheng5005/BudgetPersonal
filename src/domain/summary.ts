import type { IncomeEntry, IncomeSource } from '../db/schema';
import { isDateInPeriod, type Period } from './periods';

export interface SourceSummary {
  sourceId: string;
  name: string;
  kind: 'fixed' | 'spontaneous';
  expectedCents: number;
  actualCents: number;
}

export interface IncomeSummary {
  expectedCents: number;
  actualCents: number;
  /** actual - expected; positive means more money arrived than planned. */
  differenceCents: number;
  bySource: SourceSummary[];
}

/**
 * One combined board across all sources for the given periods.
 * Expected: active fixed sources' expected amount, once per period.
 * Real: deposits dated inside any of the periods (inactive sources still
 * count their real money). Deposits with an unknown source are ignored.
 */
export function summarizeIncome(
  sources: IncomeSource[],
  entries: IncomeEntry[],
  periods: Period[],
): IncomeSummary {
  const known = new Set(sources.map((s) => s.id));
  const inPeriods = entries.filter(
    (e) => known.has(e.sourceId) && periods.some((p) => isDateInPeriod(e.date, p)),
  );

  const bySource: SourceSummary[] = sources.map((s) => {
    const expectedPerPeriod = s.active && s.kind === 'fixed' ? s.expectedCents : 0;
    const actualCents = inPeriods
      .filter((e) => e.sourceId === s.id)
      .reduce((sum, e) => sum + e.amountCents, 0);
    return {
      sourceId: s.id,
      name: s.name,
      kind: s.kind,
      expectedCents: expectedPerPeriod * periods.length,
      actualCents,
    };
  });

  const expectedCents = bySource.reduce((sum, s) => sum + s.expectedCents, 0);
  const actualCents = bySource.reduce((sum, s) => sum + s.actualCents, 0);
  return {
    expectedCents,
    actualCents,
    differenceCents: actualCents - expectedCents,
    bySource,
  };
}