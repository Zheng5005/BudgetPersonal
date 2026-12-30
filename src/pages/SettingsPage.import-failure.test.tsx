import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db, ensureSettings } from '../db/schema';

vi.mock('../db/backup', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/backup')>();
  return {
    ...actual,
    applyBackup: vi.fn(async () => {
      throw new Error('storage failure');
    }),
  };
});

import SettingsPage from './SettingsPage';
import { buildBackup } from '../domain/backup';

beforeEach(async () => {
  await db.settings.clear();
  await ensureSettings();
});

describe('SettingsPage import failure path', () => {
  it('shows an error and keeps data when the restore fails', async () => {
    vi.stubGlobal('confirm', () => true);
    const user = userEvent.setup();
    render(<SettingsPage />);
    const input = await screen.findByLabelText('Importar respaldo');
    const backup = buildBackup({
      settings: [{ id: 'app', paydays: [1, 16], currency: 'USD' }],
      incomeSources: [],
      incomeEntries: [],
      fixedExpenses: [],
      expenses: [],
      savingsContributions: [],
      wishlistItems: [],
    });
    const file = new File([JSON.stringify(backup)], 'b.json', {
      type: 'application/json',
    });
    await user.upload(input, file);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo importar el respaldo.',
    );
    await waitFor(async () => {
      const stored = await db.settings.get('app');
      expect(stored?.paydays).toEqual([15, 30]);
    });
    vi.unstubAllGlobals();
  });
});