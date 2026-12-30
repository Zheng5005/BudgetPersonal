import { useLiveQuery } from 'dexie-react-hooks';
import { db, type IncomeEntry, type IncomeSource } from '../db/schema';

export function useIncomeSources(): IncomeSource[] | undefined {
  return useLiveQuery(() => db.incomeSources.orderBy('name').toArray(), []);
}

export function useIncomeEntries(): IncomeEntry[] | undefined {
  return useLiveQuery(() => db.incomeEntries.orderBy('date').reverse().toArray(), []);
}