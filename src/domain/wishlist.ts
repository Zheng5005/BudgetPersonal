/** Where the money comes from when checking if an item is affordable. */
export type MoneySource = 'ahorro' | 'sobrante' | 'ambos';

/**
 * Money available for the given source: the annual savings, the free
 * surplus of the current quincena, or both together.
 */
export function availableFor(
  source: MoneySource,
  savingsCents: number,
  surplusCents: number,
): number {
  if (source === 'ahorro') return savingsCents;
  if (source === 'sobrante') return surplusCents;
  return savingsCents + surplusCents;
}

export interface Affordability {
  /** True when the price does not exceed the available money. */
  affordable: boolean;
  /** How much is missing, 0 when the item is affordable. */
  missingCents: number;
}

/** Whether an item can be paid with the available money, and how much is missing. */
export function affordability(
  priceCents: number,
  availableCents: number,
): Affordability {
  const missingCents = Math.max(0, priceCents - availableCents);
  return { affordable: priceCents <= availableCents, missingCents };
}
