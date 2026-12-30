import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

describe('App navigation', () => {
  it('starts on the dashboard placeholder', () => {
    render(<App />);
    expect(
      screen.getByRole('heading', { name: 'Dashboard', level: 2 }),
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

  it('shows a placeholder for sections built in later phases', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Wishlist' }));
    expect(
      screen.getByText(
        'Próximamente: esta sección se construye en una fase posterior.',
      ),
    ).toBeInTheDocument();
  });
});