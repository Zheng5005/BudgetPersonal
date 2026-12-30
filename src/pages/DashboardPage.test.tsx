import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DashboardPage from './DashboardPage';
import { db, ensureSettings } from '../db/schema';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 0, 20, 12, 0, 0));
  await db.incomeSources.clear();
  await db.incomeEntries.clear();
  await db.fixedExpenses.clear();
  await db.expenses.clear();
  await db.savingsContributions.clear();
  await db.settings.clear();
  await ensureSettings();
});

afterEach(() => {
  vi.useRealTimers();
});

async function seedMixed() {
  await db.incomeSources.bulkPut([
    { id: 's1', name: 'Sueldo', kind: 'fixed', expectedCents: 100000, active: true },
    { id: 's2', name: 'Freelance', kind: 'spontaneous', expectedCents: 0, active: true },
  ]);
  await db.incomeEntries.bulkPut([
    { id: 'e1', sourceId: 's1', date: '2026-01-15', amountCents: 100000 },
    { id: 'e2', sourceId: 's2', date: '2026-01-20', amountCents: 25000 },
    { id: 'e3', sourceId: 's1', date: '2026-02-01', amountCents: 90000 },
  ]);
}

function card(label: string) {
  return within(screen.getByLabelText(label));
}

describe('DashboardPage', () => {
  it('shows expected, real and difference for the current quincena', async () => {
    await seedMixed();
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    expect(card('Esperado').getByText('$1,000.00')).toBeInTheDocument();
    expect(card('Real').getByText('$1,250.00')).toBeInTheDocument();
    expect(card('Diferencia').getByText('+$250.00')).toBeInTheDocument();
    expect(screen.getByText(/15 ene/)).toBeInTheDocument();
  });

  it('shows a per-source breakdown', async () => {
    await seedMixed();
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    const sueldo = await screen.findByRole('listitem', { name: 'Sueldo' });
    expect(within(sueldo).getAllByText('$1,000.00')).toHaveLength(2);
    const freelance = screen.getByRole('listitem', { name: 'Freelance' });
    expect(within(freelance).getByText('$250.00')).toBeInTheDocument();
    expect(within(freelance).getByText('Espontáneo')).toBeInTheDocument();
  });

  it('aggregates the month in the monthly view', async () => {
    await seedMixed();
    const user = userEvent.setup();
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    await user.click(screen.getByRole('button', { name: 'Mes' }));
    await waitFor(() =>
      expect(card('Esperado').getByText('$2,000.00')).toBeInTheDocument(),
    );
    expect(card('Real').getByText('$2,150.00')).toBeInTheDocument();
    expect(card('Diferencia').getByText('+$150.00')).toBeInTheDocument();
    expect(screen.getByText(/enero de 2026/)).toBeInTheDocument();
  });

  it('navigates to the next quincena and recomputes', async () => {
    await seedMixed();
    const user = userEvent.setup();
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() =>
      expect(card('Real').getByText('$900.00')).toBeInTheDocument(),
    );
    expect(card('Esperado').getByText('$1,000.00')).toBeInTheDocument();
    expect(card('Diferencia').getByText('-$100.00')).toBeInTheDocument();
    expect(screen.getByText(/30 ene/)).toBeInTheDocument();
  });

  it('shows zeros and a hint with no sources', async () => {
    render(<DashboardPage />);
    expect(
      await screen.findByText('Agregá fuentes de ingreso para ver tu presupuesto.'),
    ).toBeInTheDocument();
    await screen.findByLabelText('Esperado');
    expect(card('Esperado').getByText('$0.00')).toBeInTheDocument();
    expect(card('Real').getByText('$0.00')).toBeInTheDocument();
  });

  it('shows expenses and surplus for the current quincena', async () => {
    await seedMixed();
    await db.fixedExpenses.bulkPut([
      { id: 'f1', name: 'Servicios', amountCents: 5000, frequency: 'per-period', active: true },
      { id: 'f2', name: 'Renta', amountCents: 20000, frequency: 'monthly', active: true },
    ]);
    await db.expenses.put({ id: 'x1', date: '2026-01-20', description: 'Cena', amountCents: 3000 });
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    expect(card('Gastos').getByText('$280.00')).toBeInTheDocument();
    expect(card('Sobrante').getByText('$970.00')).toBeInTheDocument();
  });

  it('aggregates expenses and surplus in the monthly view', async () => {
    await seedMixed();
    await db.fixedExpenses.bulkPut([
      { id: 'f1', name: 'Servicios', amountCents: 5000, frequency: 'per-period', active: true },
      { id: 'f2', name: 'Renta', amountCents: 20000, frequency: 'monthly', active: true },
    ]);
    await db.expenses.bulkPut([
      { id: 'x1', date: '2026-01-20', description: 'Cena', amountCents: 3000 },
      { id: 'x2', date: '2026-02-01', description: 'Libro', amountCents: 4000 },
    ]);
    const user = userEvent.setup();
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    await user.click(screen.getByRole('button', { name: 'Mes' }));
    await waitFor(() =>
      expect(card('Gastos').getByText('$370.00')).toBeInTheDocument(),
    );
    expect(card('Sobrante').getByText('$1,780.00')).toBeInTheDocument();
  });

  it('does not charge the monthly fixed expense in the second quincena', async () => {
    await seedMixed();
    await db.fixedExpenses.bulkPut([
      { id: 'f1', name: 'Servicios', amountCents: 5000, frequency: 'per-period', active: true },
      { id: 'f2', name: 'Renta', amountCents: 20000, frequency: 'monthly', active: true },
    ]);
    await db.expenses.put({ id: 'x2', date: '2026-02-01', description: 'Libro', amountCents: 4000 });
    const user = userEvent.setup();
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() =>
      expect(card('Gastos').getByText('$90.00')).toBeInTheDocument(),
    );
    expect(card('Sobrante').getByText('$810.00')).toBeInTheDocument();
  });
});

