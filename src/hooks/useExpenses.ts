import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Expense, type FixedExpense } from '../db/schema';

/**
 * Fixed expenses sorted by name.
 *
 * `name` is not an index on the `fixedExpenses` store (`id, active`), so
 * `orderBy('name')` throws a SchemaError; Dexie's in-memory `sortBy` gives the
 * same ordering (ascending, Dexie string comparison) without an index.
 */
export function useFixedExpenses(): FixedExpense[] | undefined {
  return useLiveQuery(() => db.fixedExpenses.toCollection().sortBy('name'), []);
}

export function useExpenses(): Expense[] | undefined {
  return useLiveQuery(() => db.expenses.orderBy('date').reverse().toArray(), []);
}
