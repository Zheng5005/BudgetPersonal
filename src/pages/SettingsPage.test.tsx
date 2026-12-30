import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPage from './SettingsPage';
import { db, ensureSettings } from '../db/schema';
import { todayISO } from '../domain/periods';

beforeEach(async () => {
  await db.settings.clear();
  await ensureSettings();
});

describe('SettingsPage', () => {
  it('shows the default paydays 15 and 30', async () => {
    render(<SettingsPage />);
    expect(await screen.findByDisplayValue('15')).toBeInTheDocument();
    expect(screen.getByDisplayValue('30')).toBeInTheDocument();
  });

  it('saves edited paydays sorted and deduplicated', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    const first = await screen.findByLabelText('Día de pago 1');
    const second = screen.getByLabelText('Día de pago 2');
    await user.clear(first);
    await user.type(first, '16');
    await user.clear(second);
    await user.type(second, '1');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(async () => {
      const stored = await db.settings.get('app');
      expect(stored?.paydays).toEqual([1, 16]);
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Guardado.');
  });

  it('rejects an out-of-range payday and leaves stored data unchanged', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    const first = await screen.findByLabelText('Día de pago 1');
    await user.clear(first);
    await user.type(first, '32');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Los días de pago deben ser números enteros entre 1 y 31.',
    );
    const stored = await db.settings.get('app');
    expect(stored?.paydays).toEqual([15, 30]);
  });

  it('previews the current month periods for valid paydays', async () => {
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const items = screen
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '');
    expect(items.some((t) => t.includes(`${now.getFullYear()}-${month}-15`))).toBe(
      true,
    );
  });
});