describe('DashboardPage expense breakdown', () => {
  const fixedExpenses = [
    { id: 'f1', name: 'Servicios', amountCents: 5000, frequency: 'per-period' as const, active: true },
    { id: 'f2', name: 'Renta', amountCents: 20000, frequency: 'monthly' as const, active: true },
    { id: 'f3', name: 'Internet', amountCents: 3000, frequency: 'monthly' as const, periodIndex: 2, active: true },
  ];

  it('breaks down the expenses of the first quincena', async () => {
    await seedMixed();
    await db.fixedExpenses.bulkPut(fixedExpenses);
    await db.expenses.put({ id: 'x1', date: '2026-01-20', description: 'Cena', amountCents: 3000 });
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');

    const servicios = await screen.findByRole('listitem', { name: 'Servicios' });
    expect(within(servicios).getByText('Cada quincena')).toBeInTheDocument();
    expect(within(servicios).getByText('$50.00')).toBeInTheDocument();

    const renta = screen.getByRole('listitem', { name: 'Renta' });
    expect(within(renta).getByText('Mensual')).toBeInTheDocument();
    expect(within(renta).getByText('$200.00')).toBeInTheDocument();

    expect(screen.queryByRole('listitem', { name: 'Internet' })).not.toBeInTheDocument();

    const cena = screen.getByRole('listitem', { name: '2026-01-20 Cena $30.00' });
    expect(within(cena).getByText('$30.00')).toBeInTheDocument();

    const total = screen.getByRole('listitem', { name: 'Total' });
    expect(within(total).getByText('$280.00')).toBeInTheDocument();
    expect(card('Gastos').getByText('$280.00')).toBeInTheDocument();
  });

  it('shows the targeted monthly expense in the second quincena', async () => {
    await seedMixed();
    await db.fixedExpenses.bulkPut(fixedExpenses);
    const user = userEvent.setup();
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() => expect(card('Gastos').getByText('$80.00')).toBeInTheDocument());

    const internet = await screen.findByRole('listitem', { name: 'Internet' });
    expect(within(internet).getByText('Mensual · 2ª')).toBeInTheDocument();
    expect(within(internet).getByText('$30.00')).toBeInTheDocument();
    expect(screen.queryByRole('listitem', { name: 'Renta' })).not.toBeInTheDocument();
  });

  it('aggregates the breakdown in the monthly view', async () => {
    await seedMixed();
    await db.fixedExpenses.bulkPut(fixedExpenses);
    await db.expenses.put({ id: 'x1', date: '2026-01-20', description: 'Cena', amountCents: 3000 });
    const user = userEvent.setup();
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    await user.click(screen.getByRole('button', { name: 'Mes' }));
    await waitFor(() => expect(card('Gastos').getByText('$360.00')).toBeInTheDocument());

    const servicios = await screen.findByRole('listitem', { name: 'Servicios' });
    expect(within(servicios).getByText('$100.00')).toBeInTheDocument();
    const renta = screen.getByRole('listitem', { name: 'Renta' });
    expect(within(renta).getByText('$200.00')).toBeInTheDocument();
    const internet = screen.getByRole('listitem', { name: 'Internet' });
    expect(within(internet).getByText('$30.00')).toBeInTheDocument();

    const total = screen.getByRole('listitem', { name: 'Total' });
    expect(within(total).getByText('$360.00')).toBeInTheDocument();
  });

  it('excludes loose expenses outside the viewed period', async () => {
    await seedMixed();
    await db.expenses.put({ id: 'x2', date: '2026-02-15', description: 'Libro', amountCents: 4000 });
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    expect(
      screen.queryByRole('listitem', { name: '2026-02-15 Libro $40.00' }),
    ).not.toBeInTheDocument();
    expect(card('Gastos').getByText('$0.00')).toBeInTheDocument();
  });

  it('shows the empty state when the period has no expenses', async () => {
    await seedMixed();
    render(<DashboardPage />);
    await screen.findByLabelText('Esperado');
    expect(await screen.findByText('No hay gastos en este periodo.')).toBeInTheDocument();
  });
});

