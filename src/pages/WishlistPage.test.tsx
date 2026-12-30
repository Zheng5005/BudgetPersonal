import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WishlistPage from './WishlistPage';
import { db, ensureSettings } from '../db/schema';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 0, 20, 12, 0, 0));
  await db.wishlistItems.clear();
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
 * Annual savings 20000, real income 100000 and a per-period fixed expense
 * of 5000 in the current quincena: the free surplus is 75000.
 */
async function seedMoney() {
  await db.savingsContributions.put({
    id: '2026-01-15',
    periodKey: '2026-01-15',
    amountCents: 20000,
  });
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
    date: '2026-01-15',
    amountCents: 100000,
  });
  await db.fixedExpenses.put({
    id: 'f1',
    name: 'Servicios',
    amountCents: 5000,
    frequency: 'per-period',
    active: true,
  });
}

async function seedItems() {
  await db.wishlistItems.bulkPut([
    {
      id: 'w1',
      title: 'Laptop',
      priceCents: 30000,
      createdAt: '2026-01-19T10:00:00.000Z',
    },
    {
      id: 'w2',
      title: 'Bicicleta',
      priceCents: 90000,
      createdAt: '2026-01-18T10:00:00.000Z',
    },
  ]);
}

function disponible() {
  return within(screen.getByLabelText('Disponible'));
}

