import { describe, expect, it } from 'vitest';
import { formatCents, parseDollarsToCents } from './money';

describe('formatCents', () => {
  it('formats whole dollars in en-US USD', () => {
    expect(formatCents(123400)).toBe('$1,234.00');
  });

  it('formats cents with two decimals', () => {
    expect(formatCents(100050)).toBe('$1,000.50');
  });

  it('formats zero', () => {
    expect(formatCents(0)).toBe('$0.00');
  });

  it('formats a single cent', () => {
    expect(formatCents(1)).toBe('$0.01');
  });

  it('formats large amounts with thousands separators', () => {
    expect(formatCents(123456789)).toBe('$1,234,567.89');
  });
});

describe('parseDollarsToCents', () => {
  it('parses a plain decimal amount', () => {
    expect(parseDollarsToCents('1234.56')).toBe(123456);
  });

  it('parses an integer amount', () => {
    expect(parseDollarsToCents('100')).toBe(10000);
  });

  it('parses one decimal digit', () => {
    expect(parseDollarsToCents('10.5')).toBe(1050);
  });

  it('accepts thousands separators and a dollar sign', () => {
    expect(parseDollarsToCents('$1,234.56')).toBe(123456);
  });

  it('trims surrounding whitespace', () => {
    expect(parseDollarsToCents('  42.00  ')).toBe(4200);
  });

  it('parses zero', () => {
    expect(parseDollarsToCents('0')).toBe(0);
  });

  it('avoids floating point drift on 0.29', () => {
    expect(parseDollarsToCents('0.29')).toBe(29);
  });

  it('rejects more than two decimal digits', () => {
    expect(parseDollarsToCents('1.234')).toBeNull();
  });

  it('rejects negative amounts', () => {
    expect(parseDollarsToCents('-5')).toBeNull();
  });

  it('rejects empty input', () => {
    expect(parseDollarsToCents('')).toBeNull();
    expect(parseDollarsToCents('   ')).toBeNull();
  });

  it('rejects non-numeric input', () => {
    expect(parseDollarsToCents('abc')).toBeNull();
    expect(parseDollarsToCents('12abc')).toBeNull();
  });

  it('rejects multiple decimal points', () => {
    expect(parseDollarsToCents('1.2.3')).toBeNull();
  });
});