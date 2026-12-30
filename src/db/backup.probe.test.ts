import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './schema';
import { applyBackup } from './backup';
import { buildBackup, type BackupData } from '../domain/backup';

const OLD = {
  settings: [{ id: 'app', paydays: [15, 30], currency: 'USD' as const }],
  incomeSources: [{ id: 'o-s', name: 'Viejo', kind: 'fixed' as const, expectedCents: 111, active: true }],
  incomeEntries: [{ id: 'o-e', sourceId: 'o-s', date: '2020-01-01', amountCents: 222 }],
  fixedExpenses: [{ id: 'o-f', name: 'Vieja', amountCents: 333, frequency: 'per-period' as const, active: true }],
  expenses: [{ id: 'o-x', date: '2020-01-02', description: 'V', amountCents: 444 }],
  savingsContributions: [{ id: 'o-c', periodKey: '2020-01-15', amountCents: 555 }],
  wishlistItems: [{ id: 'o-w', title: 'V', priceCents: 666, createdAt: '2020-01-03T00:00:00.000Z' }],
};

beforeEach(async () => {
  for (const t of [db.settings, db.incomeSources, db.incomeEntries, db.fixedExpenses, db.expenses, db.savingsContributions, db.wishlistItems]) await t.clear();
  await db.settings.bulkPut(OLD.settings);
  await db.incomeSources.bulkPut(OLD.incomeSources);
  await db.incomeEntries.bulkPut(OLD.incomeEntries);
  await db.fixedExpenses.bulkPut(OLD.fixedExpenses);
  await db.expenses.bulkPut(OLD.expenses);
  await db.savingsContributions.bulkPut(OLD.savingsContributions);
  await db.wishlistItems.bulkPut(OLD.wishlistItems);
});

function newBackup(mut?: (d: BackupData) => void): BackupData {
  const d: BackupData = {
    settings: [{ id: 'app', paydays: [1, 16], currency: 'USD' }],
    incomeSources: [{ id: 'n-s', name: 'Nuevo', kind: 'spontaneous', expectedCents: 0, active: true }],
    incomeEntries: [{ id: 'n-e', sourceId: 'n-s', date: '2026-01-15', amountCents: 1 }],
    fixedExpenses: [],
    expenses: [],
    savingsContributions: [],
    wishlistItems: [],
  };
  if (mut) mut(d);
  return d;
}

async function snapshot() {
  return {
    settings: await db.settings.toArray(),
    incomeSources: await db.incomeSources.toArray(),
    incomeEntries: await db.incomeEntries.toArray(),
    fixedExpenses: await db.fixedExpenses.toArray(),
    expenses: await db.expenses.toArray(),
    savingsContributions: await db.savingsContributions.toArray(),
    wishlistItems: await db.wishlistItems.toArray(),
  };
}

describe('PROBE applyBackup atomicity', () => {
  it('storage failure in an EARLY table (incomeSources, 2nd of 7) rolls back ALL tables including already-written settings', async () => {
    const before = await snapshot();
    const data = newBackup((d) => {
      (d.incomeSources as any[]).push({ name: 'sin id', kind: 'fixed', expectedCents: 0, active: true });
    });
    let err: any = null;
    await applyBackup(buildBackup(data)).catch((e) => { err = e; });
    expect(err).toBeTruthy();
    // Genuine storage-level failure from IndexedDB, not a pre-validation:
    console.log('PROBE error name:', err?.name, 'message:', err?.message);
    expect(err.name).toBe('DataError');
    const after = await snapshot();
    expect(after).toEqual(before); // every table byte-identical to pre-import state
    expect(after.settings).toEqual(OLD.settings);
  });

  it('storage failure in the LAST table (wishlistItems) rolls back all', async () => {
    const before = await snapshot();
    const data = newBackup((d) => {
      (d.wishlistItems as any[]).push({ title: 'sin id', priceCents: 1, createdAt: 'x' });
    });
    await expect(applyBackup(buildBackup(data))).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });

  it('failure mid-table (bulkPut with 1 good + 1 keyless record) still rolls back', async () => {
    const before = await snapshot();
    const data = newBackup((d) => {
      d.expenses = [
        { id: 'good', date: '2026-01-16', description: 'G', amountCents: 1 },
        { date: '2026-01-17', description: 'sin id', amountCents: 2 } as any,
      ];
    });
    await expect(applyBackup(buildBackup(data))).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });

  it('successful import replaces all 7 tables exactly, removing absent records', async () => {
    const data = newBackup();
    await applyBackup(buildBackup(data));
    const after = await snapshot();
    expect(after.settings).toEqual(data.settings);
    expect(after.incomeSources).toEqual(data.incomeSources);
    expect(after.incomeEntries).toEqual(data.incomeEntries);
    expect(after.fixedExpenses).toEqual([]);
    expect(after.expenses).toEqual([]);
    expect(after.savingsContributions).toEqual([]);
    expect(after.wishlistItems).toEqual([]);
  });
});
