import { useLiveQuery } from 'dexie-react-hooks';
import { db, type SavingsContribution } from '../db/schema';

/** Savings contributions, one per period (upserted by period key). */
export function useSavingsContributions(): SavingsContribution[] | undefined {
  return useLiveQuery(() => db.savingsContributions.toArray(), []);
}
