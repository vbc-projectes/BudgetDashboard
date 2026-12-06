'use strict';
/**
 * Ajustes clave-valor persistidos por usuario (tabla app_settings).
 *
 * ARQ-01: mismo SQL antes copiado en routes/settings.js e ipcHandlers.js.
 */
const db = require('../config/database');
const { dbGet, dbRun } = require('../utils/dbHelpers');
const { badRequest } = require('../utils/validation');

class SettingsService {
    /** { key, value } con value === null si la clave no existe. */
    async get(key) {
        const row = await dbGet(db, 'SELECT value FROM app_settings WHERE key = ?', [key]);
        return { key, value: row ? row.value : null };
    }

    /** Guarda el valor como texto. */
    async set(key, value) {
        if (value === undefined) throw badRequest('value es requerido');
        await dbRun(db,
            `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
            [key, String(value)]
        );
        return { success: true };
    }
}

module.exports = SettingsService;
