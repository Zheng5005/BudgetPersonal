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

Repo público: [github.com/Zheng5005/BudgetPersonal](https://github.com/Zheng5005/BudgetPersonal) (rama `main`).

Hecho: scaffold PWA + esquema Dexie; dominio (dinero en centavos, quincenas según días de pago, resúmenes de ingresos, gastos y ahorro, alcanzabilidad); UI libro de cuentas en papel; Ajustes (días de pago); Ingresos (fuentes fijas/esporádicas + depósitos); Gastos (plantilla fija con asignación por quincena del mes + sueltos); Ahorro (fondo anual único, aporte manual por quincena sugerido desde el sobrante); Wishlist (artículos manuales con link/imagen, filtros Ahorro/Sobrante/Ambos con "Te alcanza" / "Faltan $X"); Dashboard (esperado vs real, gastos, ahorro, sobrante libre, desgloses, vistas quincenal y mensual). Pendiente: export/import JSON y pulido final (Fase 6).

Especificación y tareas: `odd/tasks/budget-personal-mvp.md`.