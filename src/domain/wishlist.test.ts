import { describe, expect, it } from 'vitest';
import { affordability, availableFor, type MoneySource } from './wishlist';

describe('availableFor', () => {
  it('returns the annual savings for the ahorro source', () => {
    expect(availableFor('ahorro', 20000, 75000)).toBe(20000);
  });

  it('returns the free surplus for the sobrante source', () => {
    expect(availableFor('sobrante', 20000, 75000)).toBe(75000);
  });

  it('adds both amounts for the ambos source', () => {
    expect(availableFor('ambos', 20000, 75000)).toBe(95000);
  });

  it('returns zero when there is no money', () => {
    const sources: MoneySource[] = ['ahorro', 'sobrante', 'ambos'];
    for (const source of sources) {
      expect(availableFor(source, 0, 0)).toBe(0);
    }
  });
});

describe('affordability', () => {
  it('is affordable when the price is below the available amount', () => {
    expect(affordability(9000, 10000)).toEqual({
      affordable: true,
      missingCents: 0,
    });
  });

  it('is affordable on the exact boundary', () => {
    expect(affordability(10000, 10000)).toEqual({
      affordable: true,
      missingCents: 0,
    });
  });

  it('reports how much is missing when the price is above', () => {
    expect(affordability(12000, 10000)).toEqual({
      affordable: false,
      missingCents: 2000,
    });
  });

  it('is missing everything when there is no available money', () => {
    expect(affordability(5000, 0)).toEqual({
      affordable: false,
      missingCents: 5000,
    });
  });
});
