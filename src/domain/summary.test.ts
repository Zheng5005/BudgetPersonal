import { describe, expect, it } from 'vitest';
import { summarizeIncome } from './summary';
import type { IncomeEntry, IncomeSource } from '../db/schema';
import type { Period } from './periods';

const jan15: Period = { key: '2026-01-15', start: '2026-01-15', end: '2026-01-29', month: 1 };
const jan30: Period = { key: '2026-01-30', start: '2026-01-30', end: '2026-02-14', month: 1 };

function source(overrides: Partial<IncomeSource> & { id: string }): IncomeSource {
  return {
    name: overrides.id,
    kind: 'fixed',
    expectedCents: 0,
    active: true,
    ...overrides,
  };
}

function entry(overrides: Partial<IncomeEntry> & { id: string; sourceId: string; date: string; amountCents: number }): IncomeEntry {
  return { ...overrides };
}

describe('summarizeIncome', () => {
  it('returns zeros with no sources', () => {
    const s = summarizeIncome([], [], [jan15]);
    expect(s.expectedCents).toBe(0);
    expect(s.actualCents).toBe(0);
    expect(s.differenceCents).toBe(0);
    expect(s.bySource).toEqual([]);
  });

  it('expects the fixed amount and reports a negative difference with no deposits', () => {
    const s = summarizeIncome([source({ id: 'sueldo', expectedCents: 100000 })], [], [jan15]);
    expect(s.expectedCents).toBe(100000);
    expect(s.actualCents).toBe(0);
    expect(s.differenceCents).toBe(-100000);
  });

  it('counts deposits inside the period, including boundary dates', () => {
    const sources = [source({ id: 'sueldo', expectedCents: 100000 })];
    const entries = [
      entry({ id: 'a', sourceId: 'sueldo', date: '2026-01-15', amountCents: 50000 }),
      entry({ id: 'b', sourceId: 'sueldo', date: '2026-01-29', amountCents: 50000 }),
    ];
    const s = summarizeIncome(sources, entries, [jan15]);
    expect(s.actualCents).toBe(100000);
    expect(s.differenceCents).toBe(0);
  });

  it('excludes deposits outside the period', () => {
    const sources = [source({ id: 'sueldo', expectedCents: 100000 })];
    const entries = [
      entry({ id: 'a', sourceId: 'sueldo', date: '2026-01-14', amountCents: 50000 }),
      entry({ id: 'b', sourceId: 'sueldo', date: '2026-01-30', amountCents: 50000 }),
    ];
    const s = summarizeIncome(sources, entries, [jan15]);
    expect(s.actualCents).toBe(0);
  });

  it('spontaneous sources expect nothing but their deposits count', () => {
    const sources = [source({ id: 'freelance', kind: 'spontaneous', expectedCents: 999999 })];
    const entries = [entry({ id: 'a', sourceId: 'freelance', date: '2026-01-20', amountCents: 30000 })];
    const s = summarizeIncome(sources, entries, [jan15]);
    expect(s.expectedCents).toBe(0);
    expect(s.actualCents).toBe(30000);
    expect(s.differenceCents).toBe(30000);
  });

  it('inactive fixed sources expect nothing but their real deposits still count', () => {
    const sources = [source({ id: 'sueldo', expectedCents: 100000, active: false })];
    const entries = [entry({ id: 'a', sourceId: 'sueldo', date: '2026-01-20', amountCents: 40000 })];
    const s = summarizeIncome(sources, entries, [jan15]);
    expect(s.expectedCents).toBe(0);
    expect(s.actualCents).toBe(40000);
  });

  it('combines all sources into one board with a per-source breakdown', () => {
    const sources = [
      source({ id: 'sueldo', name: 'Sueldo', expectedCents: 100000 }),
      source({ id: 'freelance', name: 'Freelance', kind: 'spontaneous' }),
    ];
    const entries = [
      entry({ id: 'a', sourceId: 'sueldo', date: '2026-01-15', amountCents: 100000 }),
      entry({ id: 'b', sourceId: 'freelance', date: '2026-01-20', amountCents: 25000 }),
    ];
    const s = summarizeIncome(sources, entries, [jan15]);
    expect(s.expectedCents).toBe(100000);
    expect(s.actualCents).toBe(125000);
    expect(s.differenceCents).toBe(25000);
    expect(s.bySource).toEqual([
      { sourceId: 'sueldo', name: 'Sueldo', kind: 'fixed', expectedCents: 100000, actualCents: 100000 },
      { sourceId: 'freelance', name: 'Freelance', kind: 'spontaneous', expectedCents: 0, actualCents: 25000 },
    ]);
  });

  it('multiplies expected per period and spans deposits across periods in the monthly view', () => {
    const sources = [source({ id: 'sueldo', expectedCents: 100000 })];
    const entries = [
      entry({ id: 'a', sourceId: 'sueldo', date: '2026-01-15', amountCents: 100000 }),
      entry({ id: 'b', sourceId: 'sueldo', date: '2026-02-01', amountCents: 90000 }),
    ];
    const s = summarizeIncome(sources, entries, [jan15, jan30]);
    expect(s.expectedCents).toBe(200000);
    expect(s.actualCents).toBe(190000);
    expect(s.differenceCents).toBe(-10000);
    expect(s.bySource[0].expectedCents).toBe(200000);
  });

  it('ignores deposits whose source no longer exists', () => {
    const entries = [entry({ id: 'a', sourceId: 'ghost', date: '2026-01-20', amountCents: 5000 })];
    const s = summarizeIncome([], entries, [jan15]);
    expect(s.actualCents).toBe(0);
  });
});