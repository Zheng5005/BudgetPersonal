import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPage from './SettingsPage';
import { db, ensureSettings } from '../db/schema';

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