# AUDIT.md — Auditoría completa de DashboardEconomic

> Fecha: 2026-12-05 · Rama: `develop` (commit `7cf2611` + cambios locales sin commitear) · Alcance: todo el repo salvo `node_modules/`, `dist/`, `build/`, `coverage/`, `usuarios/`, `.git/`.
> Fases 1 y 2 en **solo lectura**: el único archivo creado es este.
>
> **Estado (2026-12-06):** plan ejecutado en la rama `audit/refactor` (pistas A–E, pista B y fase de UI). Registro, pendientes y lo que no se ha tocado, en la sección 6.

---

## 1. Resumen ejecutivo

La base es funcional y tiene una capa de servicios razonable. Tiene 147 tests en verde, pero el mantenimiento tiene tres problemas de fondo:

1. **Doble runtime sin contrato común.** `src/ipc/ipcHandlers.js` (Electron) y `src/routes/*` (web) reimplementan el mismo SQL, y `public/js/apiConfig.js` traduce URLs a canales IPC a mano. Ya hay funciones que se comportan distinto o que solo funcionan en uno de los dos modos.
2. **Frontend sin módulos**, con unos 45 scripts globales, ficheros de 1.400 a 2.000 líneas, 5 escapadores HTML y 8 formateadores de moneda distintos.
3. **Higiene del repositorio.** `tests/` y `Documentacion/` están en `.gitignore`, así que los tests no están versionados y el CI no los ejecuta. En cambio, `coverage/` y logs sí están versionados.

**Los 5 problemas más graves:**

| # | Problema | Dónde |
|---|----------|-------|
| 1 | **Modo web sin autenticación.** El PIN solo se comprueba en la UI. `/users/profile` devuelve el `pinHash`, un SHA-256 sin sal de 4 dígitos que se revierte en milisegundos. `/backup/download` descarga la BD completa. El usuario activo es global al proceso. | `src/routes/users.js`, `src/routes/backup.js`, `src/config/userManager.js:106` |
| 2 | **XSS almacenado en casi todas las tablas.** Se cuela, entre otros, por el texto de los extractos bancarios importados, que escribe un tercero. No hay CSP en Electron y los scripts de CDN se cargan sin versión fija ni SRI. | `importacion.charts.js:112`, `importacion.core.js:284`, `users-window.js:120-126`, y ~40 puntos más |
| 3 | **Corrupción o pérdida de datos en la importación bancaria.** En web nunca importa los movimientos *reales*: todos salen como duplicados. Las fechas se guardan con 1 día de menos (UTC). El borrador de un usuario puede guardarse en la BD de otro. | `src/routes/importacion.js:294`, `importacion.core.js:1783`, `importacion.core.js:122` |
| 4 | **Electron y web divergen.** El guardado de archivos de importación está roto en web. En Electron se pierde la retención de dividendos y faltan los canales de dividendos. Hay ~25 handlers con SQL duplicado. | `importacion.savedFiles.js:212`, `ipcHandlers.js:1075`, `apiConfig.js:177` |
| 5 | **Tests y documentación fuera de git y sin CI de calidad.** No hay linter. La cobertura (46 % de líneas) está por debajo del umbral del propio `jest.config.js` (50 %). Las rutas de importación, backup, widget y push tienen 0 % de cobertura. | `.gitignore:4,6`, `jest.config.js:9`, `.github/workflows/release.yml` |

> ⚠️ **Conflicto con la regla "no cambiar el comportamiento funcional".** Muchos hallazgos son *bugs*, y arreglarlos cambia el comportamiento. Por eso el plan (sección 5) separa:
> - **Fases A–D:** refactor sin cambio funcional.
> - **Pista B (bugs):** cambios que requieren tu aprobación explícita, uno por uno.

---

## 2. Fase 1 — Reconocimiento

### 2.1 Stack

| Aspecto | Valor |
|---|---|
| Lenguaje | JavaScript (CommonJS en backend; scripts clásicos globales en frontend, sin bundler) |
| Runtime | Node 22 (Docker/CI), Electron 40 |
| Backend | Express 4, sqlite3 5.1.6, multer 2, web-push 3, yahoo-finance2 3 |
| Frontend | Vanilla JS + Chart.js (CDN), chartjs-plugin-annotation/datalabels (CDN), Font Awesome (CDN), noUiSlider y SheetJS (vendorizados en `public/libs/`) |
| Gestor deps | npm (`package-lock.json`) |
| Entradas | `main.js` (Electron) · `server.js` (web/Docker) · `preload.js` (bridge IPC) · `public/index.html` + `public/main.js` (SPA) |
| Tests | Jest 29 (`tests/`, 13 suites; jsdom en un test). **No versionados** |
| Lint / tipos | **Ninguno** (sin ESLint, sin TS/JSDoc check) |
| Config | `src/config/config.js` (env vars), `.env.example`, `Documentacion/.env.example` (duplicado, no versionado), `docker-compose.yml`, `Dockerfile` |
| CI | `.github/workflows/release.yml`: solo build y release al hacer push de un tag `v*.*.*`. No hay job de tests ni de lint |
| Build | electron-builder (NSIS / AppImage+deb / DMG) |
| Scripts auxiliares | `scriptVersion.js` (bump, tag, build y Docker interactivo), `scripts/generate_sample_db.js` (no referenciado) |

### 2.2 Línea base (antes de cualquier cambio)

| Herramienta | Resultado |
|---|---|
| `npm test` | ✅ 13/13 suites, **147/147 tests**, ~41 s |
| `npx jest --coverage` | ❌ Sale con error por umbral: líneas **46,08 %** (umbral 50), funciones **42,08 %** (umbral 50) |
| Linter | No existe |
| `npm audit --omit=dev` | 18 vulnerabilidades (2 críticas, 9 altas). Las relevantes en runtime son **multer** (alta, directa), **body-parser/qs/proxy-addr** (vía express), y todas tienen arreglo sin cambio de versión mayor. La cadena de **sqlite3 → node-gyp/tar** (críticas) solo se arregla con sqlite3@6 (versión mayor) |
| `npm outdated` | electron 40.1 → 40.10 (parche), multer 2.1 → 2.5, yahoo-finance2 3.13 → 3.15; versiones mayores disponibles en express 5, jest 30, sqlite3 6 |

Cobertura por zona: `routes/` 21 %; `assets.js`, `backup.js`, `bolsa.js`, `cuentaRemunerada.js`, `importacion.js`, `presupuestos.js`, `push.js`, `settings.js` y `widget.js` **0 %**; `BolsaService` 24 %; `pushNotificationScheduler` 0 %; `vapid.js` 0 %.

### 2.3 Mapa del proyecto actual

```
DashBoardEconomic/
├── main.js                 Electron: crea ventana, registra IPC  ─┐
├── preload.js              ~120 métodos electronAPI → ipcRenderer │ Electron
├── server.js               Express: estáticos + rutas + scheduler ─┐ Web
├── src/
│   ├── config/
│   │   ├── config.js        env vars (PORT, DB_PATH, USERS_ROOT, QUERY_LIMIT, CORS…)
│   │   ├── database.js      Proxy sobre UNA conexión sqlite3 global (__setDbPath)
│   │   ├── userManager.js   carpetas por usuario, perfil, PIN (sha256)
│   │   └── vapid.js         claves Web Push (env o usuarios/.vapid-keys.json)
│   ├── database/migrationRunner.js   migraciones secuenciales en transacción
│   ├── migrations/001…023            esquema
│   ├── middleware/index.js           CORS/CSP manual, timeout, errores
│   ├── routes/              (web) index.js monta: routeFactory(gastos/ingresos/impuestos/reales),
│   │                         categorias, hucha, cuentaRemunerada, assets, dashboard, users,
│   │                         importacion, bolsa, presupuestos, backup, widget, settings, push
│   ├── ipc/ipcHandlers.js   (Electron) 1.174 líneas, ~125 canales — duplica routes/
│   ├── services/            BaseService ← Puntual/MensualService; Hucha, SubHucha, Bolsa,
│   │                         CuentaRemunerada, dashboardService (agregados + 2 cachés),
│   │                         yahooFinanceService (precios/FX/históricos + cachés),
│   │                         pushNotificationScheduler (cron 08:00, solo web)
│   └── utils/               calculations.js, dbHelpers.js, logger.js
├── public/
│   ├── index.html           shell SPA + ~45 <script> en orden crítico
│   ├── main.js              router de pestañas (loadTab → innerHTML + init*)
│   ├── sw.js, manifest.json PWA (solo web)
│   ├── idiomas/             es,en,ca,pt,fr,eu + idiomas.js (gestorIdiomas)
│   ├── Temas/temas.js       27 temas → variables CSS inline
│   ├── styles/01…04 + style.css (@import)
│   ├── libs/                nouislider, xlsx
│   ├── js/
│   │   ├── apiConfig.js     override de fetch → electronAPI (tabla URL→canal a mano)
│   │   ├── TransactionManager.js, customModal.js
│   │   ├── currencyFormatter.js, dataTableManager.js   ← módulos ES muertos
│   │   ├── main/            finance-home, periodos-resumen, table-filters,
│   │   │                     users-window, globalSearch, utilidades-globales
│   │   └── tabModules/      dashboard/*, importacion/*, ingresos/*, gastos/*, hucha/*, utils/*
│   └── Pestañas/{tab}/      fragmentos HTML + JS de entrada (bolsa/ y assets/ no se cargan)
├── tests/                   ⚠ ignorado por git
├── Documentacion/           ⚠ ignorado por git
├── coverage/                ⚠ versionado (45 ficheros generados)
└── scripts/, scriptVersion.js, comandosBuild.txt, *.log, server-*.txt, finanzas.db
```

**Dependencias entre módulos (backend):**

```
routes/*  ──┐                      ┌─► services/* ─► utils/calculations
            ├─► config/database ◄──┤               └─► yahooFinanceService (red)
ipc/*     ──┘   (conexión global)  └─► (routes/ipc también ejecutan SQL directo ✗)
config/userManager ◄── routes/users, routes/importacion, ipc, server.js, scheduler
dashboardService → CuentaRemuneradaService ← BolsaService
```

No hay dependencias circulares en `src/`. En el frontend todo es global y las dependencias son implícitas por orden de carga. Ejemplos: `ingresos.core.js:271` usa la `const tabUiCommonUtils` declarada en `hucha.core.js:6`, y la función global `t` está definida dos veces.

---

## 3. Tabla de hallazgos

Leyenda:
- **Sev:** C = Crítica, A = Alta, M = Media, B = Baja.
- **Esf:** S / M / L.
- **Riesgo:** riesgo del *cambio* propuesto.
- **🐞** = es un bug; arreglarlo cambia el comportamiento (requiere aprobación, ver §5 Pista B).
- **(dudoso)** = no se puede confirmar estáticamente.

### 3.1 Seguridad (SEG)

| ID | Sev | Ubicación | Problema | Propuesta | Esf | Riesgo |
|---|---|---|---|---|---|---|
| SEG-01 🐞 | C | `src/routes/users.js:59-64,92-107`; `src/routes/backup.js:10-21`; `server.js` | El servidor web no tiene ninguna autenticación. `/users/select` cambia de usuario sin PIN, `/users/set-pin` y `/users/remove-pin` no piden el PIN actual, y `/backup/download` sirve la BD entera. Con `CORS_ORIGIN="*"` (`docker-compose.yml:31`) y el puerto 3000 publicado, cualquiera en la red lee o modifica los datos | Sesión por cliente (cookie firmada) y PIN exigido en el servidor para select, set, remove, backup y todas las rutas de datos. Alternativa mínima: token obligatorio para todo, como `WIDGET_TOKEN` | M | Medio |
| SEG-02 🐞 | C | `src/routes/users.js:61-64` → `userManager.js:79-88`; uso en `users-window.js:281` | `/users/profile` (y el canal IPC `get-user-profile`) devuelve el perfil completo con `pinHash`. Un SHA-256 sin sal de 4 dígitos se revierte en menos de 10 000 intentos | Exponer solo `{icon, hasPin}`, hash con `crypto.scrypt` y sal, y limitar intentos en `/users/verify-pin` | S | Medio |
| SEG-03 🐞 | A | `public/js/main/users-window.js:120-126` (se usa en `:234,294,329,386,469,487`); `src/routes/users.js:66-75` | `icon` va a `innerHTML` sin escapar, también dentro de `class=`. `/users/icon` acepta cualquier string. Es un XSS almacenado que se ejecuta en la pantalla de selección de perfil | Lista blanca de iconos en el servidor y construir el avatar con `textContent` y `classList` | S | Bajo |
| SEG-04 🐞 | A | `importacion.charts.js:112`; `importacion.core.js:284-286` | El concepto de un extracto bancario (lo escribe un tercero: Bizum, transferencia) se inserta en `innerHTML`. En `importacion.core.js:1219` ese mismo dato sí se escapa | `escapeHtml` / `textContent` | S | Bajo |
| SEG-05 🐞 | A | `inversiones.js:131-144,524-531,681-682,905-909,959,1058,1081`; `hucha.core.js:54,75,153`; `hucha.subhuchas.js:121,163,206`; `categorias.js:58`; `dashboard.extensions.js:442,491,587`; `finance-home.js:236,735`; `ingresos.core.js:287-334` | Datos del usuario o de CSV importados (ticker, empresa, ISIN, notas, conceptos, nombres de categoría) se insertan en `innerHTML` y en atributos `value="${…}"` / `data-*` sin escapar | Un único `TabTextUtils.escapeHtml` aplicado en todos estos puntos (~40) | M | Bajo |
| SEG-06 | A | `public/index.html:25-29`; `main.js:30-35` | Chart.js y datalabels se cargan del CDN **sin versión** (`/npm/chart.js` siempre resuelve a la última) y ninguno tiene `integrity`. Electron no define CSP, aunque `index.html:6-7` diga lo contrario. Código remoto sin fijar corre con acceso a `electronAPI`. Además, la app de escritorio no funciona sin conexión | Vendorizar en `public/libs/` (como ya se hace con xlsx y noUiSlider) y añadir CSP en Electron (`session.webRequest.onHeadersReceived` o `<meta>`) | S | Bajo |
| SEG-07 | M | `src/middleware/index.js:16` | La CSP web incluye `'unsafe-inline'` en `script-src` y por tanto no frena ningún XSS | Tras mover los `onclick` inline, eliminar `'unsafe-inline'` | M | Medio |
| SEG-08 | M | `src/routes/index.js:53-66` | `/api/health` devuelve sin autenticación la IP del cliente y las cabeceras `x-forwarded-*` | Reducir a `{status:'ok'}` o protegerlo | S | Bajo |
| SEG-09 | M | `src/routes/users.js:51-56`; `ipcHandlers.js:241` | `/users/select` devuelve `paths`: rutas absolutas del servidor | No devolver `paths` (el frontend no lo usa, a confirmar) | S | Bajo |
| SEG-10 | M | `package.json` deps; `npm audit` | multer (alta) y express/body-parser/qs/proxy-addr con CVEs que tienen arreglo sin cambio de versión mayor | `npm update multer express` y volver a pasar los tests | S | Bajo |
| SEG-11 | B | `public/js/customModal.js:49-51` | `showToast` usa `innerHTML` con mensajes que incluyen `err.message` y rutas | `textContent` | S | Bajo |
| SEG-12 | B | `public/js/main/table-filters.js:254-282` | El CSV exportado no neutraliza `= + - @` (inyección de fórmulas en Excel; las descripciones bancarias son externas) y no lleva BOM | Prefijar con `'` y añadir BOM | S | Bajo |
| SEG-13 | M (dudoso) | historial git: `finanzas.db` (commit `c4b3af4`), `usuarios/*/profile.json` | Una BD con 23 filas (categorías y movimientos) y perfiles de usuario quedaron en el historial del repo `github.com/cpacheco-perello/DashBoardEconomic`. Si son datos reales y el repo es público, se están filtrando | Confirmar si son datos reales; si lo son, `git filter-repo` y force-push (decisión tuya) | M | Alto |
| SEG-14 | B | `public/js/main/finance-home.js:46-62` | En cada arranque llama a `api.exchangerate-api.com` desde el cliente aunque la moneda sea EUR (envía la IP a un tercero) y sin comprobar `res.ok` | Pedir FX solo si la moneda no es EUR, y a través del backend | S | Bajo |

