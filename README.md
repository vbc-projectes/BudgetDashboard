# Economic Dashboard

A lightweight personal finance dashboard to track income, expenses, savings, investments and interest-bearing accounts. It runs either as an **Electron desktop app** or as a **self-hosted web app** (Express + Docker), from the same codebase. Each user has their own SQLite database.

## Features

- Income, expenses and taxes: one-time and recurring, with CPI (IPC) adjustment and billing frequency
- Savings buckets ("Hucha" and sub-buckets with goals)
- Interest-bearing accounts with day-by-day simulation, variable contributions and a tax report
- Stock portfolio: trades, dividends (auto-sync), live prices from Yahoo Finance with a stooq fallback, EUR conversion
- Bank import from CSV/XLS/XLSX with category suggestions
- Dashboard: monthly summaries, category breakdowns, budgets, anomalies, net worth
- Multiple users with optional PIN, 6 languages (ES, EN, CA, PT, FR, EU), 27 themes
- Web mode: per-browser sessions (signed cookie, PIN checked on the server), installable PWA with push notifications for upcoming payments
- Works offline: Chart.js and Font Awesome are bundled in `public/libs`, nothing is loaded from a CDN

## Requirements

- Node.js 22
- Build tools for `sqlite3` if no prebuilt binary exists for your platform (Python 3, make, a C++ compiler)

## Install

```bash
npm install
```

`sqlite3` uses N-API: the same prebuilt binary works in Node and in Electron, so there is no rebuild step after installing. `npm run dist` rebuilds native modules for the packaged app on its own.

If `sqlite3` ever ends up without a binary (an interrupted install, for example), restore it with:

```bash
npm rebuild sqlite3
```

## Run

| Mode | Command | Notes |
|------|---------|-------|
| Desktop (Electron) | `npm start` | Frontend talks to the backend through IPC (`preload.js`) |
| Web | `npm run start:web` | Express on `http://localhost:3000` |
| Docker | `docker compose up -d` | Uses `docker-compose.yml`; data in the `dashboard_data` volume |

### Configuration (environment variables)

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | `3000` | Web server port |
| `NODE_ENV` | `development` | `production` hides stack traces |
| `USERS_ROOT` | `usuarios` (installed desktop app: `<userData>/usuarios`) | Folder with one sub-folder per user |
| `DB_PATH` | `finanzas.db` | Database used before a user is selected (tests use `:memory:`) |
| `QUERY_LIMIT` | `2000` | Max rows per table returned by `/dashboard` |
| `CORS_ORIGIN` | `*` | Restrict to your domain in production |
| `TRUST_PROXY` | `1` in production | Hop count when running behind a reverse proxy |
| `LOG_LEVEL` | `info` | `silent`, `error`, `warn`, `info` or `debug` |
| `SESSION_SECRET` | auto-generated | Key that signs the web session cookie; stored in `usuarios/.session-secret` if not set. Changing it logs everyone out |
| `WIDGET_TOKEN` | — | Token for `GET /widget/summary` (`?token=` or `Authorization: Bearer`). Without it, the widget needs a browser session |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | auto-generated | Web Push keys; stored in `usuarios/.vapid-keys.json` if not set |

See `.env.example`.

## Web mode and security

- Every browser has its own session and user. The PIN is checked on the server (scrypt with salt, limited attempts); the profile never exposes its hash.
- All data routes require a session, except `/users/*` (to log in), `/api/version`, `/api/health` (status only) and the widget (its own token).
- One Content-Security-Policy for both runtimes, in `src/config/csp.js`: sent as a header by the web server and repeated in a `<meta>` of `public/index.html` for Electron, which loads the file without headers. Neither scripts nor styles may be inline: `script-src 'self'` and `style-src 'self'`.

## Data storage

