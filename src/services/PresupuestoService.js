'use strict';
/**
 * Límites mensuales de gasto por categoría (tabla presupuestos_categoria).
 *
 * ARQ-01: routes/presupuestos.js e ipcHandlers.js tenían el mismo SQL copiado y
 * solo la web validaba. Las dos capas son ahora adaptadores de este servicio.
 * El gasto frente al límite lo calcula dashboardService.getPresupuestosConGasto.
 */
const db = require('../config/database');
const { dbRun, dbAll } = require('../utils/dbHelpers');
const { badRequest } = require('../utils/validation');

const OK = Object.freeze({ success: true });

class PresupuestoService {
    getAll() {
        return dbAll(db, `
            SELECT pc.id, pc.categoria_id, pc.limite_mensual, pc.created_at, c.nombre AS categoria
            FROM presupuestos_categoria pc
            JOIN categorias c ON pc.categoria_id = c.id
            ORDER BY c.nombre
        `);
    }

    /**
     * Alta o cambio del límite de una categoría (una fila por categoría).
     * Con `id` y sin `categoria_id` es el PUT /presupuestos/:id, que en Electron
     * llega por este mismo canal (BUG-42).
     */
    async guardar({ id, categoria_id, limite_mensual } = {}) {
        if (!categoria_id && id) return this.actualizarLimite(id, { limite_mensual });
        if (!categoria_id || !limite_mensual) throw badRequest('categoria_id y limite_mensual son requeridos');
        await dbRun(db,
            `INSERT INTO presupuestos_categoria (categoria_id, limite_mensual) VALUES (?, ?)
             ON CONFLICT(categoria_id) DO UPDATE SET limite_mensual = excluded.limite_mensual`,
            [parseInt(categoria_id, 10), parseFloat(limite_mensual)]
        );
        return { ...OK };
    }

    async actualizarLimite(id, { limite_mensual } = {}) {
        if (!limite_mensual) throw badRequest('limite_mensual es requerido');
        await dbRun(db, 'UPDATE presupuestos_categoria SET limite_mensual=? WHERE id=?', [parseFloat(limite_mensual), id]);
        return { ...OK };
    }

    async delete(id) {
        await dbRun(db, 'DELETE FROM presupuestos_categoria WHERE id=?', [id]);
        return { ...OK };
    }
}

module.exports = PresupuestoService;
