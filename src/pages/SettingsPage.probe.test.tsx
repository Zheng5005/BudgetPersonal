import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPage from './SettingsPage';
import { db } from '../db/schema';
import { todayISO } from '../domain/periods';

const ALERT = 'El archivo no es un respaldo válido de BudgetPersonal.';

function validBackup() {
  return {
    version: 1,
    exportedAt: '2026-01-20T12:00:00.000Z',
    data: {
      settings: [{ id: 'app', paydays: [1, 16], currency: 'USD' }],
      incomeSources: [{ id: 'n-s', name: 'Nuevo', kind: 'fixed', expectedCents: 100, active: true }],
      incomeEntries: [{ id: 'n-e', sourceId: 'n-s', date: '2026-01-15', amountCents: 100 }],
      fixedExpenses: [{ id: 'n-f', name: 'NF', amountCents: 5, frequency: 'per-period', active: true }],
      expenses: [{ id: 'n-x', date: '2026-01-16', description: 'NX', amountCents: 25 }],
      savingsContributions: [{ id: 'n-c', periodKey: '2026-01-15', amountCents: 200 }],
      wishlistItems: [{ id: 'n-w', title: 'NW', priceCents: 300, createdAt: '2026-01-19T10:00:00.000Z' }],
    },
  };
}

async function seedAllTables() {
  await db.settings.put({ id: 'app', paydays: [15, 30], currency: 'USD' });
  await db.incomeSources.put({ id: 'o-s', name: 'Viejo', kind: 'fixed', expectedCents: 1, active: true });
  await db.incomeEntries.put({ id: 'o-e', sourceId: 'o-s', date: '2020-01-01', amountCents: 1 });
  await db.fixedExpenses.put({ id: 'o-f', name: 'OF', amountCents: 1, frequency: 'per-period', active: true });
  await db.expenses.put({ id: 'o-x', date: '2020-01-02', description: 'OX', amountCents: 1 });
  await db.savingsContributions.put({ id: 'o-c', periodKey: '2020-01-15', amountCents: 1 });
  await db.wishlistItems.put({ id: 'o-w', title: 'OW', priceCents: 1, createdAt: '2020-01-03T00:00:00.000Z' });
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

function backupFile(content: string): File {
  return new File([content], 'b.json', { type: 'application/json' });
}

describe('PROBE SettingsPage datos', () => {
  const createObjectURL = vi.fn((_b: Blob) => 'blob:probe');
  const revokeObjectURL = vi.fn((_u: string) => undefined);
  let clickedAnchor: HTMLAnchorElement | null = null;

  beforeEach(async () => {
    for (const t of [db.settings, db.incomeSources, db.incomeEntries, db.fixedExpenses, db.expenses, db.savingsContributions, db.wishlistItems]) await t.clear();
    await db.settings.put({ id: 'app', paydays: [15, 30], currency: 'USD' });
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
    clickedAnchor = null;
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, writable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: revokeObjectURL });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clickedAnchor = this; });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
  });

  it('invalid file: EXACT alert text, confirm NEVER shown, all 7 tables untouched', async () => {
    await seedAllTables();
    const before = await snapshot();
    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmSpy);
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    await user.upload(screen.getByLabelText('Importar respaldo'), backupFile('{"version":1,"data":{}}'));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(ALERT);
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(await snapshot()).toEqual(before);
  });

  it('valid-but-declined: zero writes to all 7 tables', async () => {
    await seedAllTables();
    const before = await snapshot();
    const confirmSpy = vi.fn(() => false);
    vi.stubGlobal('confirm', confirmSpy);
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    await user.upload(screen.getByLabelText('Importar respaldo'), backupFile(JSON.stringify(validBackup())));

    await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
    expect(await snapshot()).toEqual(before);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('accepted: ALL 7 tables replaced exactly, absent records removed, exact status text', async () => {
    await seedAllTables();
    vi.stubGlobal('confirm', vi.fn(() => true));
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    await user.upload(screen.getByLabelText('Importar respaldo'), backupFile(JSON.stringify(validBackup())));

    const status = await screen.findByRole('status');
    expect(status.textContent).toBe('Datos importados.');
    const after = await snapshot();
    expect(after).toEqual(validBackup().data);
  });

  it('export: payload has version 1, valid ISO exportedAt, exactly the 7 tables, filename budgetpersonal-<today>.json', async () => {
    await seedAllTables();
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    await user.click(screen.getByRole('button', { name: 'Exportar JSON' }));

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    const blob = createObjectURL.mock.calls[0][0];
    const text = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(r.error);
      r.readAsText(blob);
    });
    const parsed = JSON.parse(text);
    expect(parsed.version).toBe(1);
    expect(new Date(parsed.exportedAt).toISOString()).toBe(parsed.exportedAt);
    expect(Object.keys(parsed.data).sort()).toEqual(
      ['expenses', 'fixedExpenses', 'incomeEntries', 'incomeSources', 'savingsContributions', 'settings', 'wishlistItems'].sort(),
    );
    expect(parsed.data.settings).toEqual([{ id: 'app', paydays: [15, 30], currency: 'USD' }]);
    expect(parsed.data.wishlistItems).toEqual([{ id: 'o-w', title: 'OW', priceCents: 1, createdAt: '2020-01-03T00:00:00.000Z' }]);
    expect(clickedAnchor?.download).toBe(`budgetpersonal-${todayISO()}.json`);
  });

  it('re-export after import roundtrips (export file re-importable)', async () => {
    await seedAllTables();
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');
    await user.click(screen.getByRole('button', { name: 'Exportar JSON' }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    const blob = createObjectURL.mock.calls[0][0];
    const text = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(r.error);
      r.readAsText(blob);
    });
    const before = await snapshot();
    vi.stubGlobal('confirm', vi.fn(() => true));
    await user.upload(screen.getByLabelText('Importar respaldo'), backupFile(text));
    const status = await screen.findByRole('status');
    expect(status.textContent).toBe('Datos importados.');
    expect(await snapshot()).toEqual(before);
  });
});
