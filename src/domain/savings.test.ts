import { describe, expect, it } from 'vitest';
import { computeFreeSurplus, periodContribution, summarizeSavings } from './savings';
import type { SavingsContribution } from '../db/schema';
import type { Period } from './periods';

const jan15: Period = { key: '2026-01-15', start: '2026-01-15', end: '2026-01-29', month: 1 };
const jan30: Period = { key: '2026-01-30', start: '2026-01-30', end: '2026-02-14', month: 1 };
const feb15: Period = { key: '2026-02-15', start: '2026-02-15', end: '2026-02-27', month: 2 };

function contribution(
  periodKey: string,
  amountCents: number,
  id = periodKey,
): SavingsContribution {
  return { id, periodKey, amountCents };
}

describe('summarizeSavings', () => {
  it('returns zero and no periods with no contributions', () => {
    expect(summarizeSavings([], [jan15, jan30])).toEqual({
      totalCents: 0,
      byPeriodKey: {},
    });
  });

  it('totals the contributions of several periods', () => {
    const contributions = [
      contribution('2026-01-15', 20000),
      contribution('2026-01-30', 30000),
      contribution('2026-02-15', 10000),
    ];
    const s = summarizeSavings(contributions, [jan15, jan30, feb15]);
    expect(s.totalCents).toBe(60000);
    expect(s.byPeriodKey).toEqual({
      '2026-01-15': 20000,
      '2026-01-30': 30000,
      '2026-02-15': 10000,
    });
  });

  it('ignores contributions of other periods and other years', () => {
    const contributions = [
      contribution('2026-01-15', 20000),
      contribution('2026-03-15', 50000),
      contribution('2025-01-15', 70000),
    ];
    const s = summarizeSavings(contributions, [jan15]);
    expect(s.totalCents).toBe(20000);
    expect(s.byPeriodKey).toEqual({ '2026-01-15': 20000 });
  });

  it('sums defensively when several records share a period key', () => {
    const contributions = [
      contribution('2026-01-15', 20000, 'a'),
      contribution('2026-01-15', 5000, 'b'),
    ];
    const s = summarizeSavings(contributions, [jan15]);
    expect(s.totalCents).toBe(25000);
    expect(s.byPeriodKey).toEqual({ '2026-01-15': 25000 });
  });
});

describe('periodContribution', () => {
  it('returns the amount contributed in the period', () => {
    const contributions = [
      contribution('2026-01-15', 20000),
      contribution('2026-01-30', 30000),
    ];
    expect(periodContribution(contributions, '2026-01-15')).toBe(20000);
    expect(periodContribution(contributions, '2026-01-30')).toBe(30000);
  });

  it('returns zero when the period has no contribution', () => {
    expect(periodContribution([], '2026-01-15')).toBe(0);
    expect(
      periodContribution([contribution('2026-01-30', 30000)], '2026-01-15'),
    ).toBe(0);
  });

  it('sums several contributions of the same period', () => {
    const contributions = [
      contribution('2026-01-15', 20000, 'a'),
      contribution('2026-01-15', 5000, 'b'),
    ];
    expect(periodContribution(contributions, '2026-01-15')).toBe(25000);
  });
});

describe('computeFreeSurplus', () => {
  it('subtracts the contribution from the surplus', () => {
    expect(computeFreeSurplus(97000, 20000)).toBe(77000);
  });

  it('can be negative when the contribution exceeds the surplus', () => {
    expect(computeFreeSurplus(5000, 20000)).toBe(-15000);
  });

  it('keeps the surplus when there is no contribution', () => {
    expect(computeFreeSurplus(97000, 0)).toBe(97000);
  });
});
