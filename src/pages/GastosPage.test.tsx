import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GastosPage from './GastosPage';
import { db, type FixedExpense } from '../db/schema';
import { todayISO } from '../domain/periods';

const alquiler: FixedExpense = {
  id: 'f1',
  name: 'Alquiler',
  amountCents: 50000,
  frequency: 'per-period',
  active: true,
};

beforeEach(async () => {
  await db.fixedExpenses.clear();
  await db.expenses.clear();
});

/**
 * Amount inputs of both forms: index 0 is the fixed expense amount,
 * index 1 the loose expense amount. Labels are distinct for accessibility.
 */
function montos(): HTMLInputElement[] {
  return [
    screen.getByLabelText('Monto'),
    screen.getByLabelText('Monto del gasto'),
  ] as HTMLInputElement[];
}

describe('GastosPage fixed expenses', () => {
  it('creates a fixed expense paid every period', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Nombre');
    await user.type(screen.getByLabelText('Nombre'), 'Alquiler');
    await user.type(montos()[0], '500');
    await user.selectOptions(screen.getByLabelText('Frecuencia'), 'per-period');
    await user.click(screen.getByRole('button', { name: 'Agregar gasto fijo' }));

    const row = await screen.findByRole('listitem', { name: 'Alquiler' });
    expect(within(row).getByText('Cada quincena')).toBeInTheDocument();
    expect(within(row).getByText('$500.00')).toBeInTheDocument();

    const stored = await db.fixedExpenses.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe('Alquiler');
    expect(stored[0].amountCents).toBe(50000);
    expect(stored[0].frequency).toBe('per-period');
    expect(stored[0].active).toBe(true);
  });

  it('creates a fixed expense paid monthly', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Nombre');
    await user.type(screen.getByLabelText('Nombre'), 'Internet');
    await user.type(montos()[0], '30');
    await user.selectOptions(screen.getByLabelText('Frecuencia'), 'monthly');
    await user.click(screen.getByRole('button', { name: 'Agregar gasto fijo' }));

    const row = await screen.findByRole('listitem', { name: 'Internet' });
    expect(within(row).getByText('Mensual')).toBeInTheDocument();
    expect(within(row).getByText('$30.00')).toBeInTheDocument();

    const stored = await db.fixedExpenses.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].frequency).toBe('monthly');
    expect(stored[0].amountCents).toBe(3000);
  });

  it('rejects an invalid amount and stores nothing', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Nombre');
    await user.type(screen.getByLabelText('Nombre'), 'Alquiler');
    await user.type(montos()[0], 'abc');
    await user.click(screen.getByRole('button', { name: 'Agregar gasto fijo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El monto debe ser un número válido en dólares.',
    );
    expect(await db.fixedExpenses.count()).toBe(0);
  });

  it('rejects an empty name and stores nothing', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Nombre');
    await user.click(screen.getByRole('button', { name: 'Agregar gasto fijo' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El nombre del gasto es obligatorio.',
    );
    expect(await db.fixedExpenses.count()).toBe(0);
  });

  it('edits the name of a fixed expense', async () => {
    await db.fixedExpenses.put(alquiler);
    const user = userEvent.setup();
    render(<GastosPage />);
    const row = await screen.findByRole('listitem', { name: 'Alquiler' });
    await user.click(within(row).getByRole('button', { name: 'Editar' }));

    const nameInput = screen.getByLabelText('Nombre');
    await user.clear(nameInput);
    await user.type(nameInput, 'Alquiler nuevo');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(async () => {
      const stored = await db.fixedExpenses.get('f1');
      expect(stored?.name).toBe('Alquiler nuevo');
      expect(stored?.active).toBe(true);
    });
    expect(
      await screen.findByRole('listitem', { name: 'Alquiler nuevo' }),
    ).toBeInTheDocument();
  });

  it('cancels an edit without storing anything', async () => {
    await db.fixedExpenses.put(alquiler);
    const user = userEvent.setup();
    render(<GastosPage />);
    const row = await screen.findByRole('listitem', { name: 'Alquiler' });
    await user.click(within(row).getByRole('button', { name: 'Editar' }));

    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument();
    const nameInput = screen.getByLabelText('Nombre');
    await user.clear(nameInput);
    await user.type(nameInput, 'Cambio');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.getByRole('button', { name: 'Agregar gasto fijo' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre')).toHaveValue('');
    const stored = await db.fixedExpenses.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].name).toBe('Alquiler');
  });

  it('deactivates and reactivates a fixed expense', async () => {
    await db.fixedExpenses.put(alquiler);
    const user = userEvent.setup();
    render(<GastosPage />);
    const row = await screen.findByRole('listitem', { name: 'Alquiler' });
    await user.click(within(row).getByRole('button', { name: 'Desactivar' }));

    await waitFor(async () => {
      expect((await db.fixedExpenses.get('f1'))?.active).toBe(false);
    });
    const inactiveRow = await screen.findByRole('listitem', { name: 'Alquiler' });
    expect(within(inactiveRow).getByText('Inactivo')).toBeInTheDocument();

    await user.click(within(inactiveRow).getByRole('button', { name: 'Activar' }));
    await waitFor(async () => {
      expect((await db.fixedExpenses.get('f1'))?.active).toBe(true);
    });
  });

  it('deletes a fixed expense without touching loose expenses', async () => {
    await db.fixedExpenses.put(alquiler);
    await db.expenses.put({
      id: 'e1',
      date: '2026-01-16',
      description: 'Supermercado',
      amountCents: 2500,
    });
    const user = userEvent.setup();
    render(<GastosPage />);
    const row = await screen.findByRole('listitem', { name: 'Alquiler' });
    await user.click(within(row).getByRole('button', { name: 'Eliminar' }));

    await waitFor(async () => {
      expect(await db.fixedExpenses.count()).toBe(0);
    });
    expect(await db.expenses.count()).toBe(1);
    expect(
      await screen.findByRole('listitem', { name: '2026-01-16 Supermercado $25.00' }),
    ).toBeInTheDocument();
  });

  it('lists fixed expenses ordered by name', async () => {
    await db.fixedExpenses.bulkPut([
      { id: 'f2', name: 'Zebra', amountCents: 100, frequency: 'per-period', active: true },
      { id: 'f1', name: 'Alquiler', amountCents: 200, frequency: 'per-period', active: true },
    ]);
    render(<GastosPage />);
    await screen.findByRole('listitem', { name: 'Alquiler' });
    const items = screen.getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('aria-label'))).toEqual([
      'Alquiler',
      'Zebra',
    ]);
  });
});

