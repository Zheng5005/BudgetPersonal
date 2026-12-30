import { describe, expect, it } from 'vitest';
import { computeSurplus, summarizeExpenses } from './expenses';
import type { Expense, FixedExpense } from '../db/schema';
import type { Period } from './periods';

const jan15: Period = { key: '2026-01-15', start: '2026-01-15', end: '2026-01-29', month: 1 };
const jan30: Period = { key: '2026-01-30', start: '2026-01-30', end: '2026-02-14', month: 1 };
const feb15: Period = { key: '2026-02-15', start: '2026-02-15', end: '2026-02-27', month: 2 };

function fixed(overrides: Partial<FixedExpense> & { id: string; amountCents: number }): FixedExpense {
  return {
    name: overrides.id,
    frequency: 'per-period',
    active: true,
    ...overrides,
  };
}

function loose(id: string, date: string, amountCents: number): Expense {
  return { id, date, description: id, amountCents };
}

describe('summarizeExpenses', () => {
  it('returns zeros with no expenses', () => {
    const s = summarizeExpenses([], [], [jan15], [15, 30]);
    expect(s.fixedCents).toBe(0);
    expect(s.looseCents).toBe(0);
    expect(s.totalCents).toBe(0);
  });

  it('charges per-period fixed expenses once per period', () => {
    const f = [fixed({ id: 'renta', amountCents: 5000 })];
    expect(summarizeExpenses(f, [], [jan15], [15, 30]).fixedCents).toBe(5000);
    expect(summarizeExpenses(f, [], [jan15, jan30], [15, 30]).fixedCents).toBe(10000);
  });

  it('charges a monthly fixed expense only in the first quincena of the month', () => {
    const f = [fixed({ id: 'renta', amountCents: 20000, frequency: 'monthly' })];
    expect(summarizeExpenses(f, [], [jan15], [15, 30]).fixedCents).toBe(20000);
    expect(summarizeExpenses(f, [], [jan30], [15, 30]).fixedCents).toBe(0);
  });

  it('charges a monthly fixed expense once in the monthly view', () => {
    const f = [fixed({ id: 'renta', amountCents: 20000, frequency: 'monthly' })];
    const s = summarizeExpenses(f, [], [jan15, jan30], [15, 30]);
    expect(s.fixedCents).toBe(20000);
  });

  it('charges monthly expenses once per month across months', () => {
    const f = [fixed({ id: 'renta', amountCents: 20000, frequency: 'monthly' })];
    const s = summarizeExpenses(f, [], [jan15, jan30, feb15], [15, 30]);
    expect(s.fixedCents).toBe(40000);
  });

  it('ignores inactive fixed expenses', () => {
    const f = [
      fixed({ id: 'a', amountCents: 5000, active: false }),
      fixed({ id: 'b', amountCents: 20000, frequency: 'monthly', active: false }),
    ];
    expect(summarizeExpenses(f, [], [jan15], [15, 30]).fixedCents).toBe(0);
  });

  it('counts loose expenses inside the periods, including boundaries', () => {
    const l = [
      loose('a', '2026-01-15', 1000),
      loose('b', '2026-01-29', 2000),
      loose('c', '2026-01-14', 9999),
      loose('d', '2026-01-30', 9999),
    ];
    const s = summarizeExpenses([], l, [jan15], [15, 30]);
    expect(s.looseCents).toBe(3000);
  });

  it('combines fixed and loose into the total', () => {
    const f = [
      fixed({ id: 'cada', amountCents: 5000 }),
      fixed({ id: 'mensual', amountCents: 20000, frequency: 'monthly' }),
    ];
    const l = [loose('a', '2026-01-20', 3000)];
    const s = summarizeExpenses(f, l, [jan15], [15, 30]);
    expect(s.perPeriodCents).toBe(5000);
    expect(s.monthlyCents).toBe(20000);
    expect(s.fixedCents).toBe(25000);
    expect(s.looseCents).toBe(3000);
    expect(s.totalCents).toBe(28000);
  });
});

describe('computeSurplus', () => {
  it('subtracts total expenses from real income', () => {
    const s = summarizeExpenses([fixed({ id: 'a', amountCents: 5000 })], [], [jan15], [15, 30]);
    expect(computeSurplus(125000, s)).toBe(120000);
  });

  it('can be negative when expenses exceed real income', () => {
    const s = summarizeExpenses([fixed({ id: 'a', amountCents: 5000 })], [], [jan15], [15, 30]);
    expect(computeSurplus(1000, s)).toBe(-4000);
  });
});