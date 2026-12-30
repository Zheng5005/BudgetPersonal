/**
 * Backup format used to export and import every stored table.
 *
 * Pure module: it builds and validates the JSON payload only, it never
 * touches Dexie or the DOM. Validation is all or nothing: a single invalid
 * record rejects the whole file, so an import can never write half a backup.
 */
import type {
  Expense,
  FixedExpense,
  IncomeEntry,
  IncomeSource,
  SavingsContribution,
  Settings,
  WishlistItem,
} from '../db/schema';

export const BACKUP_VERSION = 1;

/** The seven stored tables, as they travel in a backup. */
export interface BackupData {
  settings: Settings[];
  incomeSources: IncomeSource[];
  incomeEntries: IncomeEntry[];
  fixedExpenses: FixedExpense[];
  expenses: Expense[];
  savingsContributions: SavingsContribution[];
  wishlistItems: WishlistItem[];
}

export interface Backup {
  version: 1;
  exportedAt: string;
  data: BackupData;
}

export type ParseBackupResult = { ok: true; backup: Backup } | { ok: false };

/** Civil date YYYY-MM-DD. */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && DATE_PATTERN.test(value);
}

/** Amounts are always integer cents, never negative. */
function isCents(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** Optional text fields may be absent, but when present they are strings. */
function isOptionalString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === 'string';
}

function isSettings(value: unknown): value is Settings {
  if (!isPlainObject(value)) return false;
  if (!isString(value.id)) return false;
  const { paydays } = value;
  if (!Array.isArray(paydays) || paydays.length === 0) return false;
  if (!paydays.every((d) => isCents(d) && d >= 1 && d <= 31)) return false;
  return value.currency === 'USD';
}

function isIncomeSource(value: unknown): value is IncomeSource {
  if (!isPlainObject(value)) return false;
  return (
    isString(value.id) &&
    isString(value.name) &&
    (value.kind === 'fixed' || value.kind === 'spontaneous') &&
    isCents(value.expectedCents) &&
    typeof value.active === 'boolean'
  );
}

function isIncomeEntry(value: unknown): value is IncomeEntry {
  if (!isPlainObject(value)) return false;
  return (
    isString(value.id) &&
    isString(value.sourceId) &&
    isDate(value.date) &&
    isCents(value.amountCents) &&
    isOptionalString(value.note)
  );
}

function isFixedExpense(value: unknown): value is FixedExpense {
  if (!isPlainObject(value)) return false;
  const { periodIndex } = value;
  if (
    periodIndex !== undefined &&
    periodIndex !== null &&
    !(typeof periodIndex === 'number' && Number.isInteger(periodIndex) && periodIndex >= 1)
  ) {
    return false;
  }
  return (
    isString(value.id) &&
    isString(value.name) &&
    isCents(value.amountCents) &&
    (value.frequency === 'per-period' || value.frequency === 'monthly') &&
    typeof value.active === 'boolean'
  );
}

function isExpense(value: unknown): value is Expense {
  if (!isPlainObject(value)) return false;
  return (
    isString(value.id) &&
    isDate(value.date) &&
    isString(value.description) &&
    isCents(value.amountCents) &&
    isOptionalString(value.note)
  );
}

function isSavingsContribution(value: unknown): value is SavingsContribution {
  if (!isPlainObject(value)) return false;
  return (
    isString(value.id) &&
    isDate(value.periodKey) &&
    isCents(value.amountCents)
  );
}

function isWishlistItem(value: unknown): value is WishlistItem {
  if (!isPlainObject(value)) return false;
  return (
    isString(value.id) &&
    isString(value.title) &&
    isCents(value.priceCents) &&
    isString(value.createdAt) &&
    isOptionalString(value.url) &&
    isOptionalString(value.imageUrl) &&
    isOptionalString(value.note)
  );
}

/** Builds the backup payload of the given tables. */
export function buildBackup(data: BackupData): Backup {
  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
}

function readTable(data: Record<string, unknown>, key: string): unknown[] | null {
  const value = data[key];
  return Array.isArray(value) ? (value as unknown[]) : null;
}

/**
 * Parses and fully validates a backup file.
 * Returns the backup only when every table and every record is valid.
 */
export function parseBackup(text: string): ParseBackupResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false };
  }
  if (!isPlainObject(raw)) return { ok: false };
  if (raw.version !== BACKUP_VERSION) return { ok: false };
  if (!isPlainObject(raw.data)) return { ok: false };

  const settings = readTable(raw.data, 'settings');
  const incomeSources = readTable(raw.data, 'incomeSources');
  const incomeEntries = readTable(raw.data, 'incomeEntries');
  const fixedExpenses = readTable(raw.data, 'fixedExpenses');
  const expenses = readTable(raw.data, 'expenses');
  const savingsContributions = readTable(raw.data, 'savingsContributions');
  const wishlistItems = readTable(raw.data, 'wishlistItems');
  if (
    !settings ||
    !incomeSources ||
    !incomeEntries ||
    !fixedExpenses ||
    !expenses ||
    !savingsContributions ||
    !wishlistItems
  ) {
    return { ok: false };
  }

  if (settings.length === 0) return { ok: false };
  if (!settings.every(isSettings)) return { ok: false };
  if (!settings.some((s) => s.id === 'app')) return { ok: false };
  if (!incomeSources.every(isIncomeSource)) return { ok: false };
  if (!incomeEntries.every(isIncomeEntry)) return { ok: false };
  if (!fixedExpenses.every(isFixedExpense)) return { ok: false };
  if (!expenses.every(isExpense)) return { ok: false };
  if (!savingsContributions.every(isSavingsContribution)) return { ok: false };
  if (!wishlistItems.every(isWishlistItem)) return { ok: false };

  // Referential integrity: every deposit belongs to an existing source.
  const sourceIds = new Set(incomeSources.map((s) => s.id));
  if (!incomeEntries.every((e) => sourceIds.has(e.sourceId))) return { ok: false };

  return {
    ok: true,
    backup: {
      version: BACKUP_VERSION,
      exportedAt: isString(raw.exportedAt)
        ? raw.exportedAt
        : new Date().toISOString(),
      data: {
        settings: settings.map((s) => ({
          ...s,
          paydays: [...new Set(s.paydays)].sort((a, b) => a - b),
        })),
        incomeSources,
        incomeEntries,
        fixedExpenses,
        expenses,
        savingsContributions,
        wishlistItems,
      },
    },
  };
}
