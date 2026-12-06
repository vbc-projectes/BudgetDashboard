'use strict';
/**
 * Últimos gastos e ingresos apuntados, reales y previstos (puntuales), y los
 * próximos (fecha posterior a hoy: previstos y partes de un fraccionado), para
 * la versión móvil (public/movil/). Los recurrentes (mensuales) no tienen fecha
 * propia y no salen.
 *
 * También devuelve cuántas veces se ha usado cada categoría en los últimos 90
 * días: la versión móvil pone primero las más usadas.
 */
const db = require('../config/database');
const { dbAll } = require('../utils/dbHelpers');
const { fechaLocal } = require('../utils/dates');

// tabla → cómo se llama en la API (/delete/<origen>) y qué es
const TABLAS = [
    { tabla: 'gastos_reales', origen: 'gasto_real', tipo: 'gasto', clase: 'real' },
    { tabla: 'gastos_puntuales', origen: 'gasto_puntual', tipo: 'gasto', clase: 'previsto' },
    { tabla: 'ingresos_reales', origen: 'ingreso_real', tipo: 'ingreso', clase: 'real' },
    { tabla: 'ingresos_puntuales', origen: 'ingreso_puntual', tipo: 'ingreso', clase: 'previsto' },
];
const DIAS_USO = 90;
const LIMITE_MAX = 50;
const PROXIMOS = 6;

/**
 * @param {{ limite?: number|string }} [opciones] - cuántos movimientos (1–50, 15 por defecto)
 * @returns {Promise<{ movimientos: Movimiento[], proximos: Movimiento[], uso: Object<string, number> }>}
 *   movimientos: hasta hoy, del más reciente al más antiguo (por fecha y, en el
 *   mismo día, por momento de alta); proximos: los 6 siguientes a hoy, del más
 *   cercano al más lejano; uso: { categoria_id: veces en los últimos 90 días }.
 *   Movimiento = { id, origen, tipo: 'gasto'|'ingreso', clase: 'real'|'previsto',
 *   fecha, descripcion, monto, categoria_id, categoria }
 */
async function getRecientes({ limite } = {}) {
    const n = Math.min(Math.max(parseInt(limite, 10) || 15, 1), LIMITE_MAX);

    const union = TABLAS.map(t => `
        SELECT e.id, '${t.origen}' AS origen, '${t.tipo}' AS tipo, '${t.clase}' AS clase,
               e.fecha, e.descripcion, e.monto, e.categoria_id, c.nombre AS categoria, e.created_at
        FROM ${t.tabla} e JOIN categorias c ON c.id = e.categoria_id`).join('\nUNION ALL');
    const hoy = fechaLocal();
    const movimientos = await dbAll(db,
        `SELECT * FROM (${union}) WHERE fecha <= ? ORDER BY fecha DESC, created_at DESC, id DESC LIMIT ?`, [hoy, n]);
    const proximos = await dbAll(db,
        `SELECT * FROM (${union}) WHERE fecha > ? ORDER BY fecha ASC, created_at ASC, id ASC LIMIT ?`, [hoy, PROXIMOS]);
    [...movimientos, ...proximos].forEach(m => { delete m.created_at; });

    // Las partes futuras de un fraccionado no son usos: solo cuenta hasta hoy
    const desde = new Date();
    desde.setDate(desde.getDate() - DIAS_USO);
    const usoUnion = TABLAS.map(t => `SELECT categoria_id FROM ${t.tabla} WHERE fecha BETWEEN ? AND ?`).join(' UNION ALL ');
    const filasUso = await dbAll(db,
        `SELECT categoria_id, COUNT(*) AS veces FROM (${usoUnion}) GROUP BY categoria_id`,
        TABLAS.flatMap(() => [fechaLocal(desde), hoy]));
    const uso = Object.fromEntries(filasUso.map(f => [f.categoria_id, f.veces]));

    return { movimientos, proximos, uso };
}

module.exports = { getRecientes };
