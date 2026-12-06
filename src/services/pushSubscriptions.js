'use strict';
/**
 * Tabla push_subscriptions: los navegadores suscritos a las notificaciones.
 *
 * ARQ-01: el SQL estaba en routes/push.js y en pushNotificationScheduler.js.
 * Cada función recibe la conexión porque el programador abre una por usuario
 * y la ruta usa la del usuario activo.
 */
const { dbRun, dbGet, dbAll } = require('../utils/dbHelpers');
const { badRequest } = require('../utils/validation');

/**
 * Red de seguridad del programador: un usuario que no se ha abierto desde la
 * migración que crea la tabla todavía no la tiene.
 */
function asegurarTabla(conn) {
    return dbRun(conn, `
        CREATE TABLE IF NOT EXISTS push_subscriptions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            endpoint TEXT NOT NULL UNIQUE,
            p256dh TEXT NOT NULL,
            auth TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    `);
}

function listar(conn) {
    return dbAll(conn, 'SELECT * FROM push_subscriptions');
}

/** Alta o renovación de claves de una suscripción del navegador (PushSubscription.toJSON()). */
async function guardar(conn, sub) {
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) throw badRequest('Suscripción inválida');
    await dbRun(conn, `
        INSERT INTO push_subscriptions (endpoint, p256dh, auth) VALUES (?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth
    `, [sub.endpoint, sub.keys.p256dh, sub.keys.auth]);
}

async function borrar(conn, endpoint) {
    if (!endpoint) throw badRequest('endpoint requerido');
    await dbRun(conn, 'DELETE FROM push_subscriptions WHERE endpoint = ?', [endpoint]);
}

async function existe(conn, endpoint) {
    if (!endpoint) return false;
    return !!(await dbGet(conn, 'SELECT 1 FROM push_subscriptions WHERE endpoint = ?', [endpoint]));
}

module.exports = { asegurarTabla, listar, guardar, borrar, existe };