### 3.2 Bugs funcionales detectados (BUG), todos 🐞

| ID | Sev | Ubicación | Problema | Propuesta | Esf | Riesgo |
|---|---|---|---|---|---|---|
| BUG-01 | C | `src/routes/importacion.js:294` | `db.prepare(...).get(hash)` en node-sqlite3 es asíncrono y devuelve el `Statement`, que siempre es truthy (verificado). En web, `/import/gasto_real` e `/import/ingreso_real` marcan **todas** las filas como duplicadas y no importan nada, aunque responden `success:true` | `await dbGet(db, …)` y test de ruta | S | Bajo |
| BUG-02 | A | `src/services/BaseService.js:55-103` | `add()` ignora `hash_dedup` (y `notas`), así que el índice único de la migración 019 nunca se llena y la deduplicación no puede funcionar aunque se arregle BUG-01. Electron (`ipcHandlers.js:445-451`) ni siquiera deduplica | Añadir `hash_dedup` en `add` y unificar la importación de los dos runtimes en un `ImportService` | S | Medio |
| BUG-03 | C | `importacion.core.js:1783` (también `:396-397,1428`, `importacion.charts.js:140`) sobre fechas de `importacion.mapping.js:132` | `toISOString()` sobre una fecha local a medianoche: en España cada movimiento importado se guarda **un día antes**, y el día 1 cae en el mes anterior | Formatear la fecha en local (`DashboardCoreUtils.formatearFechaInput`). Los datos ya importados no se corrigen solos | S | Medio |
| BUG-04 | C | `importacion.core.js:122,205`; `users-window.js:635` | `estadoImportacion` se captura una sola vez. Al cambiar de usuario, el borrador del usuario A sigue visible y puede guardarse en la BD de B | Leer siempre `window.estadoImportacion` o `resetEstadoImportacion()` | S | Medio |
| BUG-05 | A | `importacion.savedFiles.js:212-216,245-248` vs `src/routes/importacion.js:164-176` | En web se envía `FormData` a `/api/importacion/guardar`, que espera JSON base64 (no hay parser multipart). Guardar archivos de importación **no funciona en web** | Enviar JSON base64 como en Electron, o usar `/api/importacion/upload` | S | Bajo |
| BUG-06 | A | `src/routes/widget.js:670` | Llama a `yahooFinanceService.getPrice`, que no existe (exports en `yahooFinanceService.js:943`). El `TypeError` se captura y la bolsa del widget siempre se valora a coste | Usar `getAssetPrice(t).currentPrice`; mejor aún, reutilizar `BolsaService` | S | Bajo |
| BUG-07 | A | `ipcHandlers.js:1075-1077`; `apiConfig.js:184`; `preload.js:158` vs `src/routes/bolsa.js:248-253` | En Electron se pierde `retencionDivPct` del saldo diario de la CR: la misma pantalla muestra cifras distintas según el runtime | Pasar el parámetro por las tres capas | S | Bajo |
| BUG-08 | M | `apiConfig.js:177,255-256` | `bolsaAdd/Update/DeleteDividendo` no existen en `preload.js` ni en IPC. En Electron dan `TypeError` (hoy solo los usa `Pestañas/bolsa`, que no se carga) | Añadir los canales o quitar las entradas | S | Bajo |
| BUG-09 | M | `apiConfig.js:188` vs `:222-223` | La entrada EXACT de `/dashboard/anomalias` hace inalcanzable el `case` que lee `?meses` | Eliminar la entrada EXACT | S | Bajo |
| BUG-10 | M | `public/js/main/finance-home.js:881` | `/api/version` no está mapeada en IPC, así que en Electron la versión siempre sale "desconocida" | Canal `get-app-version` | S | Bajo |
| BUG-11 | A | `inversiones.js:11-27,80` | `window._inv` (operaciones, posiciones, precios) no se resetea al cambiar de usuario: el nuevo usuario ve la cartera del anterior durante 60 s | Limpiar en `resetUserScopedState` | S | Bajo |
| BUG-12 | A | `inversiones.js:808` (duplicados en `:800,806`) | El ISIN `US92343V1044` (Verizon) está mapeado a `V` (Visa), y el comentario lo admite. Las operaciones de Verizon importadas se registran como Visa | Eliminar la entrada | S | Bajo |
| BUG-13 | A | `inversiones.js:178-191` | Si un precio no llega, su valor sale del total pero su coste sigue en "invertido", y se muestra una pérdida falsa | Usar el coste como valor de respaldo (como `hucha.core.js:87`) | S | Bajo |
| BUG-14 | A | `gastos.calendar.js:51-68` vs `src/utils/calculations.js:182,215` | El IPC en el calendario cuenta años naturales y el backend aniversarios completos: los importes del calendario no cuadran con el dashboard | Usar el importe calculado en backend | M | Medio |
| BUG-15 | A | `finance-home.js:71-74`; `utilidades-globales.js:7`; `dashboardCoreUtils.js:19` | Con USD seleccionado, los importes en EUR se muestran con "$" **sin convertir** | Convertir por defecto o quitar la opción USD | S | Medio |
| BUG-16 | A | `periodos-resumen.js:89-92` vs `finance-home.js:645-648` | Dos funciones escriben los mismos KPIs con definiciones de periodo distintas (meses móviles frente a naturales); gana la que acaba última y el valor parpadea | Una sola fuente por KPI | M | Medio |
| BUG-17 | M | `customModal.js:198-204` | Enter siempre confirma, aunque el foco esté en "No": puede borrar registros | Ignorar Enter si el foco está en cancelar | S | Bajo |
| BUG-18 | M | `finance-home.js:1081`; `table-filters.js:628-633`; `main.js:168-170` | `WeakMap` no tiene `forEach`/`clear`: `__tableSearchCleanup` siempre lanza error (silenciado) y los `MutationObserver` se acumulan | `Map` y moverlo a `table-filters.js` | S | Bajo |
| BUG-19 | M | `globalSearch.js:139-145` + `public/main.js:70-81` | Alt+1..8 está registrado dos veces y lanza `loadTab` en paralelo (doble fetch y carrera en el DOM). `loadTab` no tiene token de cancelación (`main.js:121-219`) | Quitar el duplicado y añadir `loadSeq` | S | Bajo |
| BUG-20 | M | `ingresos.core.js:368-370` | `#modalCRConfig` se mueve a `<body>` en cada visita y nunca se elimina: aparecen IDs duplicados y se leen inputs del modal viejo | Crear el modal una sola vez o limpiarlo al salir | S | Bajo |
| BUG-21 | M | `src/services/BolsaService.js:575-590` | En la sincronización de dividendos con ticker alias, el `UPDATE` busca `WHERE fecha=? AND source='auto'` **sin filtrar por ticker**: puede sumar el dividendo a otra empresa con la misma fecha | Filtrar por el ticker principal | S | Medio |
| BUG-22 | M | `src/services/dashboardService.js:801-811` | Los agregados de `/resumen-periodos` usan `LIMIT 1000` fijo: con más registros, los totales se truncan sin aviso. `/dashboard` limita a `QUERY_LIMIT=2000` por tabla (`:57-71`) y el frontend agrega sobre datos truncados | Quitar el `LIMIT` en las agregaciones; paginar las tablas | S | Medio |
| BUG-23 | M | 22 usos en `src/` (p. ej. `widget.js:629`, `BolsaService.js:175`, `assets.js:20`) y 18 en `public/` | "Hoy" se calcula con `toISOString().slice(0,10)` (UTC): entre las 00:00 y las 02:00 en España sale el día anterior. Otros módulos ya usan la fecha local (`pushNotificationScheduler.js:26`, `CuentaRemuneradaService._toLocalDateStr`) | `utils/dates.js` con `toLocalYMD()` único | M | Medio |
| BUG-24 | M | `src/routes/routeFactory.js:193` vs `src/routes/importacion.js:395-401` | `/import/gasto_puntual` e `/import/ingreso_puntual` están registradas dos veces; gana la de la factoría, así que las de `importacion.js` son inalcanzables (y con otra semántica) | Borrar las de `importacion.js` (sin cambio funcional) | S | Bajo |
| BUG-25 | M | Transacciones `BEGIN/COMMIT` sobre la conexión global: `routeFactory.js:203`, `importacion.js:288`, `cuentaRemunerada.js:194`, `BolsaService.js:436`, `ipcHandlers.js:117` | node-sqlite3 no serializa por petición. Un `cacheTickerHistory` en segundo plano (`bolsa.js:197`) y una importación simultánea dan "cannot start a transaction within a transaction", o meten sentencias ajenas en la transacción | Helper `withTransaction()` con cola (mutex) o `db.serialize` | M | Medio |
| BUG-26 | M | `BolsaService.js:53-65,92-104`; `assets.js:15-27`; `bolsa.js:171-186` | Escrituras en segundo plano a través del proxy `db`: si el usuario cambia entre medias, se escriben en la BD del **otro** usuario (incluido un `UPDATE … WHERE id=?` con un id ajeno) | Capturar la conexión (`db.__getDb()`) al inicio de la operación | S | Medio |
| BUG-27 | M | `src/config/userManager.js:6-8`, `config.js:7-10`, `main.js` | En Electron, `usuarios/` y `finanzas.db` se resuelven contra `process.cwd()`, no contra `app.getPath('userData')`. En macOS el cwd suele ser `/` (no se puede escribir) y en actualizaciones hay que copiar `usuarios/` a mano (lo admite el README) | `userData` con migración de la carpeta antigua | M | Alto |
| BUG-28 | M | i18n: `uiCommonUtils.js:5-6` vs `idiomas/idiomas.js:133` | `let gestorIdiomas` no es propiedad de `window`, así que `getText` siempre devuelve el texto de respaldo: **la pestaña Hucha entera sale siempre en español** | `window.gestorIdiomas = …` | S | Bajo |
| BUG-29 | M | 35 usos de `obtenerTexto(k) \|\| 'fallback'` (p. ej. `dashboard.core.js:632`); `idiomas.js:84-103` | `obtenerTexto` devuelve la clave cuando falta, así que el respaldo nunca se usa y se ve "dashboard.sinComparativa" en crudo. Además faltan 40-46 claves en pt/fr/eu/ca (cabeceras de Bolsa e Inversiones, títulos de modales) y no hay respaldo a `es` | Respaldo idioma → es → clave en `idiomas.js`, completar claves y un único `tr()` | M | Bajo |
| BUG-30 | B | `temas.js:407` vs `finance-home.js:841` | Tema por defecto `verde` en uno y `azul` en el otro: el selector de Ajustes muestra un tema distinto al aplicado | Usar `gestorTemas.obtenerTemaActual()` | S | Bajo |
| BUG-31 | B | `02-dashboard.css:85-87`; 34 sombras verdes fijas (`01:813,1019,…`, `04:49`) | La cabecera del Dashboard y los focos ignoran el tema (azul o verde fijos) | `var(--primary)` / `rgba(var(--bg-primary-rgb),α)` | M | Bajo |
| BUG-32 | B | `globalSearch.js:15` | `z-index:99999` tapa los modales (10000) y los toasts (10020) | Escala de z-index en `:root` | S | Bajo |
| BUG-33 | B | `finance-home.js:829-834,1016-1057`; `TransactionManager.js:68,105`; `gastos.js:80,113,175,220`; `impuestos.js:53,88`; `ingresos.core.js:84-462`; `dashboard.extensions.js:553-566` | Llamadas `fetch` sin comprobar `res.ok`: limpian el formulario y muestran "guardado" aunque el servidor falle | Helper `postJson()` que lance error si `!ok` | M | Bajo |

### 3.3 Arquitectura y estructura (ARQ)

