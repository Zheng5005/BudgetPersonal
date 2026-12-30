import { useEffect, useState } from 'react';
import { db } from '../db/schema';
import { getPeriodsForYear } from '../domain/periods';
import { useSettings } from '../hooks/useSettings';

export default function SettingsPage() {
  const settings = useSettings();
  const [draft, setDraft] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (settings) {
      setDraft(settings.paydays.map(String));
    }
  }, [settings]);

  if (!settings) return <p>Cargando…</p>;

  const parsed = draft.map((d) => Number(d.trim()));
  const valid =
    parsed.length > 0 &&
    parsed.every((n) => Number.isInteger(n) && n >= 1 && n <= 31);

  async function handleSave() {
    if (!valid || !settings) {
      setError('Los días de pago deben ser números enteros entre 1 y 31.');
      setSaved(false);
      return;
    }
    const paydays = [...new Set(parsed)].sort((a, b) => a - b);
    await db.settings.put({ ...settings, paydays });
    setError(null);
    setSaved(true);
  }

  function updateDraft(index: number, value: string) {
    setDraft((prev) => prev.map((d, i) => (i === index ? value : d)));
    setSaved(false);
  }

  const now = new Date();
  const previewPaydays = valid
    ? [...new Set(parsed)].sort((a, b) => a - b)
    : settings.paydays;
  const preview = getPeriodsForYear(now.getFullYear(), previewPaydays).filter(
    (p) => p.month === now.getMonth() + 1,
  );

  return (
    <section aria-labelledby="settings-title">
      <h2 id="settings-title">Ajustes</h2>
      <h3>Días de pago</h3>
      <p>
        Las quincenas se cuentan desde tus días de pago. Si un día no existe en
        un mes (por ejemplo, el 30 en febrero), se usa el último día del mes.
      </p>
      <ul className="payday-list">
        {draft.map((value, i) => (
          <li key={i}>
            <label>
              Día de pago {i + 1}
              <input
                type="number"
                min={1}
                max={31}
                value={value}
                onChange={(e) => updateDraft(i, e.target.value)}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setDraft((prev) => prev.filter((_, j) => j !== i));
                setSaved(false);
              }}
              disabled={draft.length <= 1}
            >
              Quitar
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          setDraft((prev) => [...prev, '']);
          setSaved(false);
        }}
      >
        Agregar día de pago
      </button>
      <div className="settings-actions">
        <button type="button" className="primary" onClick={handleSave}>
          Guardar
        </button>
        {saved && <span role="status">Guardado.</span>}
        {error && <span role="alert">{error}</span>}
      </div>
      <h3>Vista previa del mes actual</h3>
      <ul className="ruled">
        {preview.map((p) => (
          <li key={p.key}>
            {p.start} → {p.end}
          </li>
        ))}
      </ul>
    </section>
  );
}