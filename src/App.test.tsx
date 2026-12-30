import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

describe('App navigation', () => {
  it('starts on the dashboard', async () => {
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: 'Dashboard', level: 2 }),
    ).toBeInTheDocument();
  });

  it('switches to Ajustes and shows the payday settings', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Ajustes' }));
    expect(
      await screen.findByRole('heading', { name: 'Ajustes', level: 2 }),
    ).toBeInTheDocument();
    expect(await screen.findByDisplayValue('15')).toBeInTheDocument();
  });

  it('opens the Wishlist section with the item form', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Wishlist' }));
    expect(
      await screen.findByRole('heading', { name: 'Wishlist', level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Agregar artículo' }),
    ).toBeInTheDocument();
  });

  it('opens the Ingresos section with sources and deposits', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Ingresos' }));
    expect(
      await screen.findByRole('heading', { name: 'Fuentes de ingreso', level: 3 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Depósitos', level: 3 }),
    ).toBeInTheDocument();
  });

  it('opens the Gastos section with fixed and loose expenses', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Gastos' }));
    expect(
      await screen.findByRole('heading', { name: 'Gastos fijos', level: 3 }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Gastos sueltos', level: 3 }),
    ).toBeInTheDocument();
  });

  it('opens the Ahorro section with the annual fund', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Ahorro' }));
    expect(
      await screen.findByRole('heading', { name: 'Ahorro', level: 2 }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Acumulado del año', level: 3 }),
    ).toBeInTheDocument();
  });
});