| ID | Sev | Ubicación | Problema | Propuesta | Esf | Riesgo |
|---|---|---|---|---|---|---|
| ARQ-01 | A | `src/ipc/ipcHandlers.js` (1.174 l.) vs `src/routes/*` | Contradice la regla de `CLAUDE.md` ("never duplicate logic"). El SQL y la validación de categorías (`:284-335` vs `categorias.js`), CR (`:548-700` vs `cuentaRemunerada.js`, 200 líneas casi idénticas), assets (`:702-830` vs `assets.js`), presupuestos (`:1112-1132`), settings (`:1156-1169`), import (`:85-156` vs `routeFactory.js:82-101` y `importacion.js:279-316`) y la gestión de usuario activo (`:64-74` vs `users.js:24-27`) están duplicados. Ya hay divergencias (BUG-02, BUG-07, la validación de ticker solo en web en `bolsa.js:262`, y `presupuestos` que valida en web pero no en IPC) | Crear `CategoriaService`, `CuentaRemuneradaService` (CRUD), `AssetService`, `PresupuestoService`, `SettingsService`, `ImportService` y `UserSessionService`, y dejar routes e IPC como adaptadores finos | L | Medio |
| ARQ-02 | A | `apiConfig.js:87-301` + `preload.js` + `ipcHandlers.js` + `routes/` | Cuatro listas paralelas mantenidas a mano (URL ↔ método ↔ canal ↔ ruta). Ningún test verifica que coincidan | Un único contrato `src/shared/apiContract.js` (método, ruta, canal, parámetros) del que derivan preload, IPC y el mapa de apiConfig, más un test de paridad | L | Medio |
| ARQ-03 | M | `users-window.js:5-82`; `dashboard.dateRangeController.js:56`; `importacion.savedFiles.js:8-240`; `globalSearch.js:156` | Cuatro módulos se saltan apiConfig y llaman directamente a `window.electronAPI` (por eso se produce BUG-05). `CLAUDE.md` afirma lo contrario. Hay entradas de apiConfig muertas (`:166-172,242-246`) | Que todo pase por `fetch` | M | Medio |
| ARQ-04 | M | `src/routes/assets.js:41-114`, `cuentaRemunerada.js` completo, `presupuestos.js`, `settings.js`, `widget.js:649-679` | Lógica de negocio y SQL en la capa de rutas (venta de asset no transaccional `:99-111`, categoría "Assets" autocreada, valoración de bolsa reimplementada en el widget) | Moverla a servicios (va con ARQ-01) | M | Medio |
| ARQ-05 | M | `src/config/database.js`; `routes/users.js:24-27`; `ipcHandlers.js:64-74` | Estado global de proceso: una conexión y un usuario activo. En web, dos navegadores con usuarios distintos se pisan, y una petición en curso puede leer la BD del usuario cambiado | Decisión de arquitectura: conexión por usuario (pool `Map<user,db>`) resuelta por sesión. Va con SEG-01 | L | Alto |
| ARQ-06 | M | `widget.js:595-600` y `periodos-resumen.js` / `hucha.core.js:40-86` | El "total hucha" se calcula en tres sitios (dos en frontend y uno en el widget); el comentario del widget admite que "replica exactamente" el frontend | Endpoint o servicio `getTotalHucha()` | M | Medio |
| ARQ-07 | M | `gastos.calendar.js:51-68`; `dashboard.core.js:787-809`; `hucha.subhuchas.js:23-48` | Cálculos de negocio (IPC, interés de la CR, saldo de sub-huchas) duplicados en la UI con fórmulas distintas a las del backend (origen de BUG-14) | Que el backend devuelva los importes ya calculados | M | Medio |
| ARQ-08 | M | `dashboard.core.js` (1.767 l., una closure; `actualizarDashboard` `:688-1495` ≈ 800 l.) | Fetch, KPIs, CR, selects, datasets, opciones de Chart.js y 6 gráficos en una sola función | Dividir en `dashboard.data.js` (puro, testeable), `.kpis.js`, `.charts.js` y el orquestador | L | Medio |
| ARQ-09 | M | `importacion.core.js` (2.054 l., ~100 funciones globales) | Nombres globales genéricos (`parseDate`, `mostrarSeccion`, `t`); `const showAlert` (`:18`) hace sombra a `window.showAlert` con otra firma | IIFE `window.ImportacionBancaria`, más `wizard`, `categorias` y `persistencia` | L | Medio |
| ARQ-10 | M | `inversiones.js` (1.393 l.) | Cálculo de P&L histórico mezclado con Chart.js (`_renderEvolutionChart :290-509`), importación CSV (`:777-1010`) y gráfico de la CR | `inversiones.calc.js` (puro), `.import.js`, `.cr.js`, `.charts.js` | L | Bajo |
| ARQ-11 | M | `finance-home.js` (1.083 l.) | Siete responsabilidades: caché de precios, moneda/FX, Inicio, Ajustes, versión/SW, push y el estado de los filtros de tabla | `currency.js`, `inicio.js`, `ajustes.js`, `pwa-ui.js` | M | Bajo |
| ARQ-12 | B | `public/main.js:121-219` | `loadTab` es una cadena de `if` por pestaña | Registro `{tabId: initFn}` | S | Bajo |
| ARQ-13 | B | `public/Pestañas/` vs `public/js/tabModules/` | El código de una pestaña está repartido en dos árboles; 4 ficheros son stubs de 5 líneas (`Pestañas/{dashboard,hucha,ingresos,importacionBancaria}/*.js`); la carpeta tiene "ñ" en la ruta | Unificar en `public/tabs/{tab}/` (ver §4) | M | Medio |
| ARQ-14 | B | `src/services/dashboardService.js:27-29,1143-1161`; `CuentaRemuneradaService.js:22-35`; `yahooFinanceService.js:16-29` | Cuatro mecanismos de caché distintos, sin invalidar al escribir (salvo la CR) | Una utilidad `ttlCache` común con invalidación por evento de escritura | M | Medio |

### 3.4 Duplicación (DUP)

| ID | Sev | Ubicación | Problema | Propuesta | Esf | Riesgo |
|---|---|---|---|---|---|---|
| DUP-01 | M | `routeFactory.js:82-101` ≡ `ipcHandlers.js:85-106` | `validateImportItem` copiado (el comentario lo reconoce) | `src/utils/validation.js` | S | Bajo |
| DUP-02 | M | `routeFactory.js:193-225`, `importacion.js:279-316`, `ipcHandlers.js:108-156` | Tres implementaciones de la importación por lotes | `ImportService.importBatch()` | S | Bajo |
| DUP-03 | M | `assets.js:16-27` ≡ `bolsa.js:171-186` ≡ `ipcHandlers.js:1018-1028`; `bolsa.js:257-280` ≡ `ipcHandlers.js:1058-1073` | Refresco del histórico de un ticker (y el endpoint de histórico) copiados tres y dos veces | `BolsaService.refreshTickerHistory(ticker, {wait})` | S | Bajo |
| DUP-04 | M | `assets.js:41-48` ≡ `ipcHandlers.js:718-722,738-742` | `getOrCreateAssetCategory` copiado tres veces | `AssetService` | S | Bajo |
| DUP-05 | M | `dashboardService.js:745-770,1006,1065,1085` vs `calculations.js:215 esMensualActivo` | Iteración mes a mes con frecuencia e IPC reimplementada en línea cuatro veces | Usar `esMensualActivo` y `calcularMontoIpc` | M | Medio |
| DUP-06 | M | 5 escapadores: `TransactionManager.js:23-32`, `finance-home.js:514,581`, `textUtils.js:12-17` (convierte `0` en `''`), `gastos.calendar.js:300` (no escapa `'`) | Implementaciones divergentes | Una sola función `TabTextUtils.escapeHtml` con `??` | S | Bajo |
| DUP-07 | M | 8 o más formateadores de moneda con `es-ES`/EUR fijos: `utilidades-globales.js:6`, `dashboardCoreUtils.js:17`, `periodos-resumen.js:347`, `TransactionManager.js:34`, `uiCommonUtils.js:12`, `inversiones.js:30`, `gastos.calendar.js:70`, `dashboard.extensions.js:5`, `hucha.core.js:14`, `hucha.subhuchas.js:15`, `ingresos.core.js:270` | Cada uno con un respaldo distinto (`€0,00` frente a `€0.00`) | `window.formatCurrency` como única fuente | S | Medio (ver BUG-15) |
| DUP-08 | M | `gastos.js:62-252`, `ingresos.core.js:71-171`, `impuestos.js:41-105` | Formularios de alta copiados (leer, validar, POST, limpiar, recargar, notificar); el regex `YYYY-MM` aparece cuatro veces | `TransactionManager.bindAddForm(cfg)` | M | Medio |
| DUP-09 | M | "Mostrar antiguos": `gastos.js:254-316`, `ingresos.core.js:489-555`, `impuestos.js:107-135`. Sub-pestañas: seis copias (`gastos.js:319`, `ingresos.core.js:558`, `hucha.core.js:259`, `categorias.js:288`, `impuestos.js:138`, `inversiones.js:97`) | Bloques idénticos | `TabUiCommonUtils.initSubtabs()` / `initOldToggle()` | S | Bajo |
| DUP-10 | M | `categorias.js:170-272` | Tres handlers de alta idénticos que solo cambian `tipo` | Una función | S | Bajo |
| DUP-11 | M | `dashboard.core.js:812-977` ≈ `:1525-1767` | Datasets de gastos por mes y categoría duplicados; `:1538` además ignora `endpoints.gastosMes` | `construirDatasetsGastosMes()` | M | Bajo |
| DUP-12 | B | `finance-home.js:203-208,424-437,634-638` (cuatro veces la fórmula de resumen; `sumField` tres veces); `:467-546` ≈ `:551-600` | Resumen y renderers de "próximos gastos" casi idénticos | `resumirMeses(rows)` y un renderer parametrizado | S | Bajo |
| DUP-13 | B | Seis envoltorios de i18n: `_t`, `_tFH`, `t` (dos veces), `TransactionManager.t`, `obtenerTextoInterfaz`, `getPeriodLabel`; 50 repeticiones de `typeof gestorIdiomas !== 'undefined' ? …` en `dashboard.core.js` | Solo dos funcionan bien (ver BUG-29) | Un único `tr(key, fallback)` | S | Bajo |
| DUP-14 | B | `inversiones.js:815-844` y `importacion.core.js:907-992` (parsers CSV); `uiCommonUtils.parseLocaleAmount` y `importacionCoreUtils.parseImporte` | Dos parsers de CSV y dos de importe, ninguno soporta saltos de línea entre comillas | Usar SheetJS (ya cargado) y un único parser de importe | S | Medio |
| DUP-15 | B | Precio: `inversiones.js:61 _getPrice` vs `finance-home.js:5 getAssetPrice`; FX en `finance-home.js:46` vs `yahooFinanceService.js:532` | Cachés de precio y FX paralelas | Un único servicio de precios | S | Bajo |
| DUP-16 | B | `src/routes/push.js:527-542` ≈ `pushNotificationScheduler.js:113-128` | Envío de push con borrado ante 404/410 duplicado | `pushService.sendToSubscriptions()` | S | Bajo |
| DUP-17 | B | `scripts/generate_sample_db.js:7+` | Redefine el esquema a mano en lugar de usar las migraciones (deriva de esquema asegurada) | Generar sobre `runMigrations()` | S | Bajo |
| DUP-18 | B | CSS: `01:564`≡`04:1466`, `01:1506`≡`04:1589`, `03:1049`≡`04:549`, `03:1080`≡`04:1238`, `04:395-405`≡`04:1324-1334`, `@keyframes spin` en `01:509` y `02:33` | Bloques idénticos | Borrar las copias | S | Bajo |
| DUP-19 | B | `.env.example` vs `Documentacion/.env.example` | Dos ficheros de ejemplo de configuración | Mantener solo el de la raíz | S | Bajo |

### 3.5 Código muerto (MUE)

| ID | Sev | Ubicación | Problema | Propuesta | Esf | Riesgo |
|---|---|---|---|---|---|---|
| MUE-01 | M | `public/js/currencyFormatter.js` (115 l.), `public/js/dataTableManager.js` (221 l.) | Módulos ES (`export`) que nadie carga ni importa | Eliminar | S | Bajo |
| MUE-02 | M | `public/Pestañas/bolsa/*` (767 l.), `public/Pestañas/assets/*` (195 l.) | No se cargan desde `index.html` ni desde `TAB_TEMPLATE_PATHS` (`main.js:8-18`). `inversiones.js` es su reescritura | Eliminar | S | Bajo |
| MUE-03 | M (dudoso) | `public/js/tabModules/ingresos/ingresos.assets.js` (460 l.) + test `tabModulesFeatureModules.test.js:13` | Solo lo consume el `assets.js` muerto; `#tablaAssets` solo existe en `assets.html` | Eliminar junto con su test si la vista de assets no vuelve. **Confirmar** | S | Bajo |
| MUE-04 | B (dudoso) | Backend solo usado por las vistas muertas: `/bolsa/desglose-sector`, `/bolsa/estadisticas-fiscales`, `/asset-metadata`, mutaciones de `/bolsa/dividendos`, rutas `/assets` + `/sell/asset` y la tabla `assets` (migrada a `operaciones_bolsa` en la 010) | Superficie de API sin consumidor | Decidir si se mantiene como API (el widget y terceros podrían usarla) | M | Medio |
| MUE-05 | B | `ipcHandlers.js:175-183` | "Limpiar caché de dashboardService": asigna propiedades del módulo, pero la caché es un `let` interno (`dashboardService.js:27-29`), así que no hace nada | Eliminar | S | Bajo |
| MUE-06 | B | `BaseService.getByCategory` (`:203`), `MensualService.getActiveDuring` (`:58`); `getByPeriod` y `getTotalByPeriod` solo se usan en tests | Métodos sin uso en producción | Eliminar los dos primeros; revisar los otros | S | Bajo |
| MUE-07 | B | `src/config/config.js:17-19` (`CACHE_DURATION`, `EXCHANGE_RATE_CACHE`) | Claves de configuración sin uso; los servicios redefinen sus TTL en local (`dashboardService.js:729`, `yahooFinanceService.js:16`) | Usar la configuración o borrar las claves | S | Bajo |
| MUE-08 | B | `periodos-resumen.js:7-50`; `utilidades-globales.js:28-87`; `finance-home.js:84`; `dashboard.core.js:653-660`; `dashboard.extensions.js:10-13`; `hucha.core.js:298-303`; `users-window.js:232,235,665`; `periodos-resumen.js:329` (`mostrarNotificacion` inexistente); `importacion.core.js:57,65` (`obtenerTraduccion`, `t` sobrescrita); `utils/importacionCoreUtils.js:4-20` (lee globales que no existen); `temas.js:408` (`CSS_PROPERTIES`, `obtenerTemas`, `existeTema`) | Funciones o ramas sin referencias | Eliminar | S | Bajo |
| MUE-09 | B | `dashboard.core.js:59-117`; `importacion.core.js:77-89,248-258` | Respaldos que reimplementan utilidades "por si no se cargaron" (siempre se cargan antes); el de `:91` usa UTC | Usar `window.DashboardCoreUtils` directamente | S | Bajo |
| MUE-10 | B | `public/js/customModal.js:207-217` | Bloque comentado | Eliminar | S | Bajo |
| MUE-11 | B | i18n: 146 de 676 claves de `es.js` sin uso (secciones enteras `botones`, `tabs`, `confirmaciones`, `dashboardReal`); duplicados en `pt.js:283-286/326-329` y `fr.js:337-338`; namespaces `taxes.*` e `impuestos.*` | Coste de traducción multiplicado por 6 | Eliminar y unificar | M | Bajo |
| MUE-12 | B | CSS: ~48 selectores sin uso (`.header-container`, `.navbar`, `.card-stat`, `.form-group`, `.nf-av-*`, `.sidebar-logo` definido tres veces…). `toast-*`/`badge-*` son dudosos (dinámicos). `04-layout-refinements.css:1243-1255` tiene variables `:root` que los estilos en línea de `temas.js` siempre pisan | Código CSS inerte | Eliminar | M | Bajo |
| MUE-13 | B | `package.json`: `cors`, `electron-rebuild` | Dependencias sin uso (CORS implementado a mano en `middleware/index.js:7`; `postinstall` usa `electron-builder install-app-deps`) | Desinstalar | S | Bajo |
| MUE-14 | B | `Dockerfile:24` (`COPY preload.js`) | El modo web no usa `preload.js` | Quitar | S | Bajo |