describe('DashboardPage savings', () => {
  it('shows the savings of the period and subtracts them from the surplus', async () => {
    await seedMixed();
    await db.fixedExpenses.bulkPut([
      { id: 'f1', name: 'Servicios', amountCents: 5000, frequency: 'per-period', active: true },
      { id: 'f2', name: 'Renta', amountCents: 20000, frequency: 'monthly', active: true },
    ]);
    await db.expenses.put({ id: 'x1', date: '2026-01-20', description: 'Cena', amountCents: 3000 });
    await db.savingsContributions.put({
      id: '2026-01-15',
      periodKey: '2026-01-15',
      amountCents: 20000,
    });
    render(<DashboardPage />);
    await screen.findByLabelText('Ahorro');
    expect(card('Gastos').getByText('$280.00')).toBeInTheDocument();
    expect(card('Ahorro').getByText('$200.00')).toBeInTheDocument();
    expect(card('Sobrante').getByText('$770.00')).toBeInTheDocument();
  });

  it('sums the contributions of both January periods in the monthly view', async () => {
    await seedMixed();
    await db.savingsContributions.bulkPut([
      { id: '2026-01-15', periodKey: '2026-01-15', amountCents: 20000 },
      { id: '2026-01-30', periodKey: '2026-01-30', amountCents: 30000 },
    ]);
    const user = userEvent.setup();
    render(<DashboardPage />);
    await screen.findByLabelText('Ahorro');
    expect(card('Ahorro').getByText('$200.00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mes' }));
    await waitFor(() => expect(card('Ahorro').getByText('$500.00')).toBeInTheDocument());
  });

  it('keeps the previous surplus when there are no contributions', async () => {
    await seedMixed();
    await db.fixedExpenses.bulkPut([
      { id: 'f1', name: 'Servicios', amountCents: 5000, frequency: 'per-period', active: true },
      { id: 'f2', name: 'Renta', amountCents: 20000, frequency: 'monthly', active: true },
    ]);
    await db.expenses.put({ id: 'x1', date: '2026-01-20', description: 'Cena', amountCents: 3000 });
    render(<DashboardPage />);
    await screen.findByLabelText('Ahorro');
    expect(card('Ahorro').getByText('$0.00')).toBeInTheDocument();
    expect(card('Sobrante').getByText('$970.00')).toBeInTheDocument();
  });
});