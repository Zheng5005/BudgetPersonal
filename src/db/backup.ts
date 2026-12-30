/**
 * Reading and restoring the whole ledger.
 *
 * The import replaces every stored table inside a single Dexie read-write
 * transaction: either all seven tables are written or none of them is.
 */
import { buildBackup, type Backup, type BackupData } from '../domain/backup';
import { db } from './schema';

/** Reads every table and builds the backup payload. */
export async function collectBackup(): Promise<Backup> {
  const data: BackupData = {
    settings: await db.settings.toArray(),
    incomeSources: await db.incomeSources.toArray(),
    incomeEntries: await db.incomeEntries.toArray(),
    fixedExpenses: await db.fixedExpenses.toArray(),
    expenses: await db.expenses.toArray(),
    savingsContributions: await db.savingsContributions.toArray(),
    wishlistItems: await db.wishlistItems.toArray(),
  };
  return buildBackup(data);
}

/**
 * Replaces every stored table with the backup content.
 * All the writes happen in one transaction, so a failure leaves the stored
 * data exactly as it was.
 */
export async function applyBackup(backup: Backup): Promise<void> {
  const {
    settings,
    incomeSources,
    incomeEntries,
    fixedExpenses,
    expenses,
    savingsContributions,
    wishlistItems,
  } = backup.data;

  await db.transaction(
    'rw',
    [
      db.settings,
      db.incomeSources,
      db.incomeEntries,
      db.fixedExpenses,
      db.expenses,
      db.savingsContributions,
      db.wishlistItems,
    ],
    async () => {
      await db.settings.clear();
      await db.settings.bulkPut(settings);
      await db.incomeSources.clear();
      await db.incomeSources.bulkPut(incomeSources);
      await db.incomeEntries.clear();
      await db.incomeEntries.bulkPut(incomeEntries);
      await db.fixedExpenses.clear();
      await db.fixedExpenses.bulkPut(fixedExpenses);
      await db.expenses.clear();
      await db.expenses.bulkPut(expenses);
      await db.savingsContributions.clear();
      await db.savingsContributions.bulkPut(savingsContributions);
      await db.wishlistItems.clear();
      await db.wishlistItems.bulkPut(wishlistItems);
    },
  );
}