### 3.6 Calidad, errores y configuración (CAL)

| ID | Sev | Ubicación | Problema | Propuesta | Esf | Riesgo |
|---|---|---|---|---|---|---|
| CAL-01 | M | Backend: 27 `catch` vacíos o `.catch(() => {})` (p. ej. `widget.js:640,657,682`, `assets.js:25-26`, `bolsa.js:275`, `ipcHandlers.js:1069`, `BolsaService.js:62-64`, `yahooFinanceService.js:872,895`). Frontend: `main.js:163,169`, `finance-home.js:786,883,1008`, `inversiones.js:74,93,318`, `gastos.calendar.js:19`, `users-window.js:366-369` | Los fallos (red, BD) desaparecen y las pantallas salen vacías como si no hubiera datos | Como mínimo `logger.warn` / `notifyError` | S | Bajo |
| CAL-02 | M | `routeFactory.js:145,185,263` | `update` devuelve 500 ante errores de validación mientras `add`/`delete` devuelven 400; el resto de rutas usan `next(err)` y por tanto 500 | Errores tipados (`ValidationError` → 400) en `errorHandler` | S | Bajo |
| CAL-03 | B | `BaseService.js:184` | `update()` sin campos genera `UPDATE t SET  WHERE id=?` (error de sintaxis SQL) | Validar `updates.length` | S | Bajo |
| CAL-04 | B | `BolsaService.js:70-74` | `updateOperacion` no valida `tipo` ni importes (`add` sí) y `ticker.trim()` falla con `TypeError` si falta | Reutilizar la validación de `add` | S | Bajo |
| CAL-05 | B | `yahooFinanceService.js:513-551` | `obtenerTasaCambio` usa `arguments[0]` en lugar de parámetros; el `fetch` no tiene timeout (el resto sí, `:248,271`); solo cachea USD→EUR; tasa de respaldo fija `0.92` (`:14`) | Parámetros con nombre, `AbortSignal.timeout`, caché por par | S | Bajo |
| CAL-06 | B | Migraciones `001-020` usan `console.log` (24 llamadas) en lugar de `logger` | Ruido en los tests (ver la salida de jest) y sin niveles | `logger.info` (sin tocar el SQL de las migraciones) | S | Bajo |
| CAL-07 | B | Frontend: `console.log` de depuración (`importacion.core.js` ×30, `dashboard.core.js` ×9, `inversiones.js:1126` "Debug", `main.js:175,180`, `apiConfig.js:14,307`, `utilidades-globales.js:89` dice "main.js cargado") | Ruido | Logger con flag `DEBUG` | S | Bajo |
| CAL-08 | B | Números mágicos: `main.js:142` (220 ms), `TransactionManager.js:64` (30000), `periodos-resumen.js:59,360` (10000/5000, reintento cada 5 s **sin límite** `:323-363`), `dashboard.core.js:425-428` (reintento cada 100 ms sin límite), `finance-home.js:491,564` (`MAX_ITEMS` duplicado) | Bucles de reintento infinitos y constantes sin nombre | Constantes con nombre, backoff y número máximo de intentos | S | Bajo |
| CAL-09 | B | `inversiones.js:606-936` | `alert`/`confirm` nativos en lugar de `showAlert`/`showConfirm` | Unificar | S | Bajo |
| CAL-10 | B | Nombres: entradas de pestaña con cuatro convenciones (`inicializarTaxes`, `cargarGastosForm`, `initInversiones`, `cargarHucha`); IDs del DOM en kebab y camelCase; assets en inglés (`company`, `shares`) frente a bolsa en español (`empresa`, `cantidad`); `importacionBancaria/` frente a `importacion/` | Inconsistencia de idioma y estilo | Convención documentada: código en español, `init{Tab}()`, IDs en kebab | M | Medio |
| CAL-11 | B | `localStorage` sin prefijo de usuario: `hucha.subhuchas.js:51`, `importacion.core.js:124-125` | Preferencias que se mezclan entre usuarios (los ids coinciden entre BDs) | Prefijar con el usuario | S | Bajo |
| CAL-12 | B | `package.json:35` `appId: com.tuempresa…`; `build.win.icon: assets/icon.ico` y `main.js:17-21`: **la carpeta `assets/` no existe** | Valor de plantilla e iconos que no se encuentran (el build usa el icono por defecto) | Crear `assets/` con iconos o quitar las referencias | S | Bajo |
| CAL-13 | B | `config.js` vs `vapid.js:15-17` vs `userManager.js:6-8` | `USERS_ROOT` se resuelve dos veces con el mismo código; `WIDGET_TOKEN`, `LOG_LEVEL` y `VAPID_*` se leen de `process.env` fuera de `config.js` | Centralizar todo en `config.js` | S | Bajo |

### 3.7 Rendimiento (REN)

| ID | Sev | Ubicación | Problema | Propuesta | Esf | Riesgo |
|---|---|---|---|---|---|---|
| REN-01 | A | `finance-home.js:765-768` + `periodos-resumen.js:319-320` | Cada visita a Inicio carga dos veces `/ahorros-mes` ×2, `/categorias-periodo` y `/dashboard` (el volcado completo de la BD) | Una sola función que orqueste la carga | S | Bajo |
| REN-02 | A | `TransactionManager.js:105` ×2 + `gastos.calendar.js:13`; `dashboard.core.js:727`; `importacion.core.js:1503`; `TransactionManager.js:425` | `/dashboard` (todas las tablas) se pide tres veces en Gastos, otra vez después de cada edición, y para leer solo `cuenta_remunerada` | `DashboardDataStore` compartido con invalidación, o endpoints específicos | M | Medio |
| REN-03 | M | `periodos-resumen.js:110-156,221-242`; `hucha.core.js:83-93`; `inversiones.js:123,178` | `/bolsa/posiciones` se pide dos veces; los precios en bucle secuencial o sin límite de concurrencia; N+1 en sub-huchas (`hucha.subhuchas.js:66-81` incluye una petición que se descarta) | `Promise.all` con límite y un endpoint agregado | M | Bajo |
| REN-04 | M | `src/routes/widget.js:668-679` | Precio por posición en serie (N peticiones de red) | `Promise.all` o `BolsaService` | S | Bajo |
| REN-05 | M | `public/index.html:256` | `xlsx.full.min.js` (880 KB) se carga de forma síncrona en cada arranque y solo lo usa Importación | Carga diferida | S | Bajo |
| REN-06 | M | Listeners de `idiomaActualizado` que se suman en cada visita: `gastos.js:368`, `ingresos.core.js:583`, `impuestos.js:162` | Fuga de memoria (retienen managers y DOM desmontados) | Registrar una sola vez o limpiar con `__tabCleanup` | S | Bajo |
| REN-07 | B | `inversiones.js:343-350,404-409` | `getPriceFill` ordena las claves en cada iteración del bucle fechas × tickers | Ordenar una vez | S | Bajo |
| REN-08 | B | `dashboard.core.js:255-269,841-856` | Cada cambio de fecha vuelve a pedir `/categorias` y reconstruye el select dos veces | Cachear | S | Bajo |
| REN-09 | B | `apiConfig.js:94-194` | El objeto EXACT (~90 closures) se reconstruye en cada llamada | Constante de módulo | S | Bajo |
| REN-10 | B | `public/style.css` (`@import` ×4) y `sw.js:15` | Los `@import` en cadena se descargan en serie; el SW solo precachea `style.css` y no los 4 módulos | Cuatro `<link>` y añadirlos a `APP_SHELL` | S | Bajo |
| REN-11 | M | `sw.js:9,67-94` | `CACHE_VERSION` se sube a mano; JS en stale-while-revalidate frente a fragmentos HTML siempre frescos (versiones mezcladas tras desplegar); se cachea la navegación aunque no sea `ok`; `notificationclick` no navega a `data.url` | Versión inyectada desde `package.json`, network-first para el JS propio, `if (response.ok)` | M | Medio |

### 3.8 Tests, documentación y repositorio (TST / DOC / REP)

| ID | Sev | Ubicación | Problema | Propuesta | Esf | Riesgo |
|---|---|---|---|---|---|---|
| REP-01 | **C** | `.gitignore:6` (`tests/`), quitado del índice en `493e4b2` | **Los 13 ficheros de tests no están versionados**: se pierden si se pierde el disco y el CI no puede ejecutarlos | Quitar `tests/` de `.gitignore` y commitear | S | Bajo |
| REP-02 | A | `.gitignore:4` (`documentacion/`) | `Documentacion/` (4 guías, ~1.300 líneas) no está versionada | Versionarla (o fusionarla en `docs/`) | S | Bajo |
| REP-03 | M | `coverage/` (45 ficheros), `server-out.txt`, `server-err.txt` versionados; `scriptVersion.js` y `CLAUDE.md` en `.gitignore` pero versionados (la regla no tiene efecto) | Artefactos en git y un `.gitignore` incoherente | `git rm --cached coverage server-*.txt`; ignorar `coverage/`; quitar del ignore lo que sí se quiere versionar | S | Bajo |
| REP-04 | B | Raíz: `build.log`, `start-full.log`, `yahooFinanceService.test.log`, `comandosBuild.txt`, `finanzas.db`, `build/` vacío | Ruido local (ignorado, pero desordena la raíz); `finanzas.db` es la BD por defecto cuando no hay usuario | Borrar en local; `comandosBuild.txt` → sección del README | S | Bajo |
| TST-01 | A | `.github/workflows/release.yml` | El único workflow construye releases sin ejecutar tests; no hay CI en push ni en PR | Workflow `ci.yml`: `npm ci && npm run lint && npm test` en push y PR a `develop`/`main`; release con `needs: test` | S | Bajo |
| TST-02 | A | — | No hay linter | ESLint (flat config, `eslint:recommended`, globals de browser y node por carpeta) y `npm run lint`. Corregir solo errores reales (`no-undef`, `no-unused-vars`) | M | Bajo |
| TST-03 | A | Cobertura 0 %: `routes/importacion.js`, `widget.js`, `backup.js`, `push.js`, `cuentaRemunerada.js`, `bolsa.js`; `pushNotificationScheduler.js` | Justo donde están BUG-01, BUG-05 y BUG-06 | Tests de ruta con `supertest` sobre `server.js` y BD `:memory:` | M | Bajo |
| TST-04 | M | `jest.config.js:9-11` | El umbral 50/50 no se cumple: `jest --coverage` falla siempre, así que el umbral no sirve para nada | Subir la cobertura o fijar el umbral en la línea base actual (46/42) y subirlo poco a poco | S | Bajo |
| TST-05 | M | `tests/routes.test.js:23-33` | Las rutas se prueban con un router simulado que captura handlers: no se valida el orden de montaje ni las colisiones (no habría detectado BUG-24) | Al menos un test de integración HTTP | M | Bajo |
| TST-06 | M | — | No hay test de paridad entre `preload.js`, `ipcHandlers` y `apiConfig` (habría detectado BUG-07, BUG-08 y BUG-10) | Test que cargue los tres y compare canales | S | Bajo |
| TST-07 | B | `tests/cuentaRemuneradaService.test.js` (memoria: "mocks en el orden exacto de `dbAll`") | Tests acoplados al orden interno de las consultas: frágiles ante cualquier refactor | Migrar a BD `:memory:` real con datos de ejemplo | M | Bajo |
| DOC-01 | M | `README.md:48` | Marcador de conflicto `=======` olvidado. Faltan: modo web/Docker, instalación (`npm install`, `npm start`, `npm run start:web`), tests, variables de entorno, estructura y migraciones | Reescribir el README | S | Bajo |
| DOC-02 | B | `CLAUDE.md` ("Every frontend API call goes through window.fetch") | Falso: hay cuatro módulos que llaman a `electronAPI` directamente (ARQ-03) | Actualizarlo tras ARQ-03 | S | Bajo |
| DOC-03 | B | `src/services/*`, `src/routes/*` | JSDoc presente en `BaseService` pero ausente en `BolsaService`, `dashboardService` (funciones públicas de agregación) y en la API REST | JSDoc en las funciones públicas de servicio y un `docs/API.md` generado desde el contrato (ARQ-02) | M | Bajo |

### 3.9 CSS / Temas (CSS)

| ID | Sev | Ubicación | Problema | Propuesta | Esf | Riesgo |
|---|---|---|---|---|---|---|
| CSS-01 | M | `04-layout-refinements.css` (2.082 l.) | 78 conflictos dentro del propio fichero. Por ejemplo, el bloque `.sidebar` de `:136-224` lo pisa entero `:1268-1294`. Cientos de líneas muertas | Fusionar cada selector en un solo bloque | M | Medio |
| CSS-02 | M | 52 conflictos entre ficheros (01→04: 38; 02→04: 10): tablas `01:1257-1565` frente a `04:1486-1532`, `.switch`, `main`, `body`, KPIs | Las capas se anulan: los valores de 01 y 02 están muertos | Llevar el valor final al fichero del componente y borrar el override | L | Medio |
| CSS-03 | B | 69 `!important` (04: 28; 02: 20), 535 colores fijos fuera de variables | Imposible tematizar o sobrescribir | Usar variables y subir la especificidad | M | Medio |
| CSS-04 | B | `temas.js:309` (`neon.light` oscuro); `temas.js:499-503` (gradientes con verde y rojo fijos); `temas.js:464` y `04:1261` (dos dueños del fondo de `body`); `temas.js:538,552-565` (notificación sin i18n con estilo en línea duplicado) | Incoherencias del sistema de temas | Ver propuesta en el informe de i18n/CSS | S | Bajo |

---

## 4. Estructura propuesta

Objetivo: **una sola fuente por concepto** (contrato de API, servicios, utilidades de frontend), con adaptadores finos por runtime. Los puntos de entrada se quedan en la raíz porque electron-builder y el Dockerfile dependen de ellos.

