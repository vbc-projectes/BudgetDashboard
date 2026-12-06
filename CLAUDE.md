# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Electron desktop app (development)
npm start

# Web/server mode (Express on port 3000)
npm run start:web

# Run all tests
npm test

# Run a single test file
npx jest tests/dashboardService.test.js

# Run tests with coverage (threshold in jest.config.js)
npx jest --coverage

# Lint (CI runs lint + tests on every push)
npm run lint

# Copy Chart.js, its plugins and Font Awesome from node_modules to public/libs
npm run vendor-libs

# Regenerate docs/API.md from the RUTAS table, preload.js and src/routes/soloWeb.js
npm run docs:api

# Build distributables (Windows NSIS, Linux AppImage/deb, macOS DMG)
npm run dist

# Bump version in package.json
node scriptVersion.js
```

Tests use an in-memory SQLite database (`DB_PATH=:memory:` set in `tests/jest.setup.js`). No real DB or network access is needed to run the suite.

## Dual deployment model

The app ships as **two runtimes from one codebase**:

| Mode | Entry | Transport |
|------|-------|-----------|
| Electron desktop | `main.js` | IPC via `preload.js` context bridge |
| Web / Docker | `server.js` | HTTP (Express) |

`public/js/apiConfig.js` is the frontend adapter that makes this transparent: it detects `window.electronAPI` and routes calls through IPC; otherwise it falls through to native `fetch`. Every frontend API call goes through `window.fetch` (overridden by apiConfig) so no frontend code knows which runtime it is on. Do not call `window.electronAPI.*` from frontend modules (a test enforces it; only window controls and `typeof window.electronAPI` runtime checks are allowed).

In Electron, apiConfig maps routes with a single table `RUTAS` of `[method, Express-style path, (api, { body, query, params }) => api.fn(...)]`. **Adding an endpoint means four places:** the service, the Express route, the IPC channel in `src/ipc/canales/` + its `preload.js` function, and a row in `RUTAS`. `tests/apiParidad.test.js` fails if Express and the table disagree, if a row calls a function preload does not expose, or if an Express route is missing from the table without an entry in `src/routes/soloWeb.js`; `tests/ipcCanales.test.js` checks preload ↔ registered channels. Then run `npm run docs:api`: `tests/apiDoc.test.js` fails if `docs/API.md` is out of date.

The same **service layer** (`src/services/`) is called by both `src/ipc/canales/` (Electron) and `src/routes/` (web). Never duplicate logic between them.

## Architecture layers

```
public/                    ← Frontend (vanilla JS, no framework)
  index.html               ← Single HTML page; all tabs loaded lazily
  js/apiConfig.js          ← IPC↔fetch adapter (load order critical); emits dbe:data-changed on writes
  js/datosCompartidos.js   ← Shared frontend caches (CacheJson, DashboardStore, PosicionesStore, PreciosStore)
  js/TransactionManager.js ← CRUD base class for gastos/ingresos/impuestos tabs
  js/ui/componentes.js     ← window.UI: components drawn from JS (data-ancho/data-color hydration)
  styles/00-tokens.css     ← the only place with colours, sizes, shadows and z-index layers
  styles/05-componentes.css← reusable component classes
  libro/                   ← style book: every token and component, rendered live
  movil/                   ← simplified mobile page (month summary, latest movements, add sheet, offline queue)
  js/versionMovil.js       ← first script of index.html: on a phone (web only) jumps to movil/ unless the device chose the full version
  main.js                  ← Tab registry PESTANAS: { tabId: { init: () => init{Tab}() } }
  libs/                    ← Bundled third-party libs (no CDN; npm run vendor-libs)
  tabs/{tab}/              ← Everything of one tab: {tab}.html template, entry script and its modules
  tabs/comun/              ← Helpers shared by several tabs (TabTextUtils, DashboardCoreUtils, TabCategoryService…)

