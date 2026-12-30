import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysInMonth,
  getCurrentPeriod,
  getPeriodsForYear,
  isDateInPeriod,
  isFirstPeriodOfMonth,
  periodSlot,
  todayISO,
  type Period,
} from './periods';

describe('daysInMonth', () => {
  it('returns 31 for January', () => {
    expect(daysInMonth(2026, 1)).toBe(31);
  });

  it('returns 28 for February in a non-leap year', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
  });

  it('returns 29 for February in a leap year', () => {
    expect(daysInMonth(2028, 2)).toBe(29);
  });

  it('returns 30 for April', () => {
    expect(daysInMonth(2026, 4)).toBe(30);
  });
});

describe('addDays', () => {
  it('adds days within a month', () => {
    expect(addDays('2026-01-15', 3)).toBe('2026-01-18');
  });

  it('crosses a month boundary', () => {
    expect(addDays('2026-01-30', 1)).toBe('2026-01-31');
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
  });

  it('crosses a year boundary', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('subtracts days with a negative offset', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('getPeriodsForYear', () => {
  it('builds two quincenas per month with paydays 15 and 30', () => {
    const periods = getPeriodsForYear(2026, [15, 30]);
    expect(periods).toHaveLength(24);
    expect(periods[0]).toEqual<Period>({
      key: '2026-01-15',
      start: '2026-01-15',
      end: '2026-01-29',
      month: 1,
    });
    expect(periods[1]).toEqual<Period>({
      key: '2026-01-30',
      start: '2026-01-30',
      end: '2026-02-14',
      month: 1,
    });
  });

  it('clamps a payday that does not exist in the month (Feb 2026)', () => {
    const periods = getPeriodsForYear(2026, [15, 30]);
    const feb = periods.filter((p) => p.month === 2);
    expect(feb.map((p) => p.start)).toEqual(['2026-02-15', '2026-02-28']);
    expect(feb[0].end).toBe('2026-02-27');
    expect(feb[1].end).toBe('2026-03-14');
  });

  it('clamps to Feb 29 in a leap year', () => {
    const periods = getPeriodsForYear(2028, [15, 30]);
    const feb = periods.filter((p) => p.month === 2);
    expect(feb.map((p) => p.start)).toEqual(['2028-02-15', '2028-02-29']);
  });

  it('extends the last period of the year into the next year', () => {
    const periods = getPeriodsForYear(2026, [15, 30]);
    const last = periods[periods.length - 1];
    expect(last.start).toBe('2026-12-30');
    expect(last.end).toBe('2027-01-14');
  });

  it('supports a single payday producing monthly periods', () => {
    const periods = getPeriodsForYear(2026, [1]);
    expect(periods).toHaveLength(12);
    expect(periods[0]).toEqual<Period>({
      key: '2026-01-01',
      start: '2026-01-01',
      end: '2026-01-31',
      month: 1,
    });
    expect(periods[11].end).toBe('2026-12-31');
  });

  it('sorts unsorted paydays and deduplicates them', () => {
    const periods = getPeriodsForYear(2026, [30, 15, 15]);
    expect(periods).toHaveLength(24);
    expect(periods[0].start).toBe('2026-01-15');
    expect(periods[1].start).toBe('2026-01-30');
  });

  it('covers every day from the first payday to Dec 31 exactly once', () => {
    const periods = getPeriodsForYear(2026, [15, 30]);
    const seen = new Set<string>();
    for (const p of periods) {
      let d = p.start;
      while (d <= p.end) {
        if (d.startsWith('2026')) {
          expect(seen.has(d)).toBe(false);
          seen.add(d);
        }
        d = addDays(d, 1);
      }
    }
    // Jan 1-14 belong to the previous year's last period (starts 2025-12-30).
    expect(seen.size).toBe(365 - 14);
    expect(seen.has('2026-01-15')).toBe(true);
    expect(seen.has('2026-12-31')).toBe(true);
  });
});

describe('isDateInPeriod', () => {
  const period: Period = {
    key: '2026-01-30',
    start: '2026-01-30',
    end: '2026-02-14',
    month: 1,
  };

  it('includes the start and end dates', () => {
    expect(isDateInPeriod('2026-01-30', period)).toBe(true);
    expect(isDateInPeriod('2026-02-14', period)).toBe(true);
  });

  it('excludes dates outside the period', () => {
    expect(isDateInPeriod('2026-01-29', period)).toBe(false);
    expect(isDateInPeriod('2026-02-15', period)).toBe(false);
  });
});

describe('getCurrentPeriod', () => {
  it('returns the period containing a mid-period date', () => {
    const p = getCurrentPeriod('2026-01-20', [15, 30]);
    expect(p.key).toBe('2026-01-15');
    expect(p.end).toBe('2026-01-29');
  });

  it('returns the previous year tail for early January', () => {
    const p = getCurrentPeriod('2026-01-05', [15, 30]);
    expect(p.key).toBe('2025-12-30');
    expect(p.end).toBe('2026-01-14');
  });

  it('handles the clamped February payday', () => {
    const p = getCurrentPeriod('2026-02-28', [15, 30]);
    expect(p.key).toBe('2026-02-28');
    expect(p.end).toBe('2026-03-14');
  });

  it('works with a single monthly payday', () => {
    const p = getCurrentPeriod('2026-06-10', [1]);
    expect(p.key).toBe('2026-06-01');
    expect(p.end).toBe('2026-06-30');
  });

  it('includes the payday itself', () => {
    const p = getCurrentPeriod('2026-03-15', [15, 30]);
    expect(p.key).toBe('2026-03-15');
  });
});

describe('todayISO', () => {
  it('returns the local civil date', async () => {
    const { vi } = await import('vitest');
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 5, 12, 0, 0));
    expect(todayISO()).toBe('2026-01-05');
    vi.useRealTimers();
  });
});

describe('isFirstPeriodOfMonth', () => {
  const jan15: Period = { key: '2026-01-15', start: '2026-01-15', end: '2026-01-29', month: 1 };
  const jan30: Period = { key: '2026-01-30', start: '2026-01-30', end: '2026-02-14', month: 1 };
  const feb28: Period = { key: '2026-02-28', start: '2026-02-28', end: '2026-03-14', month: 2 };

  it('identifies the first quincena of the month', () => {
    expect(isFirstPeriodOfMonth(jan15, [15, 30])).toBe(true);
    expect(isFirstPeriodOfMonth(jan30, [15, 30])).toBe(false);
  });

  it('does not treat the clamped second payday as first', () => {
    expect(isFirstPeriodOfMonth(feb28, [15, 30])).toBe(false);
  });

  it('treats a single monthly payday as always first', () => {
    expect(isFirstPeriodOfMonth(jan30, [30])).toBe(true);
    expect(isFirstPeriodOfMonth(feb28, [30])).toBe(true);
  });

  it('works with unsorted paydays', () => {
    expect(isFirstPeriodOfMonth(jan15, [30, 15])).toBe(true);
  });
});

describe('periodSlot', () => {
  const jan1: Period = { key: '2026-01-01', start: '2026-01-01', end: '2026-01-31', month: 1 };
  const jan15: Period = { key: '2026-01-15', start: '2026-01-15', end: '2026-01-29', month: 1 };
  const jan30: Period = { key: '2026-01-30', start: '2026-01-30', end: '2026-02-14', month: 1 };
  const feb28: Period = { key: '2026-02-28', start: '2026-02-28', end: '2026-03-14', month: 2 };

  it('places the first quincena of January in slot 1', () => {
    expect(periodSlot(jan15, [15, 30])).toEqual({ slot: 1, count: 2 });
  });

  it('places the second quincena of January in slot 2', () => {
    expect(periodSlot(jan30, [15, 30])).toEqual({ slot: 2, count: 2 });
  });

  it('collapses paydays that clamp to the same day (Feb 2026)', () => {
    expect(periodSlot(feb28, [30, 31])).toEqual({ slot: 1, count: 1 });
  });

  it('reports a single slot with a single payday', () => {
    expect(periodSlot(jan1, [1])).toEqual({ slot: 1, count: 1 });
  });
});