- Each user has `usuarios/<name>/finanzas/finanzas.db` (SQLite) and `usuarios/<name>/uploads/` (saved bank files).
- Database migrations in `src/migrations/` run automatically at startup and when switching users.
- There is no cloud sync. Back up the `usuarios/` folder, or use the in-app backup.
- Installed desktop app: data lives in Electron's per-user `userData` folder (under `%APPDATA%` on Windows, `~/Library/Application Support` on macOS, `~/.config` on Linux), so updates no longer touch it. On the first start after upgrading, an existing `usuarios/` folder in the working directory or next to the executable is copied there; the old folder is kept, with a `DATOS-MOVIDOS.txt` note saying where the data went. `npm start` (development) keeps using the repository's `usuarios/`.

## Development

```bash
npm test               # Jest (in-memory SQLite, no network)
npx jest --coverage    # with coverage threshold
npm run lint           # ESLint
npm run sample-db      # sample database with the current migrations
npm run vendor-libs    # copy Chart.js, its plugins and Font Awesome from node_modules to public/libs
npm run docs:api       # regenerate docs/API.md (every route, its preload function and IPC channel)
```

The third-party browser libraries are pinned in `devDependencies` and the copies in `public/libs` are committed, so neither the desktop app nor the Docker image needs network access or a build step. To upgrade one, change its version, run `npm install` and `npm run vendor-libs`.

CI (`.github/workflows/ci.yml`) runs lint and tests on every push and pull request. See `docs/` for architecture, migration and IPC guides, and `AUDIT.md` for the audit, what was changed and what is still pending.

### Interface: tokens, components and style book

- **Tokens** (colours, type sizes, spacing, radii, shadows, z-index layers) live only in `public/styles/00-tokens.css`. Themes (`public/Temas/temas.js`) override the brand colours; everything derived from them follows.
- **Components** have their classes in `public/styles/05-componentes.css`. The ones drawn from JavaScript (pills, badges, progress bars, category bars, legends, side panel, modals, chart states) are functions of `window.UI` in `public/js/ui/componentes.js`, so their HTML is written once.
- **Style book**: `public/libro/index.html` (`/libro/` in web mode) shows every token and component with the app's real stylesheets and code, under the current theme or any other.
- `tests/estilos.test.js` enforces the rules: no `style` attributes, colours only from tokens, layers through `--z-*`, `hidden` to show and hide, no `!important` outside `[hidden]` and chart canvases, and every `var(--x)` defined.

The frontend calls the API only through `fetch`. In Electron, `public/js/apiConfig.js` maps each route to a `preload.js` function from a single table; `tests/apiParidad.test.js` fails if a route exists in one runtime and not the other.

### Project layout

```
main.js, preload.js     Electron entry point and IPC bridge
server.js               Web entry point (Express)
src/config/             env config, SQLite connection, per-user folders
src/services/           business logic shared by both runtimes
src/routes/             HTTP adapters (web)
src/ipc/canales/        IPC adapters (Electron), one file per domain
src/migrations/         numbered schema migrations
public/                 frontend (vanilla JS; js/apiConfig.js routes fetch → IPC in Electron)
public/styles/          design tokens (00), base and tab styles (01–04), components (05)
public/js/ui/           window.UI: components drawn from JavaScript
public/libro/           style book (tokens and components)
public/libs/            bundled third-party libraries (npm run vendor-libs)
tests/                  Jest tests
docs/                   developer documentation
```

## Release

`npm run scriptVersion` (interactive) starts a release:
1. Asks for the bump type and the release notes, then updates `package.json` and `release-notes.json`.
2. Commits `chore: version X.Y.Z`, creates the tag and pushes. On `develop` the tag gets the `-snapshot` suffix.
3. Builds and pushes the Docker image (`latest`, or `develop` for snapshots).

The pushed `v*.*.*` tag triggers `.github/workflows/release.yml`, the only place that builds the installers: it runs the tests, builds Windows, Linux and macOS installers and publishes the GitHub release (as a prerelease for `-snapshot` tags). The script no longer builds locally or calls `gh release`.

To delete a tag locally and remotely: `git tag -d vX.Y.Z; git push origin :refs/tags/vX.Y.Z`.

## Screenshots

![Preview 1](Imatges/Preview0.png)

![Preview 2](Imatges/Preview2.png)
