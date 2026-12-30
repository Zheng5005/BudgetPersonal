# BudgetPersonal

PWA local para llevar tu presupuesto como un libro de cuentas en papel: quincenas según tus días de pago, ahorro anual y wishlist. Sin servidor ni cuentas: los datos viven en tu dispositivo (IndexedDB) y la app funciona offline una vez instalada. Interfaz en español, montos en USD.

Repo: [github.com/Zheng5005/BudgetPersonal](https://github.com/Zheng5005/BudgetPersonal)

## Qué incluye

- **Dashboard**: esperado vs real por quincena o mes, tarjetas de Esperado / Real / Diferencia / Gastos / Ahorro / Sobrante (dinero libre), desglose por fuente de ingreso y desglose de gastos del periodo con total. Navegación entre quincenas y meses.
- **Ingresos**: fuentes fijas (monto esperado por quincena) o espontáneas; depósitos reales con fecha y nota; activar/desactivar, editar y eliminar (eliminar una fuente borra sus depósitos, con confirmación).
- **Gastos**: plantilla de gastos fijos por quincena o mensuales — los mensuales se imputan a la quincena del mes que elijas (primera por defecto) — más gastos sueltos con fecha.
- **Ahorro**: fondo anual único; un aporte manual por quincena con el sobrante del periodo como sugerencia; acumulado del año con navegación por año. Sin porcentajes: vos elegís el monto.
- **Wishlist**: artículos con título, precio y link/imagen/nota opcionales; filtros Ahorro / Sobrante / Ambos para ver qué te alcanza ("Te alcanza" / "Faltan $X").
- **Ajustes**: días de pago configurables (con vista previa de las quincenas del mes) y respaldo: exportar todo a JSON e importar un respaldo (validación completa previa, confirmación y reemplazo todo-o-nada).

## Uso

```bash
npm install
npm run dev      # desarrollo
npm test         # tests (Vitest)
npm run build    # typecheck + build de producción (PWA)
npm run preview  # servir el build
```

Instalable desde el navegador (íconos 192/512). Después de la primera carga funciona sin conexión.

## Tus datos

Todo queda en tu dispositivo. Limpiar los datos del navegador los borra: usá **Ajustes → Exportar JSON** periódicamente. Importar un respaldo **reemplaza todos los datos actuales** (pide confirmación y valida el archivo antes de tocar nada).

## Especificación

Historia de requisitos, decisiones y evidencia por fase: `odd/tasks/budget-personal-mvp.md`.