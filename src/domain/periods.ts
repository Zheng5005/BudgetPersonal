/** A quincena: from a payday to the day before the next payday. */
export interface Period {
  /** Start date, used as the stable period key. */
  key: string;
  /** Civil date YYYY-MM-DD, inclusive. */
  start: string;
  /** Civil date YYYY-MM-DD, inclusive. */
  end: string;
  /** Calendar month (1-12) of the start date, for the monthly view. */
  month: number;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function toISO(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Number of days in a month (1-12), leap-year aware. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Add (or subtract) days to a civil date, crossing month/year boundaries. */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Clamp a payday to the last day of the month when it does not exist. */
function payDate(year: number, month: number, payday: number): string {
  return toISO(year, month, Math.min(payday, daysInMonth(year, month)));
}

function normalizePaydays(paydays: number[]): number[] {
  return [...new Set(paydays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 31))].sort(
    (a, b) => a - b,
  );
}

/**
 * All periods whose start falls in the given year. The last period extends
 * into the next year, up to the day before its first payday.
 */
export function getPeriodsForYear(year: number, paydays: number[]): Period[] {
  const days = normalizePaydays(paydays);
  if (days.length === 0) return [];

  const starts: string[] = [];
  for (let month = 1; month <= 12; month++) {
    const monthStarts = [...new Set(days.map((d) => payDate(year, month, d)))].sort();
    starts.push(...monthStarts);
  }

  const nextYearFirst = payDate(year + 1, 1, days[0]);
  return starts.map((start, i) => {
    const nextStart = i + 1 < starts.length ? starts[i + 1] : nextYearFirst;
    return {
      key: start,
      start,
      end: addDays(nextStart, -1),
      month: Number(start.slice(5, 7)),
    };
  });
}

/** Inclusive containment check on civil dates. */
export function isDateInPeriod(date: string, period: Period): boolean {
  return date >= period.start && date <= period.end;
}

/** The period containing the given date, including the previous year's tail. */
export function getCurrentPeriod(date: string, paydays: number[]): Period {
  const year = Number(date.slice(0, 4));
  const candidates = [
    ...getPeriodsForYear(year - 1, paydays),
    ...getPeriodsForYear(year, paydays),
  ];
  const found = candidates.find((p) => isDateInPeriod(date, p));
  if (!found) {
    throw new Error(`No period contains ${date} for paydays ${paydays.join(',')}`);
  }
  return found;
}

/** Today as a local civil date YYYY-MM-DD. */
export function todayISO(): string {
  const now = new Date();
  return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/**
 * Position of the period inside its calendar month (1-based) and how many
 * quincenas that month has. Paydays that do not exist in the month are clamped
 * to the last day, so two paydays may collapse into a single quincena.
 */
export function periodSlot(
  period: Period,
  paydays: number[],
): { slot: number; count: number } {
  const days = normalizePaydays(paydays);
  if (days.length === 0) return { slot: 0, count: 0 };
  const year = Number(period.start.slice(0, 4));
  const starts = [...new Set(days.map((d) => payDate(year, period.month, d)))].sort();
  const index = starts.indexOf(period.start);
  return { slot: index >= 0 ? index + 1 : 0, count: starts.length };
}

/**
 * True when the period is the first quincena of its calendar month,
 * i.e. its start is the earliest configured payday (clamped to month end).
 */
export function isFirstPeriodOfMonth(period: Period, paydays: number[]): boolean {
  return periodSlot(period, paydays).slot === 1;
}