src/
  config/
    database.js            ← SQLite Proxy; switch DB path with db.__setDbPath()
    userManager.js         ← Per-user folder structure under usuarios/
    config.js              ← All env vars with defaults (the only reader of process.env)
    csp.js                 ← Content-Security-Policy, shared by the web header and the <meta> in index.html
  routes/
    index.js               ← Mounts all sub-routers
    routeFactory.js        ← Generates /add/, /update/, /delete/ CRUD routes
    responder.js           ← responder(fn): res.json(await fn(req)), errors to next()
    {domain}.js            ← Hand-crafted routes for complex domains
  services/
    BaseService.js         ← Abstract CRUD (getAll, add, update, delete)
    PuntualService.js      ← Extends Base for one-time transactions (fecha field)
    MensualService.js      ← Extends Base for recurring transactions (desde/hasta)
    dashboardService.js    ← All aggregation queries; cached with ttlCache
    yahooFinanceService.js ← Yahoo Finance + stooq fallback; caches on ttlCache
  utils/
    ttlCache.js            ← crearCache({ ttlMs, max, sigueDatos }); sigueDatos entries are dropped on any DB write (dbHelpers.dbRun)
    validation.js          ← badRequest(msg) → 400 through errorHandler; use it for every input error (a plain Error is a 500)
  migrations/              ← Numbered sequential files; auto-run on startup
  ipc/ipcHandlers.js       ← Registers the Electron IPC channels from ipc/canales/{domain}.js
  database/migrationRunner.js ← Discovers and applies pending migrations
