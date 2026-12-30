import { useState } from 'react';
import AhorroPage from './pages/AhorroPage';
import DashboardPage from './pages/DashboardPage';
import GastosPage from './pages/GastosPage';
import IngresosPage from './pages/IngresosPage';
import Placeholder from './pages/Placeholder';
import SettingsPage from './pages/SettingsPage';
import WishlistPage from './pages/WishlistPage';

const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'ingresos', label: 'Ingresos' },
  { id: 'gastos', label: 'Gastos' },
  { id: 'ahorro', label: 'Ahorro' },
  { id: 'wishlist', label: 'Wishlist' },
  { id: 'ajustes', label: 'Ajustes' },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

export default function App() {
  const [section, setSection] = useState<SectionId>('dashboard');

  return (
    <div className="desk">
      <div className="sheet">
        <header className="book-header">
          <p className="eyebrow">Libro de cuentas · USD</p>
          <h1>BudgetPersonal</h1>
          <nav aria-label="Secciones">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-current={section === s.id ? 'page' : undefined}
                onClick={() => setSection(s.id)}
              >
                {s.label}
              </button>
            ))}
          </nav>
        </header>
        <main>
          {section === 'dashboard' ? (
            <DashboardPage />
          ) : section === 'ingresos' ? (
            <IngresosPage />
          ) : section === 'gastos' ? (
            <GastosPage />
          ) : section === 'ahorro' ? (
            <AhorroPage />
          ) : section === 'wishlist' ? (
            <WishlistPage />
          ) : section === 'ajustes' ? (
            <SettingsPage />
          ) : (
            <Placeholder
              label={SECTIONS.find((s) => s.id === section)!.label}
            />
          )}
        </main>
      </div>
    </div>
  );
}