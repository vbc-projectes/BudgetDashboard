/**
 * Importación por lotes (movimientos bancarios) compartida por Express e IPC.
 * Todo el lote va en una transacción: o entra entero o no entra nada.
 */
'use strict';

const crypto = require('crypto');
const { dbGet } = require('../utils/dbHelpers');
const { withTransaction } = require('../utils/transaction');
const { validateImportItem } = require('../utils/validation');

function computeHash(item) {
    const str = [
        String(item.fecha || ''),
        String(parseFloat(item.monto || 0).toFixed(2)),
        String(item.descripcion || '').trim().toLowerCase()
    ].join('|');
    return crypto.createHash('sha256').update(str).digest('hex');
}

/**
 * @param {BaseService} service   servicio de la tabla destino
 * @param {Array}       datos     movimientos a insertar
 * @param {Object}      [opts]
 * @param {boolean}     [opts.validate=true]   validar cada movimiento (validateImportItem)
 * @param {string|null} [opts.dedupTable=null] tabla con columna hash_dedup para omitir duplicados
 * @returns {Promise<{success, total, exitosos, fallidos, detalles, duplicados?, error?}>}
 * @throws  si `datos` no es un array con elementos
 */
async function importBatch(service, datos, { validate = true, dedupTable = null } = {}) {
    if (!Array.isArray(datos) || datos.length === 0) {
        throw new Error('No hay datos para importar');
    }

    const resultados = [];
    const duplicados = [];
    let exitosos = 0;
    let fallidos = 0;
    const withDup = (r) => (dedupTable ? { ...r, duplicados } : r);

    try {
        await withTransaction(async (conn) => {
            for (const item of datos) {
                try {
                    if (validate) validateImportItem(item);
                    if (dedupTable) {
                        const hash = computeHash(item);
                        const existing = await dbGet(conn, `SELECT id FROM ${dedupTable} WHERE hash_dedup = ?`, [hash]);
                        if (existing) {
                            duplicados.push({ ...item, duplicado: true, id_existente: existing.id });
                            continue;
                        }
                        item.hash_dedup = hash;
                    }
                    await service.add(item, conn);
                    resultados.push({ ...item, ok: true });
                    exitosos += 1;
                } catch (err) {
                    resultados.push({ ...item, ok: false, error: err.message });
                    fallidos += 1;
                    throw err;
                }
            }
        });
    } catch (error) {
        return withDup({
            success: false,
            total: datos.length,
            exitosos,
            fallidos: fallidos || Math.max(0, datos.length - exitosos),
            error: error.message,
            detalles: resultados
        });
    }
    return withDup({ success: true, total: datos.length, exitosos, fallidos, detalles: resultados });
}

module.exports = { importBatch, computeHash };
