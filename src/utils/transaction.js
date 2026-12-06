/**
 * Transacciones sobre la conexión SQLite global.
 *
 * node-sqlite3 comparte una conexión entre todas las peticiones de un mismo
 * usuario, así que dos BEGIN simultáneos chocan ("cannot start a transaction
 * within a transaction"). withTransaction las pone en cola (una cola por
 * conexión) y las ejecuta de una en una.
 *
 * La conexión se fija al llamar: si el usuario cambia de BD mientras la
 * transacción espera o se ejecuta, las sentencias siguen yendo a la BD original
 * (o fallan si ya se cerró), nunca a la del otro usuario.
 *
 * No anidar: una llamada dentro de otra se quedaría esperando para siempre.
 */
'use strict';

const db = require('../config/database');
const { dbRun } = require('./dbHelpers');

// Una cola por conexión: con sesiones web cada usuario tiene la suya.
const queues = new WeakMap();

/** Conexión activa en este momento (no el proxy). */
function currentConnection() {
    return db.__getDb();
}

/**
 * @param {(conn: import('sqlite3').Database) => Promise<T>} fn
 * @returns {Promise<T>}
 * @template T
 */
function withTransaction(fn) {
    const conn = currentConnection();
    const run = async () => {
        await dbRun(conn, 'BEGIN');
        try {
            const result = await fn(conn);
            await dbRun(conn, 'COMMIT');
            return result;
        } catch (err) {
            await dbRun(conn, 'ROLLBACK').catch(() => {});
            throw err;
        }
    };
    const queue = queues.get(conn) || Promise.resolve();
    const p = queue.then(run, run);
    queues.set(conn, p.catch(() => {}));
    return p;
}

module.exports = { withTransaction, currentConnection };