```
DashBoardEconomic/
├── main.js, preload.js, server.js        (entradas; preload generado/derivado del contrato)
├── assets/                                NUEVO: iconos de build (icon.ico/.icns/.png)
├── docs/                                  ← Documentacion/* + API.md + este AUDIT.md (versionado)
├── scripts/                               ← scriptVersion.js, generate_sample_db.js (sobre migraciones)
├── src/
│   ├── shared/
│   │   └── apiContract.js                 NUEVO: [{method, path, channel, params}] — fuente única
│   ├── config/                            config.js (TODAS las env vars: +WIDGET_TOKEN, VAPID_*, LOG_LEVEL,
│   │                                      paths resueltos una vez), database.js, userManager.js, vapid.js
│   ├── database/                          migrationRunner.js, transaction.js (NUEVO: withTransaction + mutex)
│   ├── migrations/                        (sin cambios: nunca editar migraciones aplicadas)
│   ├── services/
│   │   ├── BaseService.js, PuntualService.js, MensualService.js
│   │   ├── CategoriaService.js            NUEVO ← SQL de routes/categorias + ipc
│   │   ├── CuentaRemuneradaService.js     + CRUD/aportaciones/ajustes/tipos ← routes + ipc
│   │   ├── AssetService.js                NUEVO ← routes/assets + ipc (si se mantiene, ver MUE-04)
│   │   ├── PresupuestoService.js          NUEVO
│   │   ├── SettingsService.js             NUEVO
│   │   ├── ImportService.js               NUEVO ← importBatch ×3 + validateImportItem ×2 + dedup
│   │   ├── UserSessionService.js          NUEVO ← usuario activo + switch BD (routes/users + ipc)
│   │   ├── BolsaService.js                + refreshTickerHistory (← assets/bolsa/ipc)
│   │   ├── HuchaService.js, SubHuchaService.js (+ getTotalHucha ← widget/frontend)
│   │   ├── dashboard/                     dashboardService.js dividido: data.js, resumen.js, extensiones.js
│   │   ├── market/yahooFinanceService.js
│   │   └── push/pushService.js + pushNotificationScheduler.js
│   ├── routes/                            adaptadores HTTP finos (≤ 1 línea por handler)
│   ├── ipc/
│   │   ├── index.js                       registra a partir de apiContract
│   │   └── window.js, backup.js           solo lo específico de Electron
│   ├── middleware/
│   └── utils/                             calculations.js, dates.js (NUEVO: toLocalYMD), validation.js,
│                                          ttlCache.js (NUEVO), dbHelpers.js, logger.js
├── public/
│   ├── index.html, main.js (router con registro {tab: init}), sw.js, manifest.json
│   ├── libs/                              + chart.js, plugins, font-awesome (vendorizados, versión fija)
│   ├── idiomas/, Temas/
│   ├── styles/                            01-base, 02-components, 03-tabs (04 fusionado y eliminado)
│   ├── js/core/                           NUEVO: apiConfig.js (mapa desde contrato), http.js (postJson),
│   │                                      i18n.js (tr), format.js (escapeHtml, formatCurrency, fechas),
│   │                                      dataStore.js (caché /dashboard), customModal.js, TransactionManager.js
│   ├── js/shell/                          ← js/main/* dividido: inicio.js, ajustes.js, currency.js,
│   │                                      pwa-ui.js, periodos-resumen.js, table-filters.js,
│   │                                      users-window.js, globalSearch.js
│   └── tabs/{dashboard,gastos,ingresos,impuestos,hucha,categorias,importacion,inversiones,ajustes,inicio}/
│        {tab}.html + {tab}.*.js           ← fusiona Pestañas/{tab}/ + js/tabModules/{tab}/
└── tests/                                 VERSIONADO; + integration/ (supertest), contract.test.js
```

**Qué se mueve a dónde (resumen):**

| Origen | Destino |
|---|---|
| SQL de `routes/{categorias,cuentaRemunerada,assets,presupuestos,settings}.js` y de `ipcHandlers.js` | `services/*Service.js` |
| `importBatch` (`routeFactory`, `importacion.js`, `ipcHandlers`) + `validateImportItem` ×2 | `services/ImportService.js`, `utils/validation.js` |
| `fetchAndCacheHistory` ×3 | `BolsaService.refreshTickerHistory` |
| Tabla EXACT de `apiConfig.js` + `preload.js` + nombres de canales de `ipcHandlers.js` | `src/shared/apiContract.js` (expuesto a `public/js/core/` como JSON generado o servido) |
| `toISOString().slice(0,10)` ×40, `_toLocalDateStr`, `toYMD` | `src/utils/dates.js` / `public/js/core/format.js` |
| 5 `escapeHtml` + 8 `formatCurrency` + 6 wrappers de i18n | `public/js/core/format.js`, `public/js/core/i18n.js` |
| `public/Pestañas/{tab}/` + `public/js/tabModules/{tab}/` | `public/tabs/{tab}/` |
| `Documentacion/`, `comandosBuild.txt` | `docs/`, README |
| `currencyFormatter.js`, `dataTableManager.js`, `Pestañas/{bolsa,assets}`, stubs de 5 líneas | eliminados |

> El renombrado de `public/Pestañas/` → `public/tabs/` toca las rutas de `main.js:8-18`, `index.html` y `sw.js`. Es opcional y va en la última fase de reestructuración.

---

## 5. Plan de ejecución

Reglas comunes a todas las fases:
- Un commit por cambio lógico.
- Tras cada fase: `npm run lint` (desde A1) y `npm test`. Los tests deben dar **≥ 147 en verde** y la cobertura no puede bajar de la línea base (46,08 % de líneas).
- Lo nuevo que aparezca se anota aquí, en §6.

### Pista principal: refactor sin cambio funcional

**Fase A — Higiene y herramientas** *(riesgo mínimo; no toca runtime)*
- A1. Versionar `tests/` y `Documentacion/` (→ `docs/`). Quitar `coverage/` y `server-*.txt` del índice. Coherencia del `.gitignore` (REP-01..03).
- A2. Añadir ESLint con `npm run lint` (TST-02). Primera pasada solo con reglas que detectan errores reales. No se reformatea código masivamente.
- A3. Workflow `ci.yml` (lint + test en push/PR) y `needs: test` en release (TST-01).
- A4. Umbral de cobertura igual a la línea base (TST-04).
- A5. README: quitar `=======` y añadir instalación, modos, tests, env y Docker (DOC-01).

**Fase B — Código muerto** *(riesgo bajo)*
- B1. Eliminar `currencyFormatter.js`, `dataTableManager.js`, `Pestañas/bolsa`, `Pestañas/assets` y los stubs de 5 líneas con sus `<script>` (MUE-01, MUE-02, ARQ-13 parcial).
- B2. Funciones muertas del frontend (MUE-08, MUE-09, MUE-10) y backend (MUE-05, MUE-06, MUE-07).
- B3. Rutas `/import/*_puntual` inalcanzables de `importacion.js` (BUG-24: ya son inalcanzables, así que no hay cambio funcional).
- B4. Dependencias `cors` y `electron-rebuild`; `COPY preload.js` en el Dockerfile (MUE-13, MUE-14).
- B5. Claves i18n muertas y duplicadas; selectores CSS sin uso y bloques duplicados (MUE-11, MUE-12, DUP-18).
- ⏸ Requiere confirmación: `ingresos.assets.js` + test (MUE-03) y la API de assets/sector/fiscal (MUE-04).

**Fase C — Duplicación** *(riesgo bajo-medio; refactor puro con tests)*
- C1. Backend: `utils/validation.js`, `ImportService.importBatch` (conservando las dos semánticas actuales por runtime hasta la Pista B), `BolsaService.refreshTickerHistory`, `getOrCreateAssetCategory`, `pushService` (DUP-01..04, DUP-16).
- C2. `dashboardService`: usar `esMensualActivo` y `calcularMontoIpc` en lugar de los bucles en línea, con tests de equivalencia antes y después (DUP-05).
- C3. Frontend core: `escapeHtml` y `tr()` únicos, *preservando la salida actual* (DUP-06, DUP-13). `formatCurrency` único solo donde el resultado es idéntico (DUP-07 parcial).
- C4. Helpers de UI: `initSubtabs`, `initOldToggle`, `bindAddForm`, categorías, `resumirMeses`, renderer de "próximos" y datasets de gastos (DUP-08..12).
- C5. `scripts/generate_sample_db.js` sobre migraciones (DUP-17); un solo `.env.example` (DUP-19).

**Fase D — Reestructuración** *(riesgo medio)*
- D1. Extraer los servicios nuevos y adelgazar `routes/` e `ipcHandlers.js` (ARQ-01, ARQ-04). Se hace dominio a dominio, un commit cada uno, con tests de servicio previos.
- D2. Dividir `ipcHandlers.js` por dominio; centralizar la configuración (CAL-13); `ttlCache` común (ARQ-14).
- D3. Dividir `finance-home.js`, `dashboard.core.js`, `importacion.core.js` e `inversiones.js` (ARQ-08..11); router por registro (ARQ-12).
- D4. Fusionar `04-layout-refinements.css` en sus ficheros base (CSS-01, CSS-02).
- D5. (Opcional) `Pestañas/` + `tabModules/` → `public/tabs/` (ARQ-13).

**Fase E — Arquitectura** *(riesgo más alto)*
- E1. `apiContract.js` como fuente única y test de paridad (ARQ-02, TST-06). Todo el frontend pasa por `fetch` (ARQ-03).
- E2. Tests de integración HTTP (TST-03, TST-05) y migrar los tests de CR a BD real (TST-07).
- E3. Vendorizar CDN y CSP en Electron (SEG-06). Mover los `onclick` inline y quitar `'unsafe-inline'` (SEG-07).

### Pista B: bugs y cambios de comportamiento *(requiere tu aprobación, ID a ID)*

Estos cambios **sí alteran el comportamiento** (corrigen errores). Se proponen como commits independientes con un test que reproduzca el bug antes de arreglarlo.

| Prioridad | IDs | Motivo |
|---|---|---|
| **P0: seguridad** | SEG-01, SEG-02, SEG-03, SEG-04, SEG-05, SEG-10 | Exposición de datos y XSS |
| **P0: integridad de datos** | BUG-01, BUG-02, BUG-03, BUG-04, BUG-25, BUG-26 | Importación rota o corrupta y escrituras en la BD equivocada |
| **P1: divergencias Electron/web** | BUG-05, BUG-07, BUG-08, BUG-09, BUG-10 | Funciones rotas en un runtime |
| **P1: cifras incorrectas** | BUG-06, BUG-11, BUG-12, BUG-13, BUG-14, BUG-15, BUG-16, BUG-21, BUG-22, BUG-23 | La UI muestra importes erróneos |
| **P2: UX y robustez** | BUG-17, BUG-18, BUG-19, BUG-20, BUG-28, BUG-29, BUG-33, CAL-01..05 | Errores visibles o silenciados |
| **P3: cosmético** | BUG-30, BUG-31, BUG-32, CSS-03, CSS-04, REN-* | Tema, z-index, rendimiento |
| **Decisión de producto** | BUG-27 (`userData`), ARQ-05 (usuario por sesión), SEG-13 (reescribir historial git), MUE-04 (API sin consumidor) | Tienen impacto en despliegues existentes o en el historial |

---

## 6. Registro de ejecución

### Decisiones aprobadas (2026-12-05)

- Pista principal: fases A–E completas.
- Pista B: **todos** los bugs (P0–P3).
- Decisiones de producto autorizadas:
  - eliminar la vista y la API de assets (MUE-03, MUE-04);
  - datos de Electron en `userData` (BUG-27);
  - sesión por navegador en web (ARQ-05);
  - autenticación web con PIN verificado en el servidor y sesión con cookie firmada (SEG-01).
- **No** autorizado: reescribir el historial de git (SEG-13).
- Trabajo en la rama `audit/refactor`. El trabajo en curso previo se commiteó en `develop` (`56c16ff`). Se avanza fase a fase.

### Fase A — Higiene y herramientas ✅

| Commit | Cambio |
|---|---|
| `84f4008` | `coverage/` y `server-*.txt` fuera del índice; `.gitignore` coherente (REP-03) |
| `9958e88` | `tests/` versionado; `Documentacion/` → `docs/`; se descarta el `.env.example` duplicado (REP-01, REP-02, DUP-19) |
| `4cac44a` | ESLint 9 + `npm run lint` (TST-02) |
| `b215cbc` | Correcciones de lint sin cambio funcional: claves duplicadas con valor idéntico, escapes de regex, imports sin uso |
| `9ce3656` | `ci.yml` (lint + test con cobertura); la release exige `test` (TST-01) |
| `4d573d4` | Umbral de cobertura igual a la línea base (TST-04) |
| `3d4948e` | README reescrito (DOC-01) |

**Resultado al cerrar la fase:**
- Tests: 147/147 ✅.
- Cobertura: líneas 46,03 % (base 46,08 %). La bajada se debe solo a que se quitaron líneas de import ya cubiertas; supera el umbral de 46.
- Lint: 26 errores, todos de código muerto (variables o funciones sin uso y 2 módulos ES sin cargar). Se resuelven en la Fase B. Hasta entonces el CI fallará en el paso de lint, así que no conviene hacer push de la rama hasta terminar B.

**Hallazgos nuevos durante la Fase A:**

| ID | Sev | Ubicación | Problema | Propuesta | Esf | Riesgo |
|---|---|---|---|---|---|---|
| BUG-34 🐞 | A | `public/Pestañas/inversiones/inversiones.js` (mapa ISIN, `'US0605051046': 'BA'`) | `US0605051046` es el ISIN de **Bank of America** (BAC), no de Boeing (BA, `US0970231058`): las operaciones importadas de BAC se registran como Boeing | Corregir el mapa (`US0605051046` → `BAC`; añadir `US0970231058` → `BA`) | S | Bajo |
| REP-05 | B | `scriptVersion.js:227-252,363` + `.github/workflows/release.yml:183-190` | La release de GitHub se crea dos veces: `scriptVersion` llama a `gh release create` y, al hacer push del tag, el workflow publica otra con `softprops/action-gh-release`. Además `scriptVersion` compila en local (`npm run dist`) lo mismo que compila el CI | Elegir un único responsable: el CI compila y publica, y el script solo sube la versión, crea el tag, hace push y publica Docker | S | Bajo |

### Fase B — Código muerto ✅