describe('GastosPage monthly target', () => {
  it('creates a monthly fixed expense targeting the second quincena', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Nombre');
    await user.type(screen.getByLabelText('Nombre'), 'Internet');
    await user.type(montos()[0], '30');
    await user.selectOptions(screen.getByLabelText('Frecuencia'), 'monthly');
    const quincena = await screen.findByLabelText('Quincena del mes');
    await user.selectOptions(quincena, '2');
    await user.click(screen.getByRole('button', { name: 'Agregar gasto fijo' }));

    const row = await screen.findByRole('listitem', { name: 'Internet' });
    expect(within(row).getByText('Mensual · 2ª')).toBeInTheDocument();

    const stored = await db.fixedExpenses.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].frequency).toBe('monthly');
    expect(stored[0].periodIndex).toBe(2);
  });

  it('shows the quincena select only for monthly expenses', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Nombre');
    expect(screen.queryByLabelText('Quincena del mes')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Frecuencia'), 'monthly');
    expect(await screen.findByLabelText('Quincena del mes')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Frecuencia'), 'per-period');
    expect(screen.queryByLabelText('Quincena del mes')).not.toBeInTheDocument();
  });

  it('omits the target for per-period expenses', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Nombre');
    await user.type(screen.getByLabelText('Nombre'), 'Alquiler');
    await user.type(montos()[0], '500');
    await user.click(screen.getByRole('button', { name: 'Agregar gasto fijo' }));

    const stored = await db.fixedExpenses.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].periodIndex).toBeUndefined();
  });

  it('changes the target when editing a monthly fixed expense', async () => {
    await db.fixedExpenses.put({
      id: 'f1',
      name: 'Internet',
      amountCents: 3000,
      frequency: 'monthly',
      periodIndex: 2,
      active: true,
    });
    const user = userEvent.setup();
    render(<GastosPage />);
    const row = await screen.findByRole('listitem', { name: 'Internet' });
    await user.click(within(row).getByRole('button', { name: 'Editar' }));

    const quincena = await screen.findByLabelText('Quincena del mes');
    expect(quincena).toHaveValue('2');
    await user.selectOptions(quincena, '1');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(async () => {
      const stored = await db.fixedExpenses.get('f1');
      expect(stored?.periodIndex).toBe(1);
    });
    const updated = await screen.findByRole('listitem', { name: 'Internet' });
    expect(within(updated).getByText('Mensual')).toBeInTheDocument();
  });
});

