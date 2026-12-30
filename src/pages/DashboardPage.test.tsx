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
});