| Commit | Cambio |
|---|---|
| `695238f` | Ficheros frontend sin cargar o sin consumidor: `currencyFormatter.js`, `dataTableManager.js`, `Pestañas/bolsa`, `Pestañas/assets`, stubs de `Pestañas/*`, `ingresos.assets.js` (MUE-01, MUE-02, MUE-03) |
| `6031700` | API de assets (CRUD, `/sell/asset`), `desglose-sector`, `estadisticas-fiscales` y `asset-metadata` en rutas, IPC, `preload.js` y `apiConfig.js`. Se conservan `/asset-price` y `/asset-history` (los usa la vista de inversiones) y la tabla `assets` de la BD (MUE-04) |
| `197f14b` | Funciones, variables y ramas muertas del frontend y de dos servicios; el fetch de `/sub_huchas/total` cuyo resultado se descartaba (MUE-08, MUE-10) |
| `2310a96` | Backend: limpieza de caché inoperante en `ipcHandlers`, `getByCategory`, `getActiveDuring`, claves de `config` sin uso, `/import/gasto_puntual` e `/import/ingreso_puntual` inalcanzables (MUE-06, MUE-07, BUG-24) |
| `78386ed` | Respaldos de `DashboardCoreUtils`, `TabTextUtils` e `ImportacionCoreUtils` que nunca se ejecutaban (MUE-09) |
| `6955cbe` | Dependencias `cors` y `electron-rebuild`; `preload.js` fuera de la imagen Docker (MUE-13, MUE-14) |
| `fd14c86` | i18n: 204 claves de `es` sin uso y sus equivalentes en los otros 5 idiomas; `es` pasa de 676 a 472 claves (MUE-11) |
| `76c2a76` | CSS: 139 reglas con selectores que no casan con nada, 7 bloques idénticos (se borra la copia anterior, la que perdía en la cascada) y el `@keyframes spin` sobrescrito. −758 líneas (MUE-12, DUP-18) |

**Resultado al cerrar la fase:**
- Tests: 145/145 ✅. Los 2 que faltan respecto a la base probaban `IngresosAssetsModule` y el IPC de assets, que se han eliminado.
- Cobertura: líneas 47,54 %, funciones 43,96 % (base 46,08 % y 42,08 %).
- Lint: 0 problemas. A partir de aquí el CI debería pasar.

**Criterio usado para i18n y CSS:**
- Una clave i18n cuenta como usada si ella o un ancestro aparece como literal entre comillas en `public/**/*.{js,html}`. No se encontraron claves construidas dinámicamente.
- Una clase o id CSS cuenta como usada si su nombre aparece como subcadena en cualquier `.js` o `.html` de `public/` (librerías incluidas), o si un prefijo suyo terminado en `-` aparece concatenado. Se excluye `noUi-*`. Dentro de `:is()` solo se quita la alternativa muerta.

**No tocado en esta fase (y por qué):**
- Variables `:root` de `04-layout-refinements.css` que `temas.js` sobrescribe en línea (MUE-12). Se usan durante el primer pintado, antes de que cargue el tema; quitarlas provocaría un parpadeo. Se revisa en D4.
- Huecos de traducción ya existentes: `ca` no tiene 33 claves de `es`, y `pt`, `fr` y `eu` no tienen 39. Antes eran 40 y 46. Caen al texto por defecto; no es código muerto.
- Duplicados de namespace `taxes.*` / `impuestos.*` (MUE-11). Unificarlos cambia claves en uso; va en C.

### Fase C — Duplicación ✅ (con los bugs de pista B que tocaban el mismo código)

Los bugs de la pista B que vivían en el código que se iba a deduplicar se corrigieron en el mismo tramo. Cada uno tiene su commit y un test que lo reproduce.

| Commit | Cambio |
|---|---|
| `54bb53d` | `src/services/ImportService.js` (`importBatch`) y `src/utils/validation.js` (`validateImportItem`): una sola importación para rutas web e IPC (DUP-01, DUP-02) |
| `f909394` | 🐞 BUG-01: la deduplicación por `hash_dedup` esperaba un `Statement` en lugar de la fila; ahora usa `dbGet` |
| `9c3a700` | 🐞 BUG-02: `BaseService.add` guarda `notas` y `hash_dedup`; el IPC de reales deduplica y la web valida |
| `f405576` | 🐞 BUG-25 y BUG-26: `withTransaction` serializa las transacciones sobre la conexión global y las escrituras en segundo plano quedan ligadas a la conexión con la que empezaron. Van en un solo commit porque comparten la misma pieza (`src/utils/transaction.js`) |
| `0eec2b3` | `BolsaService.refreshTickerHistory` / `getTickerHistory` (DUP-03) |
| `c7ecd99` | `src/services/pushService.js` (DUP-16) |
| `ede597e` | `calculations.esMesDePago` y `ym` en lugar de 4 bucles en `dashboardService` (DUP-05) |
| `b5dbf5f` | `TabTextUtils.escapeHtml` como único escapador (DUP-06) |
| `92dbbb5` | 🐞 BUG-28: `gestorIdiomas` declarado con `var` para que sea global de verdad |
| `cef2808` | 🐞 BUG-29: `traducir(clave, respaldo)` cae a `es` y después al respaldo, nunca a la clave en crudo |
| `5508c73` | Todos los envoltorios i18n (`_t`, `_tFH`, `t`, `tt`, `getText`, `obtenerTextoInterfaz`…) y unos 60 ternarios con `typeof gestorIdiomas` pasan a `traducir()` (DUP-13). Incluye 🐞 BUG-35 (ver abajo) |
| `c98a3b7` | Los envoltorios de moneda delegan en `window.formatCurrency` (DUP-07, parcial: ver «No tocado») |
| `76f71eb` | `TabUiCommonUtils.initSubtabs` e `initOldToggle` (DUP-09) |
| `87d565e` | Categorías: un único manejador de alta (DUP-10) |
| `b899d07` | Inicio: `resumirMeses` y un renderer común de la lista de gastos (DUP-12) |
| `7e02be1` | `TabUiCommonUtils.guardarAlta` y `esMesYYYYMM` para los 8 formularios de alta (DUP-08) |
| `73f62d4` | 🐞 BUG-33: si el servidor rechaza un alta, no se limpia el formulario ni se muestra «guardado» |
| `672aefb` | 🐞 BUG-36 (nuevo, ver abajo): el rango del dashboard ignora el centinela `9999-12` |
| `08edd38` | Dashboard: `construirDatasetsGastosMes` y `crearGraficoGastosMes` en lugar de dos copias (DUP-11) |
| `e4b0651` | `scripts/generate_sample_db.js` aplica las migraciones en lugar de copiar el esquema (DUP-17) |

**Resultado al cerrar la fase:**
- Tests: 177/177 ✅ (19 suites; 32 más que al cerrar B).
- Cobertura: sentencias 48,62 %, líneas 50,73 %, funciones 46,83 %, ramas 38,93 %.
- Lint: 0 problemas.
- Smoke en navegador real (Chrome headless contra `server.js` con datos temporales): recorre todas las pestañas, cambia la categoría del gráfico del dashboard y da altas desde 3 formularios. 0 errores JS. El error «can't acquire context» que aparecía al cambiar de pestaña durante la carga del dashboard ya no se reproduce, porque venía de lo lenta que era esa carga (BUG-36). BUG-19 sigue abierto: `loadTab` no cancela la carga anterior.

**Hallazgos nuevos durante la Fase C:**

| ID | Sev | Ubicación | Problema | Estado |
|---|---|---|---|---|
| BUG-35 🐞 | M | `importacionCoreUtils.obtenerTraduccion` | Leía `window.traducciones`, que no existe, así que la pestaña de Importación nunca se traducía | Corregido en `5508c73` |
| BUG-36 🐞 | **A** | `dashboardService.getDashboardRangoFechas` | `MAX(hasta)` incluía el centinela `9999-12`. Basta un registro mensual abierto (el caso normal) para que el dashboard, sin rango guardado, pida y pinte unos 95.000 meses: el servidor calcula todos esos meses y la pestaña se cuelga en Chart.js | Corregido en `672aefb` |
| BUG-37 🐞 | B | `dashboard.core.js` `actualizarGraficoGastosMes` | El refresco al cambiar de categoría usaba la URL fija `/gastos-categoria-mes` (ignorando `dashboardConfig.endpoints`), colores fijos que no seguían el tema y un gráfico sin `updateChartStats` (la media no se recalculaba al ocultar series) | Corregido en `08edd38` |
| BUG-38 🐞 | B | `scripts/generate_sample_db.js` | Escribía las fechas como `DD/MM/YYYY` (la app espera `YYYY-MM-DD`) y sobrescribía `finanzas.db` en la raíz | Corregido en `e4b0651` |
| CAL-06 | M | `eslint.config.*` | `no-undef` está desactivado para `public/`, así que el lint no detecta variables sin declarar en el frontend. En DUP-11 un `chartTextColor` fuera de ámbito pasó el lint y solo lo detectó el smoke | Activar `no-undef` con los globales del frontend declarados (Fase E) |
| — | — | `TabUiCommonUtils.initOldToggle` | Cada visita a una pestaña añadía otro listener de `idiomaActualizado` (fuga) | Corregido en `76f71eb` |
| — | — | Importación | El frontend lanza las importaciones de gastos e ingresos en paralelo; ese es el disparador real de BUG-25 | Cubierto por `withTransaction` |

**Cambios de comportamiento menores, todos intencionados:**
- `/import/{entity}_puntual` devuelve 400 con el detalle del elemento que falla, en vez de 200 con `success:false`.
- La importación web de movimientos reales ahora valida cada fila, igual que la de Electron.
- BUG-26: una escritura de metadatos en segundo plano que empezó antes de cambiar de usuario ya no escribe en la BD del otro usuario; se descarta. Se pierden esos metadatos, que se vuelven a pedir en la siguiente consulta.

**Dudoso, pendiente de decidir:**
- La deduplicación de importaciones trata como duplicados dos movimientos idénticos (misma fecha, importe y descripción) del mismo extracto, por ejemplo dos cafés iguales el mismo día. Es el diseño original y no lo he cambiado.

**No tocado en esta fase (y por qué):**
- DUP-04: ya no aplica, porque la API de assets se eliminó en B.
- DUP-07 (parcial): los formateadores que no delegan (`gastos.calendar`, `dashboard.extensions`, `inversiones`, `periodos-resumen:297`, `finance-home:694`) dan formatos distintos a propósito: compacto, sin decimales o en otra divisa. Unificarlos cambia lo que ve el usuario; va con BUG-15.
- DUP-14 (parsers CSV y de importe): el parser único tiene que admitir saltos de línea entre comillas, y eso cambia qué filas se importan. Es un cambio de comportamiento; se aborda junto a BUG-03 (fechas en la importación).
- DUP-15 (cachés de precio y FX en el frontend): pasa a D2/D3, junto con `ttlCache`.
- Unificación de los namespaces `taxes.*` / `impuestos.*`: cambia claves en uso en 6 idiomas; pasa a D3.

### Pista B — Bugs, seguridad y calidad ✅

Cada bug tiene su commit y un test que lo reproduce (falla sin el arreglo).

| Commit | Cambio |
|---|---|
| `9aacd88` | multer 2.5, express 4.22.3 y transitivas, sin cambiar de versión mayor (SEG-10) |
| `6b89367` | El icono de perfil solo admite emoji o `fa-*` y se pinta escapado (SEG-03) |
| `2b0c903` | Conceptos de extractos bancarios escapados en Importación (SEG-04) |
| `8991c99` | Datos de usuario y de CSV escapados en `innerHTML` y atributos (SEG-05) |
| `faa0c54` | La app Express se construye en `src/app.js` (`createApp`), para poder probarla |
| `783a066` | Sesión por navegador con cookie firmada y PIN comprobado en el servidor con scrypt y sal; intentos limitados; `/users/select` ya no devuelve rutas del servidor (SEG-01, SEG-02, SEG-09, ARQ-05) |
| `2b441d6` | 🐞 BUG-03: las fechas del extracto se guardan en su día, no en el anterior |
| `a41572f` | 🐞 BUG-04: al cambiar de usuario se vacía el borrador de importación del anterior |
| `76c70c3` | Archivos de importación en la carpeta del usuario de la sesión, sin salir de ella (SEG-15, SEG-16, nuevos) |
| `ca1ef63` | 🐞 BUG-05: guardar el extracto funciona en web |
| `f1634c0` | 🐞 BUG-06: el widget valora la bolsa a precio de mercado |
| `6ebb786` | 🐞 BUG-07: en Electron, el saldo diario de la CR respeta la retención de dividendos |
| `2444382` | 🐞 BUG-09: en Electron, el informe de anomalías respeta `?meses` |
| `8856873` | 🐞 BUG-10: en Electron, Ajustes muestra la versión |
| `2fcf244` | Fuera la conversión de FormData de `apiConfig`, sin uso tras BUG-05 |
| `d436bee` | 🐞 BUG-11: al cambiar de usuario se vacía la cartera del anterior |
| `75e9573` | 🐞 BUG-12, BUG-34, BUG-39: ISIN de Verizon, Bank of America y Nasdaq mal mapeados |
| `748394c` | 🐞 BUG-13: una posición sin precio no da una pérdida falsa |
| `776c6a3` | 🐞 BUG-14: el calendario aplica el IPC igual que el dashboard |
| `c069714` | 🐞 BUG-15, SEG-14: fuera el selector EUR/USD, que mostraba euros con «$» y llamaba a un servicio de cambio en cada arranque |
| `eee2fbf` | 🐞 BUG-16: las tarjetas de Inicio tienen una sola fuente |
| `4f104fb` | 🐞 BUG-21: los dividendos de un ticker alias no se suman a otra empresa |
| `fb14ff1` | 🐞 BUG-22: los totales no se truncan y las tablas avisan si llegan al límite |
| `d594870` | 🐞 BUG-23: «hoy» es el día local, no el de UTC |
| `15970ce` | El CI es el único que compila y publica la release (REP-05) |
| `53318b2` | 🐞 BUG-17: Enter con el foco en «No» ya no confirma |
| `9894668` | 🐞 BUG-18: la limpieza de observadores de las tablas funciona |
| `c4b061d` | 🐞 BUG-19: un cambio rápido de pestaña no lo pisa la carga anterior |
| `d8567b4` | 🐞 BUG-20: el modal de la cuenta remunerada no se duplica al volver a Ingresos |
| `9221808` | Los datos no válidos responden 400 con el formato común; `/import/*` con `try` (CAL-02, CAL-03, CAL-04) |
| `9226942` | Tipos de cambio con caché por par, timeout y respaldo (CAL-05) |
| `df5a284` | Las migraciones no ensucian la salida (CAL-06) |
| `a18eb1d` | 🐞 BUG-40 (nuevo): el gráfico de evolución del saldo de Importación lanzaba `ReferenceError` |
| `dc1cce4` | `no-undef` activo en el frontend (CAL-14; el CAL-06 de la Fase C se renumera) |
| `9aacc91` | `/api/health` sin sesión no expone la IP ni las cabeceras del proxy (SEG-08) |
| `bfa5d7b` | El texto de los toasts no se interpreta como HTML (SEG-11) |
| `d5241f7` | Los CSV exportados neutralizan fórmulas y llevan BOM; módulo común `public/js/shared/csv.js` (SEG-12) |
| `47bb4ec`, `f58a2bb` | 🐞 BUG-30: el selector de tema muestra el tema aplicado; un solo tema por defecto y una sola aplicación al arrancar |
| `038eba4` | Los fallos de carga dejan rastro y avisan (`window.notifyLoadError`) (CAL-01) |
| `0c522f9` | Trazas del frontend a `console.debug`; `no-console` en `public/` (CAL-07) |
| `b0ca34c` | Reintentos con máximo y constantes con nombre (CAL-08) |
| `0f6d6ac` | Diálogos de la app en lugar de `alert`/`confirm`/`prompt`; nuevo `window.showPrompt`; borrar una operación comprueba `res.ok` (CAL-09) |
| `4e14da2` | `localStorage` por usuario (`public/js/userStorage.js`) (CAL-11) |
| `97bb832` | Iconos del build desde `public/icons`; `assets/` no existía (CAL-12) |
| `39a6bec` | `config.js` es el único lector de `process.env`; `LOG_LEVEL=silent` funciona (CAL-13) |
| `9fe782f` | 🐞 BUG-27: la app instalada guarda los datos en `userData`, con migración (copia, no mueve) de la carpeta antigua |
| `ef3416c` … `95bd864` | Rendimiento: REN-09, REN-07, REN-05, REN-10 + REN-11 (un commit: ambos tocan `APP_SHELL`), REN-08, REN-02, REN-01, REN-03. Nuevos mecanismos: `public/js/datosCompartidos.js` (`CacheJson`, `DashboardStore`, `PosicionesStore`) y el evento `dbe:data-changed`, que `apiConfig` emite en cada escritura |

