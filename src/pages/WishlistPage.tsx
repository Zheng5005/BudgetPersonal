import { useState } from 'react';
import { db, type WishlistItem } from '../db/schema';
import { computeSurplus, summarizeExpenses } from '../domain/expenses';
import { formatCents, parseDollarsToCents } from '../domain/money';
import { getCurrentPeriod, getPeriodsForYear, todayISO } from '../domain/periods';
import { computeFreeSurplus, periodContribution, summarizeSavings } from '../domain/savings';
import { summarizeIncome } from '../domain/summary';
import { affordability, availableFor, type MoneySource } from '../domain/wishlist';
import { useIncomeEntries, useIncomeSources } from '../hooks/useIncome';
import { useExpenses, useFixedExpenses } from '../hooks/useExpenses';
import { useSavingsContributions } from '../hooks/useSavings';
import { useSettings } from '../hooks/useSettings';
import { useWishlistItems } from '../hooks/useWishlist';

export default function WishlistPage() {
  const settings = useSettings();
  const sources = useIncomeSources();
  const entries = useIncomeEntries();
  const fixedExpenses = useFixedExpenses();
  const looseExpenses = useExpenses();
  const contributions = useSavingsContributions();
  const items = useWishlistItems();

  const [source, setSource] = useState<MoneySource>('ambos');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [url, setUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (
    !settings ||
    !sources ||
    !entries ||
    !fixedExpenses ||
    !looseExpenses ||
    !contributions ||
    !items
  ) {
    return <p>Cargando…</p>;
  }

  const paydays = settings.paydays;

  /** The annual fund: the contributions of the current year. */
  const yearSavings = summarizeSavings(
    contributions,
    getPeriodsForYear(new Date().getFullYear(), paydays),
  ).totalCents;

  /** Free money of the current quincena: real income minus expenses and savings. */
  const current = getCurrentPeriod(todayISO(), paydays);
  const real = summarizeIncome(sources, entries, [current]).actualCents;
  const expenseSummary = summarizeExpenses(
    fixedExpenses,
    looseExpenses,
    [current],
    paydays,
  );
  const currentSurplus = computeFreeSurplus(
    computeSurplus(real, expenseSummary),
    periodContribution(contributions, current.key),
  );

  const available = availableFor(source, yearSavings, currentSurplus);
  const editing = editingId
    ? items.find((item) => item.id === editingId) ?? null
    : null;

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setPrice('');
    setUrl('');
    setImageUrl('');
    setNote('');
    setError(null);
  }

  function startEdit(item: WishlistItem) {
    setEditingId(item.id);
    setTitle(item.title);
    setPrice(String(item.priceCents / 100));
    setUrl(item.url ?? '');
    setImageUrl(item.imageUrl ?? '');
    setNote(item.note ?? '');
    setError(null);
  }

  async function handleSave() {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('El título del artículo es obligatorio.');
      return;
    }
    const priceCents = parseDollarsToCents(price);
    if (priceCents === null || priceCents <= 0) {
      setError('El precio debe ser un número mayor que cero.');
      return;
    }
    const trimmedUrl = url.trim();
    const trimmedImage = imageUrl.trim();
    const trimmedNote = note.trim();
    await db.wishlistItems.put({
      id: editing?.id ?? crypto.randomUUID(),
      title: trimmedTitle,
      priceCents,
      ...(trimmedUrl ? { url: trimmedUrl } : {}),
      ...(trimmedImage ? { imageUrl: trimmedImage } : {}),
      ...(trimmedNote ? { note: trimmedNote } : {}),
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    });
    resetForm();
  }

  async function handleDelete(item: WishlistItem) {
    await db.wishlistItems.delete(item.id);
    if (editingId === item.id) resetForm();
  }

  return (
    <section aria-labelledby="wishlist-title">
      <h2 id="wishlist-title">Wishlist</h2>

      <div className="view-toggle" role="group" aria-label="Fuente de dinero">
        <button
          type="button"
          aria-pressed={source === 'ahorro'}
          onClick={() => setSource('ahorro')}
        >
          Ahorro
        </button>
        <button
          type="button"
          aria-pressed={source === 'sobrante'}
          onClick={() => setSource('sobrante')}
        >
          Sobrante
        </button>
        <button
          type="button"
          aria-pressed={source === 'ambos'}
          onClick={() => setSource('ambos')}
        >
          Ambos
        </button>
      </div>

      <div className="cards">
        <div className="card" aria-label="Disponible">
          <h3>Disponible</h3>
          <p className="amount">{formatCents(available)}</p>
        </div>
      </div>

      <div className="entry-form">
        <label>
          Título
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Laptop, bicicleta…"
          />
        </label>
        <label>
          Precio
          <input
            type="text"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="300.00"
          />
        </label>
        <label>
          Link (opcional)
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
          />
        </label>
        <label>
          Imagen (opcional)
          <input
            type="text"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://…"
          />
        </label>
        <label>
          Nota (opcional)
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Para el regalo…"
          />
        </label>
        <div className="form-actions">
          <button type="button" className="primary" onClick={handleSave}>
            {editing ? 'Guardar cambios' : 'Agregar artículo'}
          </button>
          {editing && (
            <button type="button" onClick={resetForm}>
              Cancelar
            </button>
          )}
          {error && <span role="alert">{error}</span>}
        </div>
      </div>

      {items.length === 0 ? (
        <p>Todavía no hay artículos en tu wishlist.</p>
      ) : (
        <ul className="ruled rows">
          {items.map((item) => {
            const { affordable, missingCents } = affordability(
              item.priceCents,
              available,
            );
            return (
              <li key={item.id} aria-label={item.title}>
                <span className="row-main">
                  {item.imageUrl && (
                    <img
                      className="thumb"
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                    />
                  )}
                  <strong>{item.title}</strong>
                  {item.url && (
                    <a href={item.url} target="_blank" rel="noopener noreferrer">
                      Ver artículo
                    </a>
                  )}
                  {item.note && <span className="row-note">{item.note}</span>}
                </span>
                <span className="row-amount">{formatCents(item.priceCents)}</span>
                {affordable ? (
                  <span className="badge badge-ok">Te alcanza</span>
                ) : (
                  <span className="badge badge-miss">
                    {`Faltan ${formatCents(missingCents)}`}
                  </span>
                )}
                <span className="row-actions">
                  <button type="button" onClick={() => startEdit(item)}>
                    Editar
                  </button>
                  <button type="button" onClick={() => handleDelete(item)}>
                    Eliminar
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
