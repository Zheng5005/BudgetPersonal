import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import IngresosPage from './IngresosPage';
import { db, type IncomeSource } from '../db/schema';
import { todayISO } from '../domain/periods';

const sueldo: IncomeSource = {
  id: 's1',
  name: 'Sueldo',
  kind: 'fixed',
  expectedCents: 100000,
  active: true,
};

beforeEach(async () => {
  await db.incomeSources.clear();
  await db.incomeEntries.clear();
});

async function addSource(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
  expected?: string,
) {
  await screen.findByLabelText('Nombre');
  await user.type(screen.getByLabelText('Nombre'), name);
  if (expected !== undefined) {
    await user.type(screen.getByLabelText('Monto esperado por quincena'), expected);
  }
  await user.click(screen.getByRole('button', { name: 'Agregar fuente' }));
}

describe('IngresosPage sources', () => {
  it('creates a fixed source with its expected amount', async () => {
    const user = userEvent.setup();
    render(<IngresosPage />);
    await addSource(user, 'Sueldo', '1000');
    const row = await screen.findByRole('listitem', { name: /Sueldo/ });
    expect(within(row).getByText('Fijo')).toBeInTheDocument();
    expect(within(row).getByText('$1,000.00')).toBeInTheDocument();
    const stored = await db.incomeSources.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].expectedCents).toBe(100000);
    expect(stored[0].kind).toBe('fixed');
  });

  it('creates a spontaneous source without expected amount', async () => {
    const user = userEvent.setup();
    render(<IngresosPage />);
    await screen.findByLabelText('Nombre');
    await user.selectOptions(screen.getByLabelText('Tipo'), 'spontaneous');
    expect(
      screen.queryByLabelText('Monto esperado por quincena'),
    ).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Nombre'), 'Freelance');
    await user.click(screen.getByRole('button', { name: 'Agregar fuente' }));
    const row = await screen.findByRole('listitem', { name: /Freelance/ });
    expect(within(row).getByText('Espontáneo')).toBeInTheDocument();
    expect(within(row).getByText('—')).toBeInTheDocument();
    const stored = await db.incomeSources.toArray();
    expect(stored[0].expectedCents).toBe(0);
  });

  it('rejects an invalid expected amount and stores nothing', async () => {
    const user = userEvent.setup();
    render(<IngresosPage />);
    await addSource(user, 'Sueldo', 'abc');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El monto esperado debe ser un número válido en dólares.',
    );
    expect(await db.incomeSources.count()).toBe(0);
  });

  it('rejects an empty name and stores nothing', async () => {
    const user = userEvent.setup();
    render(<IngresosPage />);
    await screen.findByLabelText('Nombre');
    await user.click(screen.getByRole('button', { name: 'Agregar fuente' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El nombre de la fuente es obligatorio.',
    );
    expect(await db.incomeSources.count()).toBe(0);
  });

  it('edits an existing source', async () => {
    await db.incomeSources.put(sueldo);
    const user = userEvent.setup();
    render(<IngresosPage />);
    const row = await screen.findByRole('listitem', { name: /Sueldo/ });
    await user.click(within(row).getByRole('button', { name: 'Editar' }));
    const nameInput = screen.getByLabelText('Nombre');
    await user.clear(nameInput);
    await user.type(nameInput, 'Sueldo nuevo');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(async () => {
      const stored = await db.incomeSources.get('s1');
      expect(stored?.name).toBe('Sueldo nuevo');
    });
  });

  it('toggles a source inactive and back', async () => {
    await db.incomeSources.put(sueldo);
    const user = userEvent.setup();
    render(<IngresosPage />);
    const row = await screen.findByRole('listitem', { name: /Sueldo/ });
    await user.click(within(row).getByRole('button', { name: 'Desactivar' }));
    await waitFor(async () => {
      expect((await db.incomeSources.get('s1'))?.active).toBe(false);
    });
    await user.click(within(row).getByRole('button', { name: 'Activar' }));
    await waitFor(async () => {
      expect((await db.incomeSources.get('s1'))?.active).toBe(true);
    });
  });

  it('deletes a source and cascades its deposits, keeping other deposits', async () => {
    await db.incomeSources.bulkPut([
      sueldo,
      { id: 's2', name: 'Freelance', kind: 'spontaneous', expectedCents: 0, active: true },
    ]);
    await db.incomeEntries.bulkPut([
      { id: 'e1', sourceId: 's1', date: '2026-01-16', amountCents: 1000 },
      { id: 'e2', sourceId: 's2', date: '2026-01-17', amountCents: 2000 },
    ]);
    vi.stubGlobal('confirm', () => true);
    const user = userEvent.setup();
    render(<IngresosPage />);
    const row = await screen.findByRole('listitem', { name: 'Sueldo' });
    await user.click(within(row).getByRole('button', { name: 'Eliminar' }));
    await waitFor(async () => {
      expect(await db.incomeSources.count()).toBe(1);
      const entries = await db.incomeEntries.toArray();
      expect(entries.map((e) => e.id)).toEqual(['e2']);
    });
    vi.unstubAllGlobals();
  });
});

describe('IngresosPage deposits', () => {
  it('registers a deposit for a source with today as default date', async () => {
    await db.incomeSources.put(sueldo);
    const user = userEvent.setup();
    render(<IngresosPage />);
    await screen.findByRole('listitem', { name: /Sueldo/ });
    await user.type(screen.getByLabelText('Monto'), '250.50');
    await user.click(screen.getByRole('button', { name: 'Registrar depósito' }));
    const deposit = await screen.findByRole('listitem', { name: /\$250\.50/ });
    expect(within(deposit).getByText('Sueldo')).toBeInTheDocument();
    const stored = await db.incomeEntries.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].amountCents).toBe(25050);
    expect(stored[0].sourceId).toBe('s1');
    expect(stored[0].date).toBe(todayISO());
  });

  it('rejects an invalid deposit amount and stores nothing', async () => {
    await db.incomeSources.put(sueldo);
    const user = userEvent.setup();
    render(<IngresosPage />);
    await screen.findByRole('listitem', { name: /Sueldo/ });
    await user.type(screen.getByLabelText('Monto'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Registrar depósito' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El monto del depósito debe ser un número mayor que cero.',
    );
    expect(await db.incomeEntries.count()).toBe(0);
  });

  it('deletes a deposit', async () => {
    await db.incomeSources.put(sueldo);
    await db.incomeEntries.put({
      id: 'e1',
      sourceId: 's1',
      date: '2026-01-16',
      amountCents: 1000,
    });
    const user = userEvent.setup();
    render(<IngresosPage />);
    const deposit = await screen.findByRole('listitem', { name: /\$10\.00/ });
    await user.click(within(deposit).getByRole('button', { name: 'Eliminar' }));
    await waitFor(async () => {
      expect(await db.incomeEntries.count()).toBe(0);
    });
  });
});