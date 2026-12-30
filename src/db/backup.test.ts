import { beforeEach, describe, expect, it } from 'vitest';
import { db, ensureSettings } from './schema';
import { applyBackup, collectBackup } from './backup';
import { buildBackup, type BackupData } from '../domain/backup';

beforeEach(async () => {
  await db.settings.clear();
  await db.incomeSources.clear();
  await db.incomeEntries.clear();
  await db.fixedExpenses.clear();
  await db.expenses.clear();
  await db.savingsContributions.clear();
  await db.wishlistItems.clear();
});

/** Data that was stored before the import. */
async function seedOldData() {
  await db.settings.put({ id: 'app', paydays: [15, 30], currency: 'USD' });
  await db.incomeSources.put({
    id: 'old-source',
    name: 'Sueldo viejo',
    kind: 'fixed',
    expectedCents: 1,
    active: true,
  });
  await db.incomeEntries.put({
    id: 'old-entry',
    sourceId: 'old-source',
    date: '2020-01-01',
    amountCents: 1,
  });
  await db.fixedExpenses.put({
    id: 'old-fixed',
    name: 'Renta vieja',
    amountCents: 1,
    frequency: 'per-period',
    active: true,
  });
  await db.expenses.put({
    id: 'old-expense',
    date: '2020-01-01',
    description: 'Gasto viejo',
    amountCents: 1,
  });
  await db.savingsContributions.put({
    id: 'old-saving',
    periodKey: '2020-01-01',
    amountCents: 1,
  });
  await db.wishlistItems.put({
    id: 'old-item',
    title: 'Item viejo',
    priceCents: 1,
    createdAt: '2020-01-01T00:00:00.000Z',
  });
}

/** A small but complete backup. */
function backupData(): BackupData {
  return {
    settings: [{ id: 'app', paydays: [1, 16], currency: 'USD' }],
    incomeSources: [
      { id: 's1', name: 'Sueldo', kind: 'fixed', expectedCents: 100000, active: true },
    ],
    incomeEntries: [
      { id: 'e1', sourceId: 's1', date: '2026-01-15', amountCents: 100000 },
    ],
    fixedExpenses: [
      {
        id: 'f1',
        name: 'Servicios',
        amountCents: 5000,
        frequency: 'monthly',
        periodIndex: 2,
        active: true,
      },
    ],
    expenses: [
      { id: 'x1', date: '2026-01-16', description: 'Supermercado', amountCents: 2500 },
    ],
    savingsContributions: [
      { id: '2026-01-15', periodKey: '2026-01-15', amountCents: 20000 },
    ],
    wishlistItems: [
      {
        id: 'w1',
        title: 'Laptop',
        priceCents: 30000,
        createdAt: '2026-01-19T10:00:00.000Z',
      },
    ],
  };
}

describe('collectBackup', () => {
  it('collects every table into the backup', async () => {
    await seedOldData();
    const backup = await collectBackup();
    expect(backup.version).toBe(1);
    expect(backup.data.settings.map((s) => s.id)).toEqual(['app']);
    expect(backup.data.incomeSources.map((s) => s.id)).toEqual(['old-source']);
    expect(backup.data.incomeEntries.map((e) => e.id)).toEqual(['old-entry']);
    expect(backup.data.fixedExpenses.map((f) => f.id)).toEqual(['old-fixed']);
    expect(backup.data.expenses.map((x) => x.id)).toEqual(['old-expense']);
    expect(backup.data.savingsContributions.map((s) => s.id)).toEqual([
      'old-saving',
    ]);
    expect(backup.data.wishlistItems.map((w) => w.id)).toEqual(['old-item']);
  });
});

describe('applyBackup', () => {
  it('replaces every table with the backup content', async () => {
    await seedOldData();
    const data = backupData();

    await applyBackup(buildBackup(data));

    expect(await db.settings.toArray()).toEqual(data.settings);
    expect(await db.incomeSources.toArray()).toEqual(data.incomeSources);
    expect(await db.incomeEntries.toArray()).toEqual(data.incomeEntries);
    expect(await db.fixedExpenses.toArray()).toEqual(data.fixedExpenses);
    expect(await db.expenses.toArray()).toEqual(data.expenses);
    expect(await db.savingsContributions.toArray()).toEqual(
      data.savingsContributions,
    );
    expect(await db.wishlistItems.toArray()).toEqual(data.wishlistItems);
  });

  it('removes the records that are not part of the backup', async () => {
    await seedOldData();
    const data = backupData();
    data.incomeEntries = [];
    data.expenses = [];
    data.wishlistItems = [];

    await applyBackup(buildBackup(data));

    expect(await db.incomeSources.toArray()).toEqual(data.incomeSources);
    expect(await db.incomeEntries.toArray()).toEqual([]);
    expect(await db.expenses.toArray()).toEqual([]);
    expect(await db.wishlistItems.toArray()).toEqual([]);
    expect((await db.settings.get('app'))?.paydays).toEqual([1, 16]);
  });

  it('writes nothing when one record cannot be stored (all or nothing)', async () => {
    await seedOldData();
    const data = backupData();
    // A record without a usable primary key makes the write fail.
    (data.wishlistItems as unknown as Record<string, unknown>[]).push({
      title: 'Sin id',
      priceCents: 100,
      createdAt: '2026-01-19T10:00:00.000Z',
    });

    await expect(applyBackup(buildBackup(data))).rejects.toThrow();

    // Nothing was written: every table still holds exactly the old record.
    expect((await db.settings.toArray()).map((r) => r.id)).toEqual(['app']);
    expect((await db.incomeSources.toArray()).map((r) => r.id)).toEqual([
      'old-source',
    ]);
    expect((await db.incomeEntries.toArray()).map((r) => r.id)).toEqual([
      'old-entry',
    ]);
    expect((await db.fixedExpenses.toArray()).map((r) => r.id)).toEqual([
      'old-fixed',
    ]);
    expect((await db.expenses.toArray()).map((r) => r.id)).toEqual([
      'old-expense',
    ]);
    expect((await db.savingsContributions.toArray()).map((r) => r.id)).toEqual([
      'old-saving',
    ]);
    expect((await db.wishlistItems.toArray()).map((r) => r.id)).toEqual([
      'old-item',
    ]);
    expect((await db.incomeSources.get('old-source'))?.name).toBe('Sueldo viejo');
    expect((await db.settings.get('app'))?.paydays).toEqual([15, 30]);
  });

  it('keeps the seeded settings untouched when nothing is imported', async () => {
    await ensureSettings();
    expect((await db.settings.get('app'))?.paydays).toEqual([15, 30]);
  });
});
