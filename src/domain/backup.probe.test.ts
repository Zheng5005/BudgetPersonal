import { describe, expect, it } from 'vitest';
import { buildBackup, parseBackup, type BackupData } from './backup';

function validData(): BackupData {
  return {
    settings: [{ id: 'app', paydays: [15, 30], currency: 'USD' }],
    incomeSources: [
      { id: 's1', name: 'A', kind: 'fixed', expectedCents: 100, active: true },
      { id: 's2', name: 'B', kind: 'spontaneous', expectedCents: 0, active: false },
    ],
    incomeEntries: [
      { id: 'e1', sourceId: 's1', date: '2026-01-15', amountCents: 100 },
    ],
    fixedExpenses: [
      { id: 'f1', name: 'R', amountCents: 50, frequency: 'monthly', periodIndex: 2, active: true },
    ],
    expenses: [
      { id: 'x1', date: '2026-01-16', description: 'S', amountCents: 25, note: 'n' },
    ],
    savingsContributions: [
      { id: '2026-01-15', periodKey: '2026-01-15', amountCents: 200 },
    ],
    wishlistItems: [
      { id: 'w1', title: 'L', priceCents: 300, createdAt: '2026-01-19T10:00:00.000Z', url: 'https://x', imageUrl: 'https://y.png', note: 'nn' },
    ],
  };
}
function text(mut?: (d: any) => void, root?: any): string {
  const data = validData() as any;
  if (mut) mut(data);
  return JSON.stringify(root ?? { version: 1, exportedAt: '2026-01-20T12:00:00.000Z', data });
}

describe('PROBE parseBackup', () => {
  it('accepts a valid roundtrip with all optional fields', () => {
    const b = buildBackup(validData());
    const p = parseBackup(JSON.stringify(b));
    expect(p.ok).toBe(true);
    if (p.ok) expect(p.backup.data).toEqual(validData());
  });
  it('rejects version as string "1"', () => expect(parseBackup(text(undefined, { version: '1', data: validData() })).ok).toBe(false));
  it('rejects missing version', () => expect(parseBackup(text(undefined, { data: validData() })).ok).toBe(false));
  it('rejects missing data', () => expect(parseBackup(JSON.stringify({ version: 1 })).ok).toBe(false));
  it('rejects data as array', () => expect(parseBackup(text(undefined, { version: 1, data: [] })).ok).toBe(false));
  it('accepts missing exportedAt (fallback)', () => {
    const p = parseBackup(JSON.stringify({ version: 1, data: validData() }));
    expect(p.ok).toBe(true);
  });
  it('no partial acceptance: one bad source among many rejects everything', () => {
    const p = parseBackup(text((d) => { d.incomeSources.push({ id: 'bad', name: 42, kind: 'fixed', expectedCents: 1, active: true }); }));
    expect(p.ok).toBe(false);
  });
  it('no partial acceptance: bad record in LAST table rejects all', () => {
    const p = parseBackup(text((d) => { d.wishlistItems.push({ id: 'w2', title: 'x', priceCents: -1, createdAt: 'c' }); }));
    expect(p.ok).toBe(false);
  });
  it('referential integrity is order-independent (entry before source)', () => {
    const p = parseBackup(text((d) => { d.incomeEntries = [{ id: 'e9', sourceId: 's2', date: '2026-02-01', amountCents: 5 }]; }));
    expect(p.ok).toBe(true);
  });
  it('rejects fractional payday 15.5', () => expect(parseBackup(text((d) => { d.settings[0].paydays = [15.5]; })).ok).toBe(false));
  it('rejects string payday "15"', () => expect(parseBackup(text((d) => { d.settings[0].paydays = ['15']; })).ok).toBe(false));
  it('rejects fractional periodIndex 1.5', () => expect(parseBackup(text((d) => { d.fixedExpenses[0].periodIndex = 1.5; })).ok).toBe(false));
  it('rejects boolean amountCents', () => expect(parseBackup(text((d) => { d.expenses[0].amountCents = true; })).ok).toBe(false));
  it('rejects settings list where the SECOND record is invalid', () => {
    const p = parseBackup(text((d) => { d.settings.push({ id: 'app2', paydays: [99], currency: 'USD' }); }));
    expect(p.ok).toBe(false);
  });
  it('rejects non-string id', () => expect(parseBackup(text((d) => { d.incomeSources[0].id = 7; })).ok).toBe(false));
  it('rejects NaN and Infinity amounts', () => {
    expect(parseBackup(text((d) => { d.expenses[0].amountCents = null; })).ok).toBe(false);
    expect(parseBackup('{"version":1,"data":' + JSON.stringify(validData()).replace('"amountCents":25', '"amountCents":1e999') + '}').ok).toBe(false);
  });
  it('DOCUMENTED BEHAVIOR: extra unknown record fields are accepted; note:null accepted', () => {
    const p1 = parseBackup(text((d) => { d.expenses[0].extraField = 'zzz'; }));
    const p2 = parseBackup(text((d) => { d.expenses[0].note = null; }));
    expect(p1.ok).toBe(true);
    expect(p2.ok).toBe(true);
  });
});