describe('GastosPage loose expenses', () => {
  it('registers a loose expense with today as default date', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Descripción');
    await user.type(screen.getByLabelText('Descripción'), 'Supermercado');
    await user.type(montos()[1], '25.50');
    await user.click(screen.getByRole('button', { name: 'Registrar gasto' }));

    const row = await screen.findByRole('listitem', {
      name: `${todayISO()} Supermercado $25.50`,
    });
    expect(within(row).getByText(todayISO())).toBeInTheDocument();
    expect(within(row).getByText('Supermercado')).toBeInTheDocument();
    expect(within(row).getByText('$25.50')).toBeInTheDocument();

    const stored = await db.expenses.toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0].date).toBe(todayISO());
    expect(stored[0].description).toBe('Supermercado');
    expect(stored[0].amountCents).toBe(2550);
  });

  it('rejects an invalid amount and stores nothing', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Descripción');
    await user.type(screen.getByLabelText('Descripción'), 'Supermercado');
    await user.type(montos()[1], 'abc');
    await user.click(screen.getByRole('button', { name: 'Registrar gasto' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El monto del gasto debe ser un número mayor que cero.',
    );
    expect(await db.expenses.count()).toBe(0);
  });

  it('rejects a zero amount and stores nothing', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Descripción');
    await user.type(screen.getByLabelText('Descripción'), 'Supermercado');
    await user.type(montos()[1], '0');
    await user.click(screen.getByRole('button', { name: 'Registrar gasto' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El monto del gasto debe ser un número mayor que cero.',
    );
    expect(await db.expenses.count()).toBe(0);
  });

  it('rejects an empty description and stores nothing', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Descripción');
    await user.type(montos()[1], '25');
    await user.click(screen.getByRole('button', { name: 'Registrar gasto' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La descripción es obligatoria.',
    );
    expect(await db.expenses.count()).toBe(0);
  });

  it('rejects an empty date and stores nothing', async () => {
    const user = userEvent.setup();
    render(<GastosPage />);
    await screen.findByLabelText('Descripción');
    await user.type(screen.getByLabelText('Descripción'), 'Supermercado');
    await user.type(montos()[1], '25');
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: 'Registrar gasto' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La fecha del gasto es obligatoria.',
    );
    expect(await db.expenses.count()).toBe(0);
  });

  it('deletes a loose expense', async () => {
    await db.expenses.put({
      id: 'e1',
      date: '2026-01-16',
      description: 'Supermercado',
      amountCents: 2500,
    });
    const user = userEvent.setup();
    render(<GastosPage />);
    const row = await screen.findByRole('listitem', {
      name: '2026-01-16 Supermercado $25.00',
    });
    await user.click(within(row).getByRole('button', { name: 'Eliminar' }));

    await waitFor(async () => {
      expect(await db.expenses.count()).toBe(0);
    });
  });
});

describe('GastosPage empty states', () => {
  it('shows the empty states when there are no expenses', async () => {
    render(<GastosPage />);
    expect(await screen.findByText('Todavía no hay gastos fijos.')).toBeInTheDocument();
    expect(await screen.findByText('Todavía no hay gastos sueltos.')).toBeInTheDocument();
  });
});
