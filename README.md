# BudgetPersonal

PWA local para presupuesto quincenal, ahorro anual y wishlist. Sin servidor ni cuentas: los datos viven en tu dispositivo (IndexedDB) y la app funciona offline una vez instalada. Interfaz en español, montos en USD.

## Desarrollo

```bash
npm install
npm run dev      # servidor de desarrollo
npm test         # tests (Vitest)
npm run build    # typecheck + build de producción (PWA)
npm run preview  # servir el build
```

## Estado

Fase 1: scaffold PWA, esquema Dexie, utilidades de dominio (dinero en centavos, quincenas según días de pago) y shell de navegación con Ajustes. Fases siguientes: ingresos y dashboard, gastos, ahorro, wishlist, export/import.

Especificación y tareas: `odd/tasks/budget-personal-mvp.md`.