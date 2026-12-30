import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AhorroPage from './AhorroPage';
import { db, ensureSettings } from '../db/schema';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 0, 20, 12, 0, 0));
  await db.savingsContributions.clear();
  await db.incomeSources.clear();
  await db.incomeEntries.clear();
  await db.fixedExpenses.clear();
  await db.expenses.clear();
  await db.settings.clear();
  await ensureSettings();
});

afterEach(() => {
  vi.useRealTimers();
});

/**
 * First January quincena: real income 125000 and expenses 28000
 * (20000 fixed per period + 8000 loose), so the surplus is 97000.
 */
async function seedSurplus() {
  await db.incomeSources.put({
    id: 's1',
    name: 'Sueldo',
    kind: 'fixed',
    expectedCents: 100000,
    active: true,
  });
  await db.incomeEntries.put({
    id: 'e1',
    sourceId: 's1',
    date: '2026-01-16',
    amountCents: 125000,
  });
  await db.fixedExpenses.put({
    id: 'f1',
    name: 'Servicios',
    amountCents: 20000,
    frequency: 'per-period',
    active: true,
  });
  await db.expenses.put({
    id: 'x1',
    date: '2026-01-20',
    description: 'Cena',
    amountCents: 8000,
  });
}

function accumulated() {
  return within(screen.getByLabelText('Acumulado del año'));
}

describe('AhorroPage annual fund', () => {
  it('shows the year, the accumulated total and every period of the year', async () => {
    render(<AhorroPage />);
    await screen.findByLabelText('Acumulado del año');

    expect(screen.getByText('2026')).toHaveClass('period-label');
    expect(
      screen.getByRole('heading', { name: 'Acumulado del año', level: 3 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Aporte por quincena', level: 3 }),
    ).toBeInTheDocument();
    expect(accumulated().getByText('$0.00')).toBeInTheDocument();

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(24);

    const first = screen.getByRole('listitem', {
      name: '2026-01-15 – 2026-01-29',
    });
    expect(within(first).getByText('15 ene – 29 ene')).toBeInTheDocument();
    expect(within(first).getByText('—')).toBeInTheDocument();
    expect(within(first).getByRole('button', { name: 'Aportar' })).toBeInTheDocument();
  });

  it('adds up the contributions of the year and ignores other years', async () => {
    await db.savingsContributions.bulkPut([
      { id: '2026-01-15', periodKey: '2026-01-15', amountCents: 20000 },
      { id: '2026-01-30', periodKey: '2026-01-30', amountCents: 30000 },
      { id: '2025-06-15', periodKey: '2025-06-15', amountCents: 50000 },
    ]);
    render(<AhorroPage />);
    await screen.findByLabelText('Acumulado del año');

    expect(accumulated().getByText('$500.00')).toBeInTheDocument();
    const row = screen.getByRole('listitem', {
      name: '2026-01-15 – 2026-01-29',
    });
    expect(within(row).getByText('$200.00')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
  });

  it('navigates to the previous and next year', async () => {
    const user = userEvent.setup();
    render(<AhorroPage />);
    await screen.findByLabelText('Acumulado del año');

    await user.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(screen.getByText('2025')).toHaveClass('period-label');
    expect(
      await screen.findByRole('listitem', { name: '2025-01-15 – 2025-01-29' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByText('2026')).toHaveClass('period-label');
    expect(
      await screen.findByRole('listitem', { name: '2026-01-15 – 2026-01-29' }),
    ).toBeInTheDocument();
  });
});

describe('AhorroPage contribution form', () => {
  it('suggests the surplus of the period and saves the contribution', async () => {
    await seedSurplus();
    const user = userEvent.setup();
    render(<AhorroPage />);
    const row = await screen.findByRole('listitem', {
      name: '2026-01-15 – 2026-01-29',
    });
    await user.click(within(row).getByRole('button', { name: 'Aportar' }));

    expect(
      await screen.findByText('Sobrante del periodo: $970.00'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Monto del aporte')).toHaveValue('');

    await user.type(screen.getByLabelText('Monto del aporte'), '200');
    await user.click(screen.getByRole('button', { name: 'Guardar aporte' }));

    await waitFor(async () => {
      const stored = await db.savingsContributions.get('2026-01-15');
      expect(stored).toEqual({
        id: '2026-01-15',
        periodKey: '2026-01-15',
        amountCents: 20000,
      });
    });
    expect(screen.queryByLabelText('Monto del aporte')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    const updated = await screen.findByRole('listitem', {
      name: '2026-01-15 – 2026-01-29',
    });
    expect(within(updated).getByText('$200.00')).toBeInTheDocument();
    expect(within(updated).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(accumulated().getByText('$200.00')).toBeInTheDocument();
  });

  it('edits an existing contribution with the amount prefilled', async () => {
    await db.savingsContributions.put({
      id: '2026-01-15',
      periodKey: '2026-01-15',
      amountCents: 20000,
    });
    const user = userEvent.setup();
    render(<AhorroPage />);
    const row = await screen.findByRole('listitem', {
      name: '2026-01-15 – 2026-01-29',
    });
    await user.click(within(row).getByRole('button', { name: 'Editar' }));

    const input = screen.getByLabelText('Monto del aporte');
    expect(input).toHaveValue('200');
    await user.clear(input);
    await user.type(input, '300');
    await user.click(screen.getByRole('button', { name: 'Guardar aporte' }));

    await waitFor(async () => {
      const stored = await db.savingsContributions.get('2026-01-15');
      expect(stored?.amountCents).toBe(30000);
    });
    expect(await db.savingsContributions.count()).toBe(1);
  });

  it('rejects an invalid amount and stores nothing', async () => {
    const user = userEvent.setup();
    render(<AhorroPage />);
    const row = await screen.findByRole('listitem', {
      name: '2026-01-15 – 2026-01-29',
    });
    await user.click(within(row).getByRole('button', { name: 'Aportar' }));

    await user.type(screen.getByLabelText('Monto del aporte'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Guardar aporte' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'El monto del aporte debe ser un número válido en dólares.',
    );
    expect(await db.savingsContributions.count()).toBe(0);
  });

  it('removes the contribution when the amount is zero', async () => {
    await db.savingsContributions.put({
      id: '2026-01-15',
      periodKey: '2026-01-15',
      amountCents: 20000,
    });
    const user = userEvent.setup();
    render(<AhorroPage />);
    const row = await screen.findByRole('listitem', {
      name: '2026-01-15 – 2026-01-29',
    });
    await user.click(within(row).getByRole('button', { name: 'Editar' }));

    const input = screen.getByLabelText('Monto del aporte');
    await user.clear(input);
    await user.type(input, '0');
    await user.click(screen.getByRole('button', { name: 'Guardar aporte' }));

    await waitFor(async () => {
      expect(await db.savingsContributions.count()).toBe(0);
    });
    expect(accumulated().getByText('$0.00')).toBeInTheDocument();
  });

  it('cancels the form without storing anything', async () => {
    const user = userEvent.setup();
    render(<AhorroPage />);
    const row = await screen.findByRole('listitem', {
      name: '2026-01-15 – 2026-01-29',
    });
    await user.click(within(row).getByRole('button', { name: 'Aportar' }));

    await user.type(screen.getByLabelText('Monto del aporte'), '200');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByLabelText('Monto del aporte')).not.toBeInTheDocument();
    expect(await db.savingsContributions.count()).toBe(0);
  });
});
