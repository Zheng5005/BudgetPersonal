import { useEffect, useState, type ChangeEvent } from 'react';
import { db } from '../db/schema';
import { applyBackup, collectBackup } from '../db/backup';
import { parseBackup } from '../domain/backup';
import { getPeriodsForYear, todayISO } from '../domain/periods';
import { useSettings } from '../hooks/useSettings';

const INVALID_BACKUP_MESSAGE =
  'El archivo no es un respaldo válido de BudgetPersonal.';
const IMPORT_FAILED_MESSAGE = 'No se pudo importar el respaldo.';

/** Reads a picked file as text (Blob.text() with a FileReader fallback). */
function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () =>
      reject(reader.error ?? new Error('No se pudo leer el archivo.'));
    reader.readAsText(file);
  });
}

export default function SettingsPage() {
  const settings = useSettings();
  const [draft, setDraft] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{
    kind: 'status' | 'alert';
    text: string;
  } | null>(null);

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

  async function handleExport() {
    try {
      const backup = await collectBackup();
      const json = JSON.stringify(backup, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `budgetpersonal-${todayISO()}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setBackupMessage({
        kind: 'alert',
        text: 'No se pudo exportar el respaldo.',
      });
    }
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    // Empty the input right away so the same file can be picked again.
    input.value = '';
    setBackupMessage(null);
    if (!file) return;

    try {
      const text = await readFileText(file);
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        setBackupMessage({ kind: 'alert', text: INVALID_BACKUP_MESSAGE });
        return;
      }

      const { incomeSources, incomeEntries, wishlistItems } = parsed.backup.data;
      const accepted = confirm(
        `Esto reemplaza todos tus datos actuales por los del respaldo (${incomeSources.length} fuentes, ${incomeEntries.length} depósitos, ${wishlistItems.length} artículos). ¿Continuar?`,
      );
      if (!accepted) return;

      await applyBackup(parsed.backup);
      setBackupMessage({ kind: 'status', text: 'Datos importados.' });
    } catch {
      setBackupMessage({ kind: 'alert', text: IMPORT_FAILED_MESSAGE });
    }
  }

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
      <h3>Datos</h3>
      <p>
        Exportá un respaldo de todos tus datos o importá uno existente.
        Importar reemplaza todos los datos actuales.
      </p>
      <div className="backup-actions">
        <button type="button" onClick={() => void handleExport()}>
          Exportar JSON
        </button>
        <label className="file-label">
          Importar respaldo
          <input
            className="file-input"
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImport(e)}
          />
        </label>
        {backupMessage && (
          <span role={backupMessage.kind}>{backupMessage.text}</span>
        )}
      </div>
    </section>
  );
}