describe('WishlistPage items', () => {
  it('shows the empty state when there are no items', async () => {
    render(<WishlistPage />);
    expect(
      await screen.findByText('Todavía no hay artículos en tu wishlist.'),
    ).toBeInTheDocument();
  });

  it('creates an item with the title, the price and the creation date', async () => {
    const user = userEvent.setup();
    render(<WishlistPage />);
    await screen.findByLabelText('Disponible');

    await user.type(screen.getByLabelText('Título'), 'Laptop');
    await user.type(screen.getByLabelText('Precio'), '300');
    await user.click(screen.getByRole('button', { name: 'Agregar artículo' }));

    await waitFor(async () => {
      expect(await db.wishlistItems.count()).toBe(1);
    });
    const stored = await db.wishlistItems.toCollection().first();
    expect(stored?.title).toBe('Laptop');
    expect(stored?.priceCents).toBe(30000);
    expect(stored?.createdAt).toBe(new Date().toISOString());

    const row = await screen.findByRole('listitem', { name: 'Laptop' });
    expect(within(row).getByText('$300.00')).toBeInTheDocument();
  });

  it('rejects an empty title and stores nothing', async () => {
    const user = userEvent.setup();
    render(<WishlistPage />);
    await screen.findByLabelText('Disponible');

    await user.type(screen.getByLabelText('Precio'), '300');
    await user.click(screen.getByRole('button', { name: 'Agregar artículo' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('El título del artículo es obligatorio.');
    expect(await db.wishlistItems.count()).toBe(0);
  });

  it('rejects an invalid price and stores nothing', async () => {
    const user = userEvent.setup();
    render(<WishlistPage />);
    await screen.findByLabelText('Disponible');

    await user.type(screen.getByLabelText('Título'), 'Laptop');
    await user.type(screen.getByLabelText('Precio'), 'abc');
    await user.click(screen.getByRole('button', { name: 'Agregar artículo' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('El precio debe ser un número mayor que cero.');
    expect(await db.wishlistItems.count()).toBe(0);
  });

  it('rejects a zero price and stores nothing', async () => {
    const user = userEvent.setup();
    render(<WishlistPage />);
    await screen.findByLabelText('Disponible');

    await user.type(screen.getByLabelText('Título'), 'Laptop');
    await user.type(screen.getByLabelText('Precio'), '0');
    await user.click(screen.getByRole('button', { name: 'Agregar artículo' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('El precio debe ser un número mayor que cero.');
    expect(await db.wishlistItems.count()).toBe(0);
  });

  it('edits the title and the price keeping the id and the creation date', async () => {
    await db.wishlistItems.put({
      id: 'w1',
      title: 'Laptop',
      priceCents: 30000,
      createdAt: '2026-01-19T10:00:00.000Z',
    });
    const user = userEvent.setup();
    render(<WishlistPage />);
    const row = await screen.findByRole('listitem', { name: 'Laptop' });
    await user.click(within(row).getByRole('button', { name: 'Editar' }));

    const title = screen.getByLabelText('Título');
    expect(title).toHaveValue('Laptop');
    await user.clear(title);
    await user.type(title, 'Laptop nueva');
    const price = screen.getByLabelText('Precio');
    expect(price).toHaveValue('300');
    await user.clear(price);
    await user.type(price, '450');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(async () => {
      const stored = await db.wishlistItems.get('w1');
      expect(stored?.title).toBe('Laptop nueva');
      expect(stored?.priceCents).toBe(45000);
      expect(stored?.createdAt).toBe('2026-01-19T10:00:00.000Z');
    });
    expect(await db.wishlistItems.count()).toBe(1);
  });

  it('deletes an item', async () => {
    await db.wishlistItems.put({
      id: 'w1',
      title: 'Laptop',
      priceCents: 30000,
      createdAt: '2026-01-19T10:00:00.000Z',
    });
    const user = userEvent.setup();
    render(<WishlistPage />);
    const row = await screen.findByRole('listitem', { name: 'Laptop' });
    await user.click(within(row).getByRole('button', { name: 'Eliminar' }));

    await waitFor(async () => {
      expect(await db.wishlistItems.count()).toBe(0);
    });
    expect(
      await screen.findByText('Todavía no hay artículos en tu wishlist.'),
    ).toBeInTheDocument();
  });

  it('renders the link and the thumbnail of an item, and omits them when absent', async () => {
    await db.wishlistItems.bulkPut([
      {
        id: 'w1',
        title: 'Laptop',
        priceCents: 30000,
        url: 'https://example.com/laptop',
        imageUrl: 'https://example.com/laptop.png',
        createdAt: '2026-01-19T10:00:00.000Z',
      },
      {
        id: 'w2',
        title: 'Bicicleta',
        priceCents: 90000,
        createdAt: '2026-01-18T10:00:00.000Z',
      },
    ]);
    render(<WishlistPage />);

    const withLink = await screen.findByRole('listitem', { name: 'Laptop' });
    const link = within(withLink).getByRole('link', { name: 'Ver artículo' });
    expect(link).toHaveAttribute('href', 'https://example.com/laptop');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    const image = within(withLink).getByRole('img', { name: 'Laptop' });
    expect(image).toHaveAttribute('src', 'https://example.com/laptop.png');
    expect(image).toHaveAttribute('loading', 'lazy');

    const withoutLink = screen.getByRole('listitem', { name: 'Bicicleta' });
    expect(
      within(withoutLink).queryByRole('link', { name: 'Ver artículo' }),
    ).not.toBeInTheDocument();
    expect(within(withoutLink).queryByRole('img')).not.toBeInTheDocument();
  });
});

describe('WishlistPage affordability', () => {
  it('filters by the source of money and badges every item', async () => {
    await seedMoney();
    await seedItems();
    const user = userEvent.setup();
    render(<WishlistPage />);
    await screen.findByLabelText('Disponible');

    // Ambos (default): savings 20000 + surplus 75000.
    expect(screen.getByRole('button', { name: 'Ambos' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(disponible().getByText('$950.00')).toBeInTheDocument();
    let laptop = await screen.findByRole('listitem', { name: 'Laptop' });
    let bici = screen.getByRole('listitem', { name: 'Bicicleta' });
    expect(within(laptop).getByText('Te alcanza')).toBeInTheDocument();
    expect(within(bici).getByText('Te alcanza')).toBeInTheDocument();

    // Ahorro: only the annual savings.
    await user.click(screen.getByRole('button', { name: 'Ahorro' }));
    expect(disponible().getByText('$200.00')).toBeInTheDocument();
    laptop = screen.getByRole('listitem', { name: 'Laptop' });
    bici = screen.getByRole('listitem', { name: 'Bicicleta' });
    expect(within(laptop).getByText('Faltan $100.00')).toBeInTheDocument();
    expect(within(bici).getByText('Faltan $700.00')).toBeInTheDocument();

    // Sobrante: only the free surplus of the current quincena.
    await user.click(screen.getByRole('button', { name: 'Sobrante' }));
    expect(disponible().getByText('$750.00')).toBeInTheDocument();
    laptop = screen.getByRole('listitem', { name: 'Laptop' });
    bici = screen.getByRole('listitem', { name: 'Bicicleta' });
    expect(within(laptop).getByText('Te alcanza')).toBeInTheDocument();
    expect(within(bici).getByText('Faltan $150.00')).toBeInTheDocument();
  });
});
