import Dexie, { type Table } from 'dexie';

export interface Settings {
  id: string;
  /** Configured paydays of the month (1-31), sorted ascending. */
  paydays: number[];
  currency: 'USD';
}

export interface IncomeSource {
  id: string;
  name: string;
  kind: 'fixed' | 'spontaneous';
  /** Expected amount per period in cents; only meaningful for fixed sources. */
  expectedCents: number;
  active: boolean;
}

export interface IncomeEntry {
  id: string;
  sourceId: string;
  /** Civil date YYYY-MM-DD. */
  date: string;
  amountCents: number;
  note?: string;
}

export interface FixedExpense {
  id: string;
  name: string;
  amountCents: number;
  frequency: 'per-period' | 'monthly';
  /**
   * 1-based quincena of the month a monthly expense is charged in.
   * Only meaningful for `frequency: 'monthly'`; undefined means the first
   * quincena of the month.
   */
  periodIndex?: number;
  active: boolean;
}

export interface Expense {
  id: string;
  date: string;
  description: string;
  amountCents: number;
  note?: string;
}

export interface SavingsContribution {
  id: string;
  /** Period key: start date YYYY-MM-DD of the quincena. */
  periodKey: string;
  amountCents: number;
}

export interface WishlistItem {
  id: string;
  title: string;
  url?: string;
  priceCents: number;
  imageUrl?: string;
  note?: string;
  createdAt: string;
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  paydays: [15, 30],
  currency: 'USD',
};

class BudgetDB extends Dexie {
  settings!: Table<Settings, string>;
  incomeSources!: Table<IncomeSource, string>;
  incomeEntries!: Table<IncomeEntry, string>;
  fixedExpenses!: Table<FixedExpense, string>;
  expenses!: Table<Expense, string>;
  savingsContributions!: Table<SavingsContribution, string>;
  wishlistItems!: Table<WishlistItem, string>;

  constructor() {
    super('budget-personal');
    this.version(1).stores({
      settings: 'id',
      incomeSources: 'id, name, kind, active',
      incomeEntries: 'id, sourceId, date',
      fixedExpenses: 'id, active',
      expenses: 'id, date',
      savingsContributions: 'id, periodKey',
      wishlistItems: 'id, createdAt',
    });
  }
}

export const db = new BudgetDB();

/** Seed default settings on first load; returns the effective settings. */
export async function ensureSettings(): Promise<Settings> {
  const existing = await db.settings.get(DEFAULT_SETTINGS.id);
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}