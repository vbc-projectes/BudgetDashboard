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
- Web mode: installable PWA with push notifications for upcoming payments

## Requirements

- Node.js 22
- Build tools for `sqlite3` if no prebuilt binary exists for your platform (Python 3, make, a C++ compiler)

## Install

```bash
npm install
```

`postinstall` rebuilds native modules for Electron (`electron-builder install-app-deps`).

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
| `WIDGET_TOKEN` | — | Optional token for `GET /widget/summary` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | auto-generated | Web Push keys; stored in `usuarios/.vapid-keys.json` if not set |

See `.env.example`.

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
```

CI (`.github/workflows/ci.yml`) runs lint and tests on every push and pull request. See `docs/` for architecture, migration and IPC guides, and `AUDIT.md` for the current maintenance plan.

### Project layout

```
main.js, preload.js     Electron entry point and IPC bridge
server.js               Web entry point (Express)
src/config/             env config, SQLite connection, per-user folders
src/services/           business logic shared by both runtimes
src/routes/             HTTP adapters (web)
src/ipc/                IPC adapters (Electron)
src/migrations/         numbered schema migrations
public/                 frontend (vanilla JS; js/apiConfig.js routes fetch → IPC in Electron)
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
