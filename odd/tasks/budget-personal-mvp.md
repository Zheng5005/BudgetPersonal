# BudgetPersonal MVP

Personal budget PWA: quincenal income planning (expected vs real), recurring + loose expenses, manual annual savings fund, and a wishlist with affordability filters. Local-only, offline, USD, Spanish UI. Phase 1 authorized first: scaffold + domain + settings/navigation shell.

## Specs

- S1 (platform): "Web local (PWA) en el navegador" — installable PWA, no server/accounts, data on device, offline after install; Spanish UI; amounts "USD (dólar)" formatted en-US.
- S2 (paydays): "Según mi fecha de pago" — configurable paydays (default 15 and 30); a payday that does not exist in a month clamps to the last day (day 30 in February → 28/29). Valid range 1–31.
- S3 (periods): each quincena runs from a payday to the day before the next payday; last period of the year extends into the next year. "Prefiero que se haga el presupuesto en base a ingresos quincenales (y mostrarlo tambien con una vista mensual)" — monthly view groups periods by the calendar month of their start.
- S4 (money): amounts stored as integer cents; no percentages anywhere ("no quiero que este basado en porcentajes").
- S5 (settings): settings page edits paydays, persisted locally (Dexie); defaults seeded on first load.
- S6 (navigation): shell with sections Dashboard, Ingresos, Gastos, Ahorro, Wishlist, Ajustes; sections not yet built show a placeholder.
- S7 (storage): Dexie tables: settings, incomeSources, incomeEntries, fixedExpenses, expenses, savingsContributions, wishlistItems (schema per approved plan).
- S8 (product decisions, later phases): "Esperado y real por separado"; "Uno solo que combina fuentes"; "Fijos recurrentes + gastos sueltos"; "Aporte manual cuando sobra"; "Un fondo único sin origen"; "Filtros por fuente de dinero"; wishlist "Manual: link + título + precio".
- S9 (UI, added later): "haz que se vea minima, pero actual, que tenga un poco de vida, como idea, puedes hacer que se vea como una pagina de papel, como si estuviera en un registro." — paper/ledger aesthetic: sheet on desk, red margin rule, ruled lines, serif display + sans body + tabular figures, restrained motion; all existing texts/roles/behavior unchanged.
- S10 (income sources): CRUD de fuentes con tipo "fijo" (monto esperado por quincena) o "espontaneo" (custom L2: "asi seria bueno diferencias cuando es un ingreso espontaneo vs fijo"), activar/desactivar.
- S11 (deposits): registrar depositos reales (fuente, fecha, monto, nota) cuando entra el dinero; listar y eliminar.
- S12 (expected vs real): "Esperado y real por separado" — esperado = suma de montos esperados de fuentes fijas activas por periodo; real = depositos registrados en el periodo; diferencia visible; desglose por fuente; "Uno solo que combina fuentes".
- S13 (views): dashboard con selector de quincena (navegacion anterior/siguiente, periodo actual por defecto) y toggle "Quincena | Mes"; vista mensual suma los periodos del mes (S3) y multiplica el esperado por la cantidad de periodos.
- S14 (fixed expenses): "Fijos recurrentes + gastos sueltos" — plantilla CRUD de gastos fijos (nombre, monto, frecuencia "Cada quincena" | "Mensual", activar/desactivar); regla L6: el gasto mensual se imputa a la primera quincena del mes. AMENDED by L14/S18: monthly fixed expenses can target a specific quincena of the month (1-based periodIndex); default/undefined = 1 (previous behavior preserved); if the month has fewer periods than the target, charge the last period of the month.
- S15 (loose expenses): gastos sueltos con descripcion, fecha y monto; registrar, listar y eliminar; validacion sin guardar datos invalidos.
- S16 (surplus): Dashboard agrega tarjetas "Gastos" (fijos aplicados + sueltos del periodo visto) y "Sobrante" = Real − Gastos; vista mensual: cada-quincena × N periodos + mensuales una vez por mes + sueltos del mes.
- S17 (expense breakdown, L14): "Puedes añadir el desglose de los gastos que se estan haciendo en cada quincena/mes?" — Dashboard section "Gastos del periodo" for the viewed quincena/month: applied fixed expenses (name + frequency badge + applied amount), loose expenses in the periods (date + description + amount), and a Total row; empty state "No hay gastos en este periodo."
- S18 (period assignment, L14): "quisiera poder asignar gastos a un periodo en especifico, por ejemplo, un Pago de una subcripción en la primera quincena, y el pago del Internet en la segunda quincena." — FixedExpense.periodIndex?: number (1-based, monthly only); Gastos form shows select "Quincena del mes" (Primera/Segunda/… up to the number of configured paydays) when frequency is Mensual; list badge shows "Mensual · 2ª" when index > 1.

