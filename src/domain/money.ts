const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

/** Format integer cents as en-US USD, e.g. 123456 -> "$1,234.56". */
export function formatCents(cents: number): string {
  return usdFormatter.format(cents / 100);
}

/**
 * Parse a user-entered dollar amount into integer cents.
 * Accepts optional "$", thousands separators and up to two decimals.
 * Returns null for invalid or negative input. No floating point math.
 */
export function parseDollarsToCents(input: string): number | null {
  const cleaned = input.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}