```

## Database

- SQLite per user at `usuarios/{username}/finanzas/finanzas.db`
- The `db` export from `src/config/database.js` is a **Proxy** that forwards to the currently active connection. Switching users calls `db.__setDbPath(newPath)` which closes and reopens the connection.
- `PRAGMA foreign_keys = ON` is set on every connection open.
- Migrations run automatically on startup (and on user switch in Electron). To add a migration, create `src/migrations/{next_number}_{name}.js` exporting `async function up(db, dbRun)`.

## Route conventions

Routes generated by `routeFactory.js` follow this pattern:
- `POST /add/{entity}_puntual` — create one-time record
- `POST /add/{entity}_mensual` — create recurring record
- `POST /update/{entity}_puntual` / `_mensual` — update
- `POST /delete/{entity}_puntual` / `_mensual` — delete
- `GET /dashboard` — all table data for the current user (used by TransactionManager)
- `GET /ahorros-mes?desde&hasta` — monthly totals (`total_ingreso`, `impuesto_renta`, `total_gastos`, `impuesto_otros`, `ahorros`); the single source of the KPIs in Inicio, the dashboard and the widget (cached; invalidated by any write)

Domain-specific routes live in `src/routes/{domain}.js` and are mounted at `/`.

## Key data model conventions

- **Puntual** transactions have a `fecha` (`YYYY-MM-DD`).
- **Mensual** recurring transactions have `desde` and `hasta` (`YYYY-MM`). The string `"9999-12"` means open-ended.
- `ingresos_*` tables have a nullable `bruto` column. When `bruto IS NOT NULL AND bruto != monto`, the difference is treated as income tax withheld.
- `gastos_mensuales` has `ipc_porcentaje` for inflation adjustment. Use `calcularMontoIpc()` from `src/utils/calculations.js` to evaluate the effective monthly amount.
- All monetary amounts are stored as `REAL` in EUR (or the asset's native currency for bolsa).

## Frontend script load order

The order of `<script>` tags in `public/index.html` is load-order–sensitive:
1. Translation files (`idiomas/*.js`) → `idiomas/idiomas.js`
2. Theme system (`Temas/temas.js`)
3. **`js/apiConfig.js`** — must load before any code that calls `fetch`
4. `js/customModal.js`, `js/ui/componentes.js`, `js/TransactionManager.js`
5. Tab scripts (`tabs/comun/`, then `tabs/{tab}/`)
6. Main modules (`js/main/`)
7. `main.js` last

No inline `<script>` blocks and no `on*=""` attributes: the CSP has `script-src 'self'` (`tests/csp.test.js`). Use `addEventListener` or delegation with `data-*` attributes.

## Styles and components

The CSP also has `style-src 'self'`, and `tests/estilos.test.js` enforces the UI rules:
- No `style` attributes (in HTML or in HTML strings built by JS), no `cssText`, no `setAttribute('style')`. Only `js/ui/componentes.js` and `Temas/temas.js` set styles from JS.
- A variant is a class (`.progreso--aviso`). A value known only at render time goes in `data-ancho` / `data-alto` (percent) or `data-color` (any colour or `var(--token)`); a MutationObserver in `componentes.js` applies it as `width` / `height` / `--color`.
- Colours only in `public/styles/00-tokens.css` (themes in `temas.js`). Chart.js draws on canvas and cannot read `var()`: use `UI.token('--x')`, `UI.rgba('--x-rgb', a)`, `UI.conAlfa(color, a)` and `UI.paleta()` (`--serie-1…10`).
- z-index ≥ 10 only through the `--z-*` layers. Show/hide with the `hidden` attribute (`[hidden]` wins over any `display`).
- No `!important`: win with specificity. Only `[hidden]` and `<canvas>` sizes use it (Chart.js writes the canvas size inline).
- One rule per selector list and context: to change how something looks, edit its rule where it lives. Do not add a later rule that overrides it.
- Every `var(--x)` must be declared.

Before writing UI markup, look for the component in `public/styles/05-componentes.css` (layout `.fila` / `.pila` / `.cabecera-seccion` / `.pie-acciones` / `.kpis`, text `.rotulo` / `.nota` / `.subdato`, forms `.campo` / `.fila-alta` / `.w-*`, `.tabla-compacta`, `.grafico`, modal sizes) and in `window.UI` (`pildora`, `insignia`, `progreso`, `listaCategorias`, `leyenda`, `filaVacia`, `marcarSigno`, `abrirPanel`, `abrirModal` / `cerrarModal` with `[data-cerrar-modal]`, `estadoGrafico`). New components go there and get an example in the style book `public/libro/index.html` (`/libro/` in web mode), which loads the same stylesheets as `index.html` (tested).

## Mobile version

`public/movil/` is a separate page for phones, not a tab: header with the month (‹ › to change it), a Previsto/Real summary (`/ahorros-mes` or `/ahorros-mes-real`), two big buttons to add an expense or income, spending by category for the month with budget warnings (`/gastos-categoria-mes(-real)`, `/dashboard/presupuestos`), and the upcoming and latest movements (`GET /movimientos/recientes` returns `proximos` after today and `movimientos` up to today) with swipe-to-delete and undo. The add sheet chooses real (`/add/{tipo}_real`) or planned (`/add/{tipo}_puntual`) per entry; a planned expense can be split into monthly parts with `Importes.repartir` and `Fechas.sumarMeses` (`js/shared/`), the same split as the Gastos tab. Without network, `ColaMovil` (`movil.cola.js`) keeps the POSTs in `UserStorage` and sends them in order when the connection returns. It reuses `apiConfig`, `users-window.js` (`initUserSelection({ alElegir, mostrarAlArrancar })`), `customModal.js` (`showToast(..., { accion })`) and the touch components (`.boton-grande`, `.segmentos`, `.chips`, `.contador`, `.importe-grande`, `.hoja`, `.movimientos`, `UI.deslizable`). `movil.css` holds only its layout. The page loads the same stylesheets, CSP and modal markup as `index.html` (`tests/estilos.test.js`), and `sw.js` precaches every script and stylesheet it loads in `MOVIL_SHELL` (`tests/serviceWorker.test.js`); a new `<script>` there must be added to that list. Texts live in the `movil` namespace of the six language files.

## Multi-user pattern

Each user is completely isolated: separate SQLite file, separate upload folder. In **Electron** the active user is tracked in memory (`src/ipc/usuarioActivo.js`) and persisted to `usuarios/.current_user.json`. In **web** mode each browser has its own session (signed cookie, `src/middleware/session.js`) and every request runs against the database of the session's user; the PIN is verified on the server. Data routes require a session; `/users/*`, `/api/version`, `/api/health` and the widget (own token) are public. Frontend modules that keep per-user state must clear it on the `dbe:user-changed` event.

## Yahoo Finance / external data

`src/services/yahooFinanceService.js` maintains in-memory caches:
- Current prices: 5-minute TTL
- Historical data: 30-minute TTL
- FX rates (EUR conversion): 1-hour TTL

It falls back to stooq when Yahoo Finance is blocked. Non-EUR prices are converted to EUR on every read. The cache is process-scoped — a server restart clears it.

## Testing notes

- All tests set `DB_PATH=:memory:` so they run against a fresh in-memory DB.
- `tests/jest.setup.js` is the only setup file; it sets environment variables before any module loads.
- Service tests import the classes directly. Prefer real fixtures (`runMigrations()` + `dbRun`) over mocking `dbHelpers` call by call.
- HTTP tests start the real app with `createApp().listen(0)` and Node's `fetch` (see `tests/httpIntegracion.test.js`, `tests/webSession.test.js`); they set `USERS_ROOT` to a temp folder before requiring the app.
- Frontend tests use JSDOM with `runScripts: 'outside-only'`. Top-level `const`/`let` of classic scripts are not shared between separate `window.eval` calls: scripts that depend on each other must be concatenated into one eval (e.g. `tests/helpers/codigoInversiones.js`).
- The `yahooFinanceService` tests mock network calls — check existing mocks before adding new ones.