Ya resueltos antes de llegar a ellos: BUG-08 (con la API de assets, `6031700`), BUG-24 (`2310a96`), REN-04 (con BUG-06), REN-06 (con DUP-09, `76f71eb`).

### Fase D — Arquitectura ✅

| Commit | Cambio |
|---|---|
| `8621cf5`, `08e827d`, `62e6c1a`, `8e0ceff`, `e0d2fcf`, `df700da` | D1: servicios únicos para web e IPC: `CategoriaService`, `PresupuestoService`, `SettingsService`, `CuentaRemuneradaCrudService`, `pushSubscriptions`, `widgetService`. No queda SQL en `src/routes/` ni en `src/ipc/` (ARQ-01, ARQ-04) |
| `9498d78` | 🐞 BUG-42 (nuevo): en Electron, `PUT /presupuestos/:id` hacía un upsert con `categoria_id` NaN |
| `1319eff` | 🐞 BUG-43 (nuevo): dar de alta una cuenta remunerada sin fecha de fin daba 500; ahora se guarda `'9999-12'` y el interés se calcula hasta el mes en curso |
| `882ff7a` | `responder()` común en 27 rutas que solo delegan en un servicio |
| `d11cbb9`, `41df55d` | D2: `ipcHandlers.js` (≈1.000 l.) repartido en `src/ipc/canales/{app,usuarios,movimientos,ahorro,bolsa,dashboard}.js`; test de que preload y canales casan uno a uno (MUE-05 desaparece con él) |
| `1624fb2`, `3e68edb` | `src/utils/ttlCache.js`: caché con caducidad, tope de tamaño e invalidación automática en cada escritura (`dbRun`). La usan el dashboard, la simulación de la CR y Yahoo Finance; fuera las 13 llamadas manuales a `invalidateCache()` (ARQ-14) |
| `ad5de6f` | `PreciosStore` único en el frontend (DUP-15) |
| `6082c75` | Registro de pestañas `PESTANAS` y arranque `init{Pestaña}` en todas (ARQ-12, CAL-10) |
| `57c2b95` | `finance-home.js` repartido en `moneda.js`, `inicio.js`, `ajustes.js` y `pwa-ui.js` (ARQ-11) |
| `667a1d8` | `importacion.core.js` en una IIFE: deja de tapar `showAlert` y sus globales; 5 envoltorios muertos fuera (ARQ-09, 🐞 BUG-41) |
| `cae5c4e` | Presets y categorías recordadas en `importacion.persistencia.js` (ARQ-09) |
| `f4aea39`, `2455085` | Dashboard: cálculos del periodo en `dashboard.data.js`; KPIs, estado de carga y textos en `dashboard.kpis.js`; estilo y opciones comunes de Chart.js en `dashboard.chartHelpers.js` (ARQ-08) |
| `7140d54` | 🐞 BUG-44 (nuevo): el panel repartía el interés de una CR abierta hasta el año 9999 y en el periodo salía casi cero |
| `db3d97a` | `inversiones.js` (1.388 l.) repartido en `charts`, `import` y `cr` (ARQ-10) |
| `64f4ad7` | i18n: un solo namespace `impuestos` en lugar de `taxes` + alias. De paso: los 6 mensajes de validación de Impuestos no existían en ningún idioma (MUE-11) |
| `d9a842a`, `6d09a78` | D4 (CSS): 104 declaraciones que una regla posterior anula siempre y 33 fusionadas en la primera regla con su selector. Estilo calculado idéntico en 81 vistas (todas las pestañas y sub-pestañas a 1400, 820 y 390 px) (CSS-01, CSS-02) |

### Fase E — Contrato, tests y seguridad del frontend ✅

| Commit | Cambio |
|---|---|
| `ec6d8d8` | `apiConfig.js` como tabla única de rutas `[método, ruta Express, llamada]`; `tests/apiParidad.test.js` comprueba Express ↔ tabla ↔ `preload.js`, y que cada ruta solo web tiene su motivo (ARQ-02, TST-06) |
| `dd15a91` | Todo el frontend llama a la API por `fetch`; `users-window`, `dateRangeController`, `savedFiles` y la copia de seguridad ya no usan `electronAPI` directamente. Test guardián (ARQ-03, DOC-02) |
| `fa1280a` | Tests de la simulación de la CR contra SQLite real en lugar de mocks en orden (TST-07) |
| `869bdec` | `tests/httpIntegracion.test.js`: la app Express real con sesión, middlewares y orden de montaje (TST-03, TST-05) |
| `d10c8e8` | 🐞 BUG-45 (nuevo): validaciones de hucha, sub-huchas, consultas por periodo y CR respondían 500 en vez de 400 |
| `03964a1` | Chart.js 4.6.2, sus plugins y Font Awesome 6.4.0 en `public/libs` (`npm run vendor-libs`); una sola CSP (`src/config/csp.js`) en la cabecera web y en un `<meta>` para Electron, que antes no tenía (SEG-06) |
| `5bbab4c` | Sin `onclick` en línea; `script-src 'self'` sin `'unsafe-inline'` (SEG-07) |
| `3b984c3` | Umbral de cobertura a la nueva línea base (TST-04) |

**Resultado al cerrar las pistas B, D y E (2026-12-06):**
- Tests: 449/449 ✅ en 74 suites (base: 147).
- Cobertura: líneas 76,94 %, funciones 70,10 %, ramas 56,32 %, sentencias 73,84 % (base: 46,08 % y 42,08 %). Umbral: 74 / 67 / 53.
- Lint: 0 problemas, con `no-undef` en el frontend.
- Smoke en Chrome contra `server.js`: login con PIN, todas las pestañas, cambio de categoría del dashboard y altas desde 3 formularios, sin errores JS.
- Electron (Playwright, datos en carpeta temporal): todas las pestañas sin errores ni violaciones de CSP bajo `file://`.
- Código de la app desde el inicio de la auditoría (`56c16ff`): +6.444 / −11.577 líneas sin contar cambios de espacios (−5.133 netas). Tests y documentación aparte.

**Hallazgos nuevos durante B, D y E:**

| ID | Sev | Problema | Estado |
|---|---|---|---|
| SEG-15 | A | `/api/importacion/*` usaba el último usuario del proceso: con sesiones por navegador, los extractos iban a la carpeta de otro | Corregido en `76c70c3` |
| SEG-16 | A | Salida de la carpeta por el nombre de archivo (`/guardar`, `originalname` de multer y los canales IPC de importación sin `basename`) | Corregido en `76c70c3`; se elimina `/api/importacion/upload` y multer |
| BUG-39 | A | ISIN `US6311031081` (Nasdaq Inc.) mapeado a NKE; GOOG con el ISIN de Google Inc. anterior a 2015 | Corregido con BUG-12 y BUG-34 |
| BUG-40 | A | `importacion.core.js` usaba `t` sin declarar: el gráfico de evolución del saldo lanzaba `ReferenceError`. Lo destapó `no-undef` | Corregido en `a18eb1d` |
| BUG-41 | M | El `const showAlert` de nivel superior de `importacion.core.js` tapaba el `showAlert` de `customModal.js` en toda la app y el título se perdía | Corregido en `667a1d8` |
| BUG-42 | B | En Electron, `PUT /presupuestos/:id` ignoraba el id | Corregido en `9498d78` |
| BUG-43 | A | Una CR sin fecha de fin daba 500 al guardarla | Corregido en `1319eff` |
| BUG-44 | M | Interés de una CR abierta repartido hasta el año 9999 en el panel | Corregido en `7140d54` |
| BUG-45 | B | Errores de validación de varios servicios respondían 500 | Corregido en `d10c8e8` |
| — | B | Inversiones: borrar una operación no comprobaba `res.ok` | Corregido con CAL-09 |
| — | B | `?dias` del widget sin acotar (`?dias=abc` daba fechas NaN) | Acotado a 1–366 en `df700da` |
| REP-06 | B | En Windows sin Build Tools de Visual Studio, `npm ci` falla en `postinstall` (`electron-builder install-app-deps` intenta compilar sqlite3 para Electron, sin binario precompilado) y deja sqlite3 sin binario. sqlite3 5 usa N-API: el mismo binario sirve en Node y en Electron, y `npm rebuild sqlite3` lo arregla | Corregido en `36ced09` (sin `postinstall`; `npm run dist` recompila lo nativo) |

**Cambios de comportamiento, todos intencionados:**
- La web pide PIN en el servidor y cada navegador tiene su sesión y su usuario (SEG-01, ARQ-05). Exige `SESSION_SECRET` en producción; si falta, se genera uno y se guarda en `USERS_ROOT/.session-secret`.
- `WIDGET_TOKEN` es obligatorio para `/widget/summary`.
- Sin selector EUR/USD (BUG-15): la app solo muestra euros.
- La app instalada guarda los datos en `userData` (BUG-27). Con `npm start` se sigue usando `usuarios/` del repo.
- ARQ-14: los agregados del panel y de Inicio y la simulación de la CR se invalidan con cualquier escritura. Antes podían mostrar datos de hasta 60 s después de editar.
- `/api/importacion/eliminar/:id` solo por `DELETE` en los dos runtimes.
- La app funciona sin red: ya no carga nada de CDN.

**Pendiente:**
- ~~ARQ-08 (resto)~~: `actualizarDashboard` es un orquestador; cada gráfico tiene su función (ver «Cierre de pendientes»).
- ~~ARQ-09 (resto)~~: categorías y guardado en `importacion.categorias.js`, secciones y pasos en `importacion.wizard.js` (`7e4629e`).
- ~~ARQ-06 / ARQ-07~~: `/hucha/resumen` da el total y el saldo de las sub-huchas a Inicio, Hucha y el widget (`b7cf4a5`).
- ~~DUP-14~~: un solo parser CSV (`b0abeea`).
- DUP-07 (resto): los formateadores compactos o sin decimales siguen siendo propios a propósito.
- ~~DOC-03~~: JSDoc en `dashboardService` y `BolsaService` (`273d678`); `docs/API.md` generado y vigilado por un test (`c4fa69c`).
- ~~REP-06~~: sin `postinstall` (`36ced09`).
- ~~KPIs del dashboard: periodo actual y comparativa con definiciones distintas~~: una sola definición (ver «Cierre de pendientes»).
- ~~Fase de UI~~: hecha, ver «Fase de UI» al final de esta sección.

**No tocado y por qué:**
- SEG-13 (`finanzas.db` en el commit `c4b3af4`): reescribir el historial no está autorizado.
- CAL-12, `appId`: no se cambia. NSIS deriva de él la clave de desinstalación y cambiarlo instalaría la app en paralelo en lugar de actualizarla. Decisión tuya antes de la próxima versión mayor.
- ~~ARQ-13 / D5 (`Pestañas/` + `tabModules/` → `public/tabs/`)~~: hecho al cerrar pendientes, por decisión tuya.
- REP-04: `build.log`, `start-full.log`, `finanzas.db` de la raíz, etc. son ficheros locales tuyos, ignorados por git. Borrarlos es decisión tuya.
- Deduplicación de importaciones: dos movimientos idénticos del mismo extracto se tratan como duplicados. Es el diseño original (ver Fase C).
- ARQ-02 en su versión completa (un `src/shared/apiContract.js` del que se generen preload e IPC): `preload.js` corre aislado y no puede cargar módulos del renderer. La tabla declarativa más el test de paridad dan la misma garantía con menos piezas.

**Incidencia durante la Fase E:** al borrar el worktree temporal de comparación (`git worktree remove --force`), su `node_modules`, que era una unión al del proyecto, se vació. Se restauró con `npm ci` (que falló en el `postinstall` por REP-06) y `npm rebuild sqlite3`. Verificado después con los 449 tests y arrancando Electron. `usuarios/` no se vio afectado.

### Fase de UI — Tokens, componentes y libro de estilo ✅

Objetivo: que la interfaz se construya con piezas comunes y no con estilos sueltos, y que un test impida volver atrás. La directiva está en `CLAUDE.md` («Styles and components») y en la cabecera de `public/styles/05-componentes.css`. El catálogo de piezas está en el libro de estilo (`/libro/`).

