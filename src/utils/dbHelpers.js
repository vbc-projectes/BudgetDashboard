/**
 * Helpers para trabajar con la base de datos de forma asíncrona
 */
const { datosCambiados } = require('./ttlCache');

// Sentencias de dbRun que no cambian datos. COMMIT sí cuenta: lo escrito dentro
// de una transacción no lo ven otras conexiones hasta entonces (ARQ-14).
const NO_ESCRIBE = /^\s*(BEGIN|ROLLBACK)\b/i;

/** Única vía de escritura: cada escritura invalida las cachés que siguen los datos. */
function dbRun(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) return reject(err);
            if (!NO_ESCRIBE.test(sql)) datosCambiados();
            resolve(this);
        });
    });
}

function dbGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function dbAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

module.exports = { dbRun, dbGet, dbAll };
