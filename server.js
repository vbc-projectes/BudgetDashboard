/**
 * server.js — Express entry point for Docker/web deployment
 * Replaces Electron's main.js when running in web mode.
 * SQLite data is persisted in USERS_ROOT (mounted as Docker volume).
 */

'use strict';

const config = require('./src/config/config');
const { createApp } = require('./src/app');

const app = createApp();

const { runMigrations } = require('./src/database/migrationRunner');
const {
    readLastUser,
    ensureUserFolders
} = require('./src/config/userManager');
const db = require('./src/config/database');
const logger = require('./src/utils/logger');
const { startPushNotificationScheduler } = require('./src/services/pushNotificationScheduler');

// ── Start ────────────────────────────────────────────────────────────
const PORT = config.PORT;
app.listen(PORT, async () => {
    logger.info(`DashboardEconomic listening on http://localhost:${PORT}`);
    logger.info(`env=${config.NODE_ENV}  users_root=${config.USERS_ROOT}`);

    // If there is a last-used user, switch to their DB and run migrations.
    // Otherwise run migrations on the default DB so the schema is always current.
    try {
        const lastUser = readLastUser();
        if (lastUser) {
            const paths = ensureUserFolders(lastUser);
            await db.__setDbPath(paths.dbPath);
            logger.info(`Resuming session for user: ${lastUser}`);
        }
        await runMigrations();
    } catch (err) {
        logger.error('Startup migration failed:', err.message);
    }

    startPushNotificationScheduler();
});

module.exports = app;