| Commit | Cambio |
|---|---|
| `7caf64e` | `:root` en su propio `styles/00-tokens.css`, que se carga primero. Escala de capas `--z-*`. `temas.js` deja de pintar el fondo del `body` en línea y de recalcular degradados. Fuera 8 tokens sin uso (CSS-04, 🐞 BUG-32) |
| `579c8eb` | 360 colores literales de 01–04 pasan a tokens. Lo que ignoraba el tema lo sigue (sombras, focos, cabecera del dashboard, toasts). Una sola escala de neutros y un solo fondo de modal (🐞 BUG-31, CSS-03) |
| `b37bc1d` | `js/ui/componentes.js` (`window.UI`) y `styles/05-componentes.css`. Mostrar y ocultar pasa a ser el atributo `hidden` en toda la app |
| `5e44a8c` | Dashboard e Inicio con `UI.listaCategorias`, `UI.progreso`, `UI.insignia` y los colores de serie y de chispa desde los tokens |
| `f1f578b` | Inversiones, Ingresos, Hucha, Gastos, Impuestos e Importación sin estilos en línea. Los modales se abren con `UI.abrirModal` y se cierran con `data-cerrar-modal`. Las tres tablas de la CR comparten `renderTablaCR` |
| `e998d7b` | Libro de estilo en `public/libro/`. 🐞 El service worker guardaba cualquier navegación como `/index.html` |
| `8f2ab0e` | CSP con `style-src 'self'`, sin `'unsafe-inline'`. `tests/estilos.test.js` vigila la directiva |
| `0d69cd9` | 🐞 Tema Neón: `--light` casi negro pintaba las filas pares de las tablas con texto oscuro sobre fondo oscuro. El aviso de cambio de tema se traduce (CSS-04) |
| `eafcb8d` | 🐞 El avatar de la barra lateral salía con el tamaño del selector de perfiles (3,2rem). Lo detectó la huella |
| `4e75491` | De 69 `!important` a 10: los 9 que fijan el tamaño de los `<canvas>` (Chart.js lo pone en línea) y `[hidden]`. El resto se quitó sin cambio en la huella; `#partesGasto` gana por especificidad. Test guardián (CSS-03) |
| `e267526` | `04-layout-refinements.css` sin pasadas que reescriben reglas. 59 declaraciones de 23 reglas repetidas van a la regla original de su selector. 43 reglas sin pareja van junto a su componente. La lista de las 12 tablas de movimientos se escribe una vez (CSS anidado, misma especificidad). Se quitan dos declaraciones que nunca se aplicaban. Huella idéntica en las 108 vistas. Test: una sola regla por lista de selectores y contexto |

**Cómo funciona ahora:**
- **Tokens:** colores, tamaños, sombras y capas solo en `00-tokens.css`. Los temas cambian esos tokens desde `temas.js`. Chart.js dibuja en canvas y no lee `var()`, así que pide los colores con `UI.token`, `UI.rgba`, `UI.conAlfa` y `UI.paleta()` (`--serie-1…10`).
- **Componentes:**
  - Clases reutilizables en `05-componentes.css`:
    - disposición: `.fila`, `.pila`, `.cabecera-seccion`, `.pie-acciones`, `.kpis`;
    - texto: `.rotulo`, `.nota`, `.subdato`;
    - formularios: `.campo`, `.fila-alta`, `.w-*`;
    - tablas: `.tabla-compacta`, `.marco-tabla`;
    - gráficos: `.grafico` con `.grafico__estado`;
    - modales: `--estrecho`, `--medio`, `--ancho`.
  - Piezas que se pintan desde JavaScript, en `window.UI`: `pildora`, `insignia`, `progreso`, `listaCategorias`, `leyenda`, `filaVacia`, `marcarSigno`, `abrirPanel`, `abrirModal` / `cerrarModal`, `estadoGrafico`.
- **Valores que solo se conocen al pintar** (un porcentaje, el color que eligió el usuario): van en `data-ancho`, `data-alto` o `data-color`. Un `MutationObserver` de `componentes.js` los aplica por CSSOM, que la CSP sí permite.
- **Libro de estilo:**
  - Carga las mismas hojas, temas y componentes que la app.
  - Lee los tokens de la hoja en ejecución.
  - Bajo cada ejemplo muestra su propio HTML, así que no puede quedarse desfasado.
  - Permite probar cualquier tema sin cambiar el de la app.
  - Tres tests comprueban que sus hojas, el diálogo de `customModal` y la CSP coinciden con `index.html`.
- **`tests/estilos.test.js`** prohíbe:
  - atributos `style`, `cssText` y `setAttribute('style')`;
  - estilos desde JS fuera de `componentes.js` y `temas.js`;
  - colores literales fuera de los tokens y los temas;
  - `z-index` ≥ 10 sin variable;
  - `!important`, salvo en `[hidden]` y en el tamaño de los `<canvas>`;
  - `style.display`;
  - cualquier `var(--x)` sin declarar.

**Resultado:**
- Estilos en línea:
  - antes: 212 `style=""` en HTML y muchos más en el HTML que montaba JavaScript;
  - ahora: 0. Solo quedan dos excepciones, que son datos y no estilo: `<meta name="theme-color">` y el valor inicial de un `<input type="color">`.
- CSP: `style-src 'self'` en web y en Electron.
- Tests: 463/463 ✅ en 75 suites.
- Cobertura sin cambios: 73,84 / 56,32 / 70,10 / 76,94. Mide el backend.
- Lint: 0 problemas.
- Verificación:
  - Huella de estilos calculados en 108 vistas (todas las pestañas, sub-pestañas y capas, a 1400, 820 y 390 px). Se tomó antes y después de cada paso:
    - Los tokens y la retirada de `!important` no cambian nada.
    - Los colores cambian donde ahora siguen el tema.
    - Las piezas convertidas a componentes toman las medidas del componente (por ejemplo, la cabecera de las tablas compactas en `--text-xs` y el botón del informe fiscal con el tamaño normal).
    - Así salió la regresión del avatar (`eafcb8d`).
  - Recorrido en Chrome (web) y en Electron: todas las pestañas y el libro sin errores JS ni violaciones de CSP.
- Líneas de la fase, sin contar espacios, tests ni documentación (`c632de6..HEAD`): +2.536 / −1.646 en la app (+890 netas).
  - El aumento son las piezas nuevas: `componentes.js` (261 l.), `05-componentes.css` (591 l.) y `00-tokens.css` (208 l.), que salió de `01-base.css`.
  - En las pestañas y módulos, el saldo es −279 (+772 / −1.051).
  - El libro de estilo suma 759 líneas aparte.
- Código de la app desde el inicio de la auditoría (`56c16ff`): +9.128 / −13.468 (−4.340 netas). Se excluyen `coverage/`, `public/libs`, `package-lock.json`, el libro, los tests y la documentación.

**Hallazgos nuevos durante la fase:**

| ID | Sev | Problema | Estado |
|---|---|---|---|
| BUG-46 | M | El service worker guardaba cualquier navegación como `/index.html`. Abrir otra página del mismo origen (`/libro/`) la convertía en la app sin conexión | Corregido en `e998d7b` |
| BUG-47 | B | Tema Neón: `--light` era `#0a0e27`. Filas pares, foco de campos de tabla y degradado de tarjetas quedaban con texto oscuro sobre fondo casi negro | Corregido en `0d69cd9` |
| BUG-48 | B | El botón «Probar notificación» de Ajustes tenía `hidden`, pero `.ajustes-backup-btn { display: flex }` le ganaba y se veía sin suscripción. Igual cualquier elemento con `hidden` y una clase con `display` | Corregido en `b37bc1d` (`[hidden]` manda) |
| BUG-49 | B | La tarjeta «Total Hucha» de Inicio salía blanca con texto marrón: la superficie común de tarjetas tapaba su degradado dorado | Corregido en `1ea0b35` |
| — | B | Cuatro variables (`--color-gasto`, `--color-muted`, `--border`, `--success-bg`) no existían y siempre caían en su respaldo | Corregido en `579c8eb` |
| — | B | El texto apagado (`#888`, `#aaa`) tenía un contraste de 3,5:1 y 2,3:1. Ahora usa `--text-muted` (4,8:1) | Corregido en `579c8eb` |

**Pendiente de la fase:**
- ~~`04-layout-refinements.css` reescribía reglas de 01 y 02~~: hecho en `e267526`.
- ~~Tarjeta «Total Hucha» de Inicio en blanco~~: tenía la clase del degradado dorado, pero la regla común de superficie, posterior y con la misma especificidad, le ponía fondo blanco (desde la versión 2.0.x). Ahora es dorada, como pide su clase (BUG-49).
- ~~Nombres de los temas solo en español~~: el selector ya los traducía (los 27 están en los 6 idiomas). Solo el aviso de cambio de tema usaba el nombre en español; ahora usa el del idioma activo (`7210a7d`).

### Cierre de pendientes (2026-12-06)

Decisiones: REP-06 quitar el `postinstall`; DUP-14 unificar los parsers CSV (el que admite saltos de línea entre comillas); ARQ-13 juntar `Pestañas/` y `js/tabModules/` en `public/tabs/{tab}/`; CAL-12 no se toca.

| Commit | Cambio |
|---|---|
| `36ced09` | REP-06: sin `postinstall`. `npm ci` funciona en Windows sin Build Tools; `npm run dist` recompila lo nativo para Electron |
| `7210a7d` | El aviso de cambio de tema usa el nombre del tema en el idioma activo |
| `38001b3` | 🐞 BUG-50: `/ahorros-mes` contaba dos veces la retención de la CR y la de los dividendos |
| `7e256f3` | KPIs del dashboard: periodo actual y comparativa con una sola definición (`DashboardData.resumirPeriodo`) sobre `/ahorros-mes`. Fuera `/impuestos-mes` y `/impuestos-mes-real` |
| `219b5cc` | Fuera `/resumen-periodos`: sin uso desde BUG-16 y con otra definición de ingresos (sin dividendos ni ventas de bolsa). Fuera `restarFecha` |
| `b7cf4a5` | ARQ-06 / ARQ-07: `GET /hucha/resumen` (hucha manual + saldo de la CR + bolsa a valor de mercado, y cada sub-hucha con su saldo) para Inicio, Hucha y el widget. `/sub_huchas` trae el saldo de cada una. Fuera `/sub_huchas/total` y `/dashboard/net-worth` |
| `b0abeea` | DUP-14: `Csv.parsear` (separador detectado, comillas dobles, saltos de línea entre comillas, CRLF, BOM) para Importación e Inversiones, y `Importes.parsear` como único lector de importes |
| `8a97309` | 🐞 BUG-50 también en `/ahorros-mes-real`. Las dos variantes cierran el mes con la misma `cerrarMes` |
| `273d678`, `c4fa69c` | DOC-03: JSDoc en las funciones públicas de `dashboardService` y `BolsaService`. `docs/API.md` se genera (`npm run docs:api`) desde la tabla `RUTAS`, `preload.js` y `src/routes/soloWeb.js`; `tests/apiDoc.test.js` falla si se queda atrás |
| `e16bded` | ARQ-08: `actualizarDashboard` pasa de ~500 a ~150 líneas. Orquesta y llama a `actualizarFiltroCategorias`, `pintarModoSimple`, `pintarGraficoTotales`, `pintarPorcentajes` y `pintarListasCategorias`, que reciben el periodo de `DashboardData.calcularPeriodo` |
| `7e4629e` | ARQ-09: paso de categorías y guardado en `importacion.categorias.js` (una sola definición de «movimientos a importar», antes copiada tres veces); secciones y barra de pasos en `importacion.wizard.js`. `importacion.core.js`: de 1.838 a 1.367 líneas |
| `7584fd0` | ARQ-13: `public/Pestañas/` y `public/js/tabModules/` pasan a `public/tabs/{pestaña}/`. Las utilidades comunes van a `public/tabs/comun/` y las de importación, con su pestaña |

**KPIs del dashboard.** Revisado el «por revisar» de la Fase E. Las dos definiciones no coincidían:
- Periodo actual: ingresos + interés bruto de la CR + `/impuestos-mes`. Sin dividendos ni ventas de bolsa. La retención de la CR se calculaba con la fórmula simple y entraba dos veces, una en `/impuestos-mes` y otra en el interés bruto. Los gastos sumaban la categoría `taxes` de `/gastos-categoria-mes`.
- Comparativa: `total_ingreso`, `impuesto_renta`, `total_gastos` e `impuesto_otros` de `/ahorros-mes`.
- Ahora las tarjetas, sus chispas, el gráfico de ingresos, el reparto en porcentajes y la comparativa salen de los mismos campos de `/ahorros-mes`. Inicio y el widget ya los usaban. El reparto del ingreso bruto suma 100 %; antes no cuadraba.
- Comprobado en Chrome con datos de prueba (sueldo con retención, dividendo, gasto e impuesto propio): bruto 1.100 €, neto 881 €, gastos + impuestos 350 €, ahorro 531 €. Sin errores; ya no se pide `/impuestos-mes`.

**Hallazgos nuevos:**

| ID | Sev | Problema | Estado |
|---|---|---|---|
| BUG-50 | A | `/ahorros-mes` sumaba en `total_ingreso` el interés bruto de la CR y el dividendo bruto, y además `impuesto_renta`, que ya incluye esas dos retenciones. `total_ingreso`, `ingresos_netos` y `ahorros` salían inflados en lo retenido. Afectaba al dashboard, a Inicio y al widget. Con una CR al 19 % y un dividendo de 100 €, el ahorro de un mes salía 57,74 € más alto | Corregido en `38001b3` y, en `/ahorros-mes-real`, en `8a97309` |
| — | B | El widget pedía el saldo de la CR sin `retencionDivPct` y su total de hucha no coincidía con el de Inicio | Corregido en `b7cf4a5` (los dos usan `/hucha/resumen`) |

**Comprobado:**
- Hucha: Inicio y la pestaña Hucha muestran el mismo total (6.093,95 € con los datos de prueba) y el mismo saldo de sub-hucha (675 €).
- Importación: recorrido completo en Chrome con un CSV (carga, mapeo, conceptos, categoría masiva, cambio a mano, guardado). Los pasos y las secciones se marcan igual que antes y se guardan los 4 movimientos con su categoría.
- Dashboard: los 5 gráficos se crean, los KPIs no cambian y no hay errores. Huella de estilos de ARQ-08 idéntica en las 108 vistas (57.618 elementos, 0 cambios).

**Notas:**
- `interesCuentasPorCategoria` (lista de ingresos del dashboard) sigue repartiendo el interés de la CR entre categorías a prorrata. Es una estimación, no un dato guardado.
- `dashboardFeatures.simpleMode`, `simpleIngresos` y `simpleGastos` nunca se activan: `dashboardConfig` es siempre `null`. Se mantiene `pintarModoSimple` porque el código lo contempla, pero es candidato a borrarse.
- BUG-14 (meses de los recurrentes) queda cubierto por `public/js/shared/recurrentes.js`, compartido por frontend y backend.

**Resultado:**
- Tests: 476/476 ✅ en 78 suites. Lint: 0 problemas.
- Recorrido en Chrome (web) y en Electron tras ARQ-13: las 10 pestañas cargan sin errores JS ni de CSP.
- Líneas de este cierre (`74b9eac..7584fd0`, mismas exclusiones que arriba): +1.155 / −1.089. Lo nuevo es `/hucha/resumen`, el parser CSV común, el generador de `docs/API.md` y los dos módulos de importación; lo que sale, los cálculos repetidos del frontend y los endpoints sin uso.
- Código de la app desde el inicio de la auditoría (`56c16ff`): +13.249 / −17.916 (−4.667 netas).
