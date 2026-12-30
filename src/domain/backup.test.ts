import { describe, expect, it } from 'vitest';
import { BACKUP_VERSION, buildBackup, parseBackup, type BackupData } from './backup';

const EXPORTED_AT = '2026-01-20T12:00:00.000Z';

/** A complete and valid set of tables. */
function validData(): BackupData {
  return {
    settings: [{ id: 'app', paydays: [15, 30], currency: 'USD' }],
    incomeSources: [
      { id: 's1', name: 'Sueldo', kind: 'fixed', expectedCents: 100000, active: true },
    ],
    incomeEntries: [
      { id: 'e1', sourceId: 's1', date: '2026-01-15', amountCents: 100000 },
    ],
    fixedExpenses: [
      {
        id: 'f1',
        name: 'Servicios',
        amountCents: 5000,
        frequency: 'per-period',
        active: true,
      },
    ],
    expenses: [
      { id: 'x1', date: '2026-01-16', description: 'Supermercado', amountCents: 2500 },
    ],
    savingsContributions: [
      { id: '2026-01-15', periodKey: '2026-01-15', amountCents: 20000 },
    ],
    wishlistItems: [
      {
        id: 'w1',
        title: 'Laptop',
        priceCents: 30000,
        createdAt: '2026-01-19T10:00:00.000Z',
      },
    ],
  };
}

/** Serializes a backup whose tables were mutated to be invalid. */
function payloadWith(mutate: (data: Record<string, unknown>) => void): string {
  const data = validData() as unknown as Record<string, unknown>;
  mutate(data);
  return JSON.stringify({ version: BACKUP_VERSION, exportedAt: EXPORTED_AT, data });
}

function parse(text: string) {
  return parseBackup(text);
}

describe('buildBackup', () => {
  it('builds a versioned payload with the export date and every table', () => {
    const data = validData();
    const backup = buildBackup(data);
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(backup.exportedAt).toBe(new Date(backup.exportedAt).toISOString());
    expect(backup.data).toEqual(data);
  });
});

describe('parseBackup', () => {
  it('round-trips a backup built by buildBackup', () => {
    const data = validData();
    const backup = buildBackup(data);
    const parsed = parse(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.version).toBe(1);
    expect(parsed.backup.exportedAt).toBe(backup.exportedAt);
    expect(parsed.backup.data).toEqual(data);
  });

  it('rejects text that is not JSON', () => {
    expect(parse('not json at all').ok).toBe(false);
    expect(parse('').ok).toBe(false);
  });

  it('rejects a payload that is not a plain object', () => {
    expect(parse('[]').ok).toBe(false);
    expect(parse('"a string"').ok).toBe(false);
    expect(parse('null').ok).toBe(false);
  });

  it('rejects another version', () => {
    const text = JSON.stringify({
      version: 2,
      exportedAt: EXPORTED_AT,
      data: validData(),
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects a backup missing one of the seven tables', () => {
    const data = validData() as unknown as Record<string, unknown>;
    delete data.expenses;
    const text = JSON.stringify({ version: 1, exportedAt: EXPORTED_AT, data });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects a table that is not an array', () => {
    const text = payloadWith((data) => {
      data.wishlistItems = { id: 'w1' };
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects a fractional amount in cents', () => {
    const text = payloadWith((data) => {
      (data.incomeSources as Record<string, unknown>[])[0].expectedCents = 1000.5;
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects a negative amount in cents', () => {
    const text = payloadWith((data) => {
      (data.expenses as Record<string, unknown>[])[0].amountCents = -1;
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects an amount in cents given as a string', () => {
    const text = payloadWith((data) => {
      (data.wishlistItems as Record<string, unknown>[])[0].priceCents = '30000';
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects a malformed date', () => {
    const text = payloadWith((data) => {
      (data.incomeEntries as Record<string, unknown>[])[0].date = '15/01/2026';
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects a malformed period key', () => {
    const text = payloadWith((data) => {
      (data.savingsContributions as Record<string, unknown>[])[0].periodKey = '2026-1-5';
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects an unknown income source kind', () => {
    const text = payloadWith((data) => {
      (data.incomeSources as Record<string, unknown>[])[0].kind = 'variable';
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects an unknown fixed expense frequency', () => {
    const text = payloadWith((data) => {
      (data.fixedExpenses as Record<string, unknown>[])[0].frequency = 'weekly';
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects a deposit pointing to a source that does not exist', () => {
    const text = payloadWith((data) => {
      (data.incomeEntries as Record<string, unknown>[])[0].sourceId = 'ghost';
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects paydays outside 1..31', () => {
    expect(
      parse(
        payloadWith((data) => {
          (data.settings as Record<string, unknown>[])[0].paydays = [15, 32];
        }),
      ).ok,
    ).toBe(false);
    expect(
      parse(
        payloadWith((data) => {
          (data.settings as Record<string, unknown>[])[0].paydays = [0];
        }),
      ).ok,
    ).toBe(false);
  });

  it('rejects an empty payday list', () => {
    const text = payloadWith((data) => {
      (data.settings as Record<string, unknown>[])[0].paydays = [];
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects settings without the app record', () => {
    const text = payloadWith((data) => {
      data.settings = [
        { id: 'other', paydays: [15, 30], currency: 'USD' },
      ];
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects an empty settings table', () => {
    const text = payloadWith((data) => {
      data.settings = [];
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects a currency other than USD', () => {
    const text = payloadWith((data) => {
      (data.settings as Record<string, unknown>[])[0].currency = 'ARS';
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects a period index below one', () => {
    const text = payloadWith((data) => {
      (data.fixedExpenses as Record<string, unknown>[])[0].frequency = 'monthly';
      (data.fixedExpenses as Record<string, unknown>[])[0].periodIndex = 0;
    });
    expect(parse(text).ok).toBe(false);
  });

  it('rejects an optional note that is not a string', () => {
    const text = payloadWith((data) => {
      (data.expenses as Record<string, unknown>[])[0].note = 42;
    });
    expect(parse(text).ok).toBe(false);
  });

  it('accepts optional notes and links when they are strings', () => {
    const text = payloadWith((data) => {
      (data.expenses as Record<string, unknown>[])[0].note = 'con ticket';
      (data.wishlistItems as Record<string, unknown>[])[0].url = 'https://example.com/x';
      (data.wishlistItems as Record<string, unknown>[])[0].imageUrl =
        'https://example.com/x.png';
      (data.incomeEntries as Record<string, unknown>[])[0].note = 'transferencia';
    });
    expect(parse(text).ok).toBe(true);
  });
});

describe('parseBackup paydays normalization', () => {
  it('sorts and deduplicates paydays like the settings form does', () => {
    const text = payloadWith((data) => {
      (data.settings as { paydays: number[] }[])[0].paydays = [30, 15, 15];
    });
    const result = parseBackup(text);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.backup.data.settings[0].paydays).toEqual([15, 30]);
    }
  });
});