/** jsdom has no Blob.text(); FileReader is the portable way to read it. */
function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/** A complete and valid backup payload. */
function validBackup() {
  return {
    version: 1,
    exportedAt: '2026-01-20T12:00:00.000Z',
    data: {
      settings: [{ id: 'app', paydays: [1, 16], currency: 'USD' }],
      incomeSources: [
        {
          id: 's1',
          name: 'Sueldo',
          kind: 'fixed',
          expectedCents: 100000,
          active: true,
        },
      ],
      incomeEntries: [
        { id: 'e1', sourceId: 's1', date: '2026-01-15', amountCents: 100000 },
      ],
      fixedExpenses: [
        {
          id: 'f1',
          name: 'Servicios',
          amountCents: 5000,
          frequency: 'per-period',
          active: true,
        },
      ],
      expenses: [
        {
          id: 'x1',
          date: '2026-01-16',
          description: 'Supermercado',
          amountCents: 2500,
        },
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
    },
  };
}

/** Data stored before an import. */
async function seedOldData() {
  await db.incomeSources.put({
    id: 'old-source',
    name: 'Sueldo viejo',
    kind: 'fixed',
    expectedCents: 1,
    active: true,
  });
  await db.expenses.put({
    id: 'old-expense',
    date: '2020-01-01',
    description: 'Gasto viejo',
    amountCents: 1,
  });
  await db.wishlistItems.put({
    id: 'old-item',
    title: 'Item viejo',
    priceCents: 1,
    createdAt: '2020-01-01T00:00:00.000Z',
  });
}

function backupFile(content: string): File {
  return new File([content], 'b.json', { type: 'application/json' });
}

describe('SettingsPage datos', () => {
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:mock');
  const revokeObjectURL = vi.fn((_url: string) => undefined);
  let clickedAnchor: HTMLAnchorElement | null = null;

  beforeEach(async () => {
    await db.incomeSources.clear();
    await db.incomeEntries.clear();
    await db.fixedExpenses.clear();
    await db.expenses.clear();
    await db.savingsContributions.clear();
    await db.wishlistItems.clear();
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
    clickedAnchor = null;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURL,
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
      function (this: HTMLAnchorElement) {
        clickedAnchor = this;
      },
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
  });

  it('shows the backup section with its exact copy', async () => {
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');
    expect(screen.getByRole('heading', { name: 'Datos' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Exportá un respaldo de todos tus datos o importá uno existente. Importar reemplaza todos los datos actuales.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Exportar JSON' }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText('Importar respaldo'),
    ).toHaveAttribute('accept', '.json,application/json');
  });

  it('exports a JSON backup with every stored record', async () => {
    const user = userEvent.setup();
    await db.incomeSources.put({
      id: 's1',
      name: 'Sueldo',
      kind: 'fixed',
      expectedCents: 100000,
      active: true,
    });
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    await user.click(screen.getByRole('button', { name: 'Exportar JSON' }));

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    const blob = createObjectURL.mock.calls[0][0];
    expect(blob.type).toBe('application/json');
    const parsed = JSON.parse(await readText(blob));
    expect(parsed.version).toBe(1);
    expect(parsed.data.incomeSources).toEqual([
      {
        id: 's1',
        name: 'Sueldo',
        kind: 'fixed',
        expectedCents: 100000,
        active: true,
      },
    ]);
    expect(parsed.data.settings[0].paydays).toEqual([15, 30]);
    expect(clickedAnchor?.download).toBe(
      `budgetpersonal-${todayISO()}.json`,
    );
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock');
  });

  it('imports a valid backup and replaces every stored table', async () => {
    await seedOldData();
    const confirmSpy = vi.fn((_message: string) => true);
    vi.stubGlobal('confirm', confirmSpy);
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    await user.upload(
      screen.getByLabelText('Importar respaldo'),
      backupFile(JSON.stringify(validBackup())),
    );

    const status = await screen.findByRole('status');
    expect(status.textContent).toBe('Datos importados.');
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmSpy).toHaveBeenCalledWith(
      'Esto reemplaza todos tus datos actuales por los del respaldo (1 fuentes, 1 depósitos, 1 artículos). ¿Continuar?',
    );

    expect(await db.incomeSources.toArray()).toEqual(
      validBackup().data.incomeSources,
    );
    expect(await db.incomeEntries.toArray()).toEqual(
      validBackup().data.incomeEntries,
    );
    expect(await db.fixedExpenses.toArray()).toEqual(
      validBackup().data.fixedExpenses,
    );
    expect(await db.expenses.toArray()).toEqual(validBackup().data.expenses);
    expect(await db.savingsContributions.toArray()).toEqual(
      validBackup().data.savingsContributions,
    );
    expect(await db.wishlistItems.toArray()).toEqual(
      validBackup().data.wishlistItems,
    );
    expect((await db.settings.get('app'))?.paydays).toEqual([1, 16]);
  });

  it('leaves the data untouched when the confirmation is declined', async () => {
    await seedOldData();
    const confirmSpy = vi.fn((_message: string) => false);
    vi.stubGlobal('confirm', confirmSpy);
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    await user.upload(
      screen.getByLabelText('Importar respaldo'),
      backupFile(JSON.stringify(validBackup())),
    );

    await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await db.incomeSources.toArray()).toEqual([
      {
        id: 'old-source',
        name: 'Sueldo viejo',
        kind: 'fixed',
        expectedCents: 1,
        active: true,
      },
    ]);
    expect(await db.expenses.toArray()).toEqual([
      { id: 'old-expense', date: '2020-01-01', description: 'Gasto viejo', amountCents: 1 },
    ]);
    expect(await db.wishlistItems.toArray()).toEqual([
      {
        id: 'old-item',
        title: 'Item viejo',
        priceCents: 1,
        createdAt: '2020-01-01T00:00:00.000Z',
      },
    ]);
    expect((await db.settings.get('app'))?.paydays).toEqual([15, 30]);
  });

  it('rejects a file that is not JSON and leaves the data untouched', async () => {
    await seedOldData();
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    await user.upload(
      screen.getByLabelText('Importar respaldo'),
      backupFile('esto no es json'),
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'El archivo no es un respaldo válido de BudgetPersonal.',
    );
    expect(await db.incomeSources.toArray()).toHaveLength(1);
    expect(await db.expenses.toArray()).toHaveLength(1);
    expect(await db.wishlistItems.toArray()).toHaveLength(1);
    expect((await db.settings.get('app'))?.paydays).toEqual([15, 30]);
  });

  it('rejects a backup with another version and leaves the data untouched', async () => {
    await seedOldData();
    const payload = { ...validBackup(), version: 2 };
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    await user.upload(
      screen.getByLabelText('Importar respaldo'),
      backupFile(JSON.stringify(payload)),
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'El archivo no es un respaldo válido de BudgetPersonal.',
    );
    expect(await db.incomeSources.toArray()).toHaveLength(1);
    expect(await db.expenses.toArray()).toHaveLength(1);
    expect((await db.settings.get('app'))?.paydays).toEqual([15, 30]);
  });

  it('rejects a backup with an invalid record and leaves the data untouched', async () => {
    await seedOldData();
    const payload = validBackup();
    payload.data.expenses[0].amountCents = -1;
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    await user.upload(
      screen.getByLabelText('Importar respaldo'),
      backupFile(JSON.stringify(payload)),
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'El archivo no es un respaldo válido de BudgetPersonal.',
    );
    expect(await db.incomeSources.toArray()).toHaveLength(1);
    expect(await db.expenses.toArray()).toHaveLength(1);
    expect((await db.settings.get('app'))?.paydays).toEqual([15, 30]);
  });

  it('allows importing the same file again', async () => {
    const confirmSpy = vi.fn((_message: string) => true);
    vi.stubGlobal('confirm', confirmSpy);
    const user = userEvent.setup();
    render(<SettingsPage />);
    await screen.findByDisplayValue('15');

    const input = screen.getByLabelText(
      'Importar respaldo',
    ) as HTMLInputElement;
    const file = backupFile(JSON.stringify(validBackup()));

    await user.upload(input, file);
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(1));
    expect(input.value).toBe('');

    await user.upload(input, file);
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledTimes(2));
    expect(input.value).toBe('');
  });
});