## Tasks

| ID | Specs | Route | Commit |
|----|-------|-------|--------|
| T1 | S1, S7 | inline | 1e8f65c |
| T2 | S4 | inline, test-first | 1e8f65c |
| T3 | S2, S3 | inline, test-first | 1e8f65c |
| T4 | S5, S6 | inline | 6726141 |
| T5 | all Phase 1 | inline gates (test + build) | 41/41 tests, build+PWA OK |
| T6 | S9 | inline, visual change (no meaningful RED; behavior suite + build as verification) | b77d0ed |
| T7 | S12, S13 | inline, test-first (summary + current/adjacent period) | 4216498 |
| T8 | S10, S11 | inline, test-first (Ingresos CRUD + deposits) | b000a3e |
| T9 | S12, S13 | inline, test-first (Dashboard + App wiring) | c14a4b3 |
| T10 | Phase 2 | inline gates (test + build) | 72/72 tests, build+PWA OK |
| T11 | S14, S16 | inline, test-first (expense summary + first-of-month + surplus) | 9f94c2f |
| T12 | S14, S15 | worker (Gastos page CRUD + loose expenses) | 81fffb0 |
| T13 | S16 | inline, test-first (Dashboard Gastos/Sobrante cards + App wiring) | 03029c4 |
| T14 | Phase 3 | inline gates (test + build) | 106/106 tests, build+PWA OK |
| T15 | S14 amended, S17, S18 | worker (domain + schema + Gastos + Dashboard breakdown) | 5004ec5 |
| T16 | changes review | inline gates (test + build + visual) | 125/125 tests, build+PWA OK, visual proof |

## Log

- L1 (user, verbatim): "Quiero hacer una app para calcular mi Budget cada quincena/mes, quiero hacer un apartado para hacer diferentes Budgets dependiendo de diferentes fuentes de ingresos, un apartado para un ahorro que se acumularia a traves del año (tambien basado en diferentes fuentes de ingresos), no quiero que este basado en porcentajes, digamos que con lo que sobra del los ingresos quincenales/mensuales se pueda elegir una cantidad estable para poder ahorrar, tambien quiero que exista un apartado de "Wishlist" en donde pueda poner articulos (manual o con un link) para ver para que cosas me alcanza con el ahorro y/o con el dinero sobrante de los pagos, para empezar me puedes hacer todas las preguntas que quieras para tener una idea compartida entre los 2."
- L2 (user decisions, round 1): "Web local (PWA) en el navegador"; "Planear y registrar gastos reales"; custom: "Prefiero que se haga el presupuesto en base a ingresos quincenales (y mostrarlo tambien con una vista mensual), aunque no siempre son fijos, asi seria bueno diferencias cuando es un ingreso espontaneo vs fijo."; "USD (dólar)".
- L3 (user decisions, round 2): "Esperado y real por separado"; "Aporte manual cuando sobra"; "Un fondo único sin origen"; Wishlist: "Filtros por fuente de dinero".
- L4 (user decisions, round 3): "Uno solo que combina fuentes"; "Fijos recurrentes + gastos sueltos"; "Según mi fecha de pago"; "Manual: link + título + precio".
- L5 (user): chose "Mostrame primero el plan técnico"; technical plan presented (Vite+React+TS+PWA, Dexie, integer cents, civil dates, 6 phases).
- L6 (user, verbatim): "Empezemos por la fase 1." — Phase 1 authorized. Monthly fixed-expense rule (charged to first period of month) noted in plan, not objected.
- L7 (evidence): Phase 1 complete on feat/budget-personal-mvp. RED observed (4 suites failing on missing domain modules), then GREEN 41/41 (vitest 2.1.9). Gates: npm run build OK (tsc --noEmit + vite build, PWA generateSW, 7 precache entries). Commits: 1e8f65c (T1-T3), 6726141 (T4). Fixes during GREEN: liveQuery querier must stay read-only (seed moved to useEffect); explicit RTL cleanup in setup (Vitest globals off); coverage test aligned to S3 (Jan 1-14 belongs to previous year's last period). Risk: none (all new code, no shared existing behavior).
- L8 (user, verbatim): "Antes de avanzar, puedes mejorar la UI?, haz que se vea minima, pero actual, que tenga un poco de vida, como idea, puedes hacer que se vea como una pagina de papel, como si estuviera en un registro." — UI restyle authorized before Phase 2; added S9/T6.
- L9 (evidence): T6 complete, commit b77d0ed. No meaningful RED for a purely visual change; verification = 41/41 behavior tests + build/PWA + headless-Chrome screenshots at 1280px and 390px (desktop dashboard/settings, mobile dashboard/settings). Fixes during review: mobile nav wrapped so the active tab stays visible; muted text darkened to #6b6455 for WCAG AA; stale SW precache in reused Chrome profile diagnosed (fresh profile for proof). Risk: none (styles/markup only; texts, roles and behavior unchanged).
- L10 (user, verbatim): "Ok, me gusta más, avanzemos con la Fase 2" — Phase 2 authorized (S10-S13, T7-T10).
- L11 (evidence): Phase 2 complete. RED observed per unit (summary module, IngresosPage, DashboardPage), then GREEN 72/72; npm run build OK (PWA precache 7 entries). Commits: 4216498 (T7), b000a3e (T8), c14a4b3 (T9). Visual proof: headless Chrome with seeded IndexedDB data at 1280px/390px (dashboard quincena, ingresos, mobile dashboard); added Esperado/Real column headers and mobile column sizing after critique. Fixes during GREEN: async liveQuery races in tests (await findBy* before sync queries); listitem role needs explicit aria-label; es-ES Intl month label is "enero de 2026"; first-render period list must derive from current period when periodKey is null; stale SW precache again required a fresh Chrome profile. Risk: none (all new code; Settings/Ajustes behavior untouched and still covered).
- L12 (user, verbatim): "Sigue con la Fase 3" — Phase 3 authorized (S14-S16, T11-T14).
- L13 (evidence): Phase 3 complete. T11 inline test-first (RED→GREEN, 14 domain tests). T12 delegated to gentle-ai-worker (background, disjoint surfaces): 16 tests RED→GREEN, deviation reviewed and accepted (sortBy instead of orderBy('name') — name not indexed on fixedExpenses, schema off-limits); parent review fix: distinct labels Monto / Monto del gasto. T13 inline test-first (RED→GREEN, 4 dashboard + 1 nav test), Dashboard unified on worker hooks, Gastos wired. Gates: 106/106 vitest, npm run build OK (PWA precache 7). Visual proof: headless Chrome seeded data, desktop gastos + dashboard (5 cards) and mobile; monthly Renta correctly charged only to first December quincena. Commits: 9f94c2f (T11), 81fffb0 (T12), 03029c4 (T13). Risk: none (new code; shared periods.ts only additive, existing tests green).
- L14 (user, verbatim): "Antes de continuar con la fase 4, quisiera hacer algunos cambios - Puedes añadir el desglose de los gastos que se estan haciendo en cada quincena/mes? - Tambien quisiera poder asignar gastos a un periodo en especifico, por ejemplo, un Pago de una subcripción en la primera quincena, y el pago del Internet en la segunda quincena." — added S17/S18, amended S14; T15/T16. Phase 4 deferred until these land.
- L15 (evidence): T15 worker-delivered (task my9i0uar-2-oa1y), RED 15 focused failures -> GREEN 80/80 focused, full 125/125, tsc clean; worker ran a differential check vs base commit: 24552 legacy input cases identical (0 regressions), isFirstPeriodOfMonth 687 identical, monthly charged exactly once per month in 1728 cases. Parent review: accepted interpretations (id tiebreaker for equal loose dates; select clamped to payday count); fixed orphan Concepto/Monto header in empty breakdown state. Visual proof (fresh Chrome profile, seeded Internet periodIndex 2): second quincena 30 dic–14 ene shows Internet Mensual·2ª $30 + Servicios $50 + Cena $30 = Total $110 matching Gastos card, Renta absent; Gastos list badges correct. Worker scratch /tmp/bp-diff-UjY47U removed by parent. Commit 5004ec5. Risk: none (additive optional field; legacy behavior pinned by tests and differential check).