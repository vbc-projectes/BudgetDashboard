'use strict';
/**
 * Resumen para widgets externos (Homepage, Homarr...): GET /widget/summary.
 *
 * total_hucha replica el cálculo de Inicio (periodos-resumen.js):
 *   hucha manual + saldo de la cuenta remunerada + bolsa a precio de mercado
 * (sin sub-huchas). Cada parte que falle cuenta como 0 y deja un aviso en el log.
 *
 * ARQ-01: el cálculo y el SQL vivían en routes/widget.js.
 */
const db = require('../config/database');
const { dbAll } = require('../utils/dbHelpers');
const { getAhorrosMes } = require('./dashboardService');
const CuentaRemuneradaService = require('./CuentaRemuneradaService');
const HuchaService = require('./HuchaService');
const BolsaService = require('./BolsaService');
const yahooFinanceService = require('./yahooFinanceService');
const { fechaLocal, mesLocal } = require('../utils/dates');
const logger = require('../utils/logger');

const DIAS_POR_DEFECTO = 60;
const DIAS_MAX = 366;
const MAX_PROXIMOS = 10;

const round2 = v => Math.round((v || 0) * 100) / 100;

/** Ventana de próximos gastos: ?dias entero entre 1 y 366 (60 si falta o no es válido). */
function diasVentana(dias) {
    const n = parseInt(dias, 10);
    return Number.isFinite(n) && n > 0 ? Math.min(n, DIAS_MAX) : DIAS_POR_DEFECTO;
}

/** Valor de una parte del resumen, o 0 si falla. */
async function parte(nombre, fn) {
    try { return (await fn()) || 0; } catch (err) {
        logger.warn(`widget: ${nombre} no disponible:`, err.message);
        return 0;
    }
}

async function getMes(mesActual) {
    try {
        const meses = await getAhorrosMes(`${mesActual}-01`, `${mesActual}-31`);
        const m = meses.find(x => x.mes === mesActual) || {};
        return { saldo_mes: round2(m.ahorros), gasto_mes: round2(m.total_gastos), ingreso_mes: round2(m.total_ingreso) };
    } catch (err) {
        logger.warn('widget: saldo del mes no disponible:', err.message);
        return { saldo_mes: 0, gasto_mes: 0, ingreso_mes: 0 };
    }
}

async function getProximosGastos(hoy, dias) {
    const fin = new Date(hoy);
    fin.setDate(fin.getDate() + dias);
    const filas = await dbAll(db, `
        SELECT gp.descripcion, gp.monto, gp.fecha, COALESCE(c.nombre, '') AS categoria
        FROM gastos_puntuales gp
        LEFT JOIN categorias c ON gp.categoria_id = c.id
        WHERE gp.fecha >= ? AND gp.fecha <= ?
        ORDER BY gp.fecha ASC
        LIMIT ${MAX_PROXIMOS}
    `, [fechaLocal(hoy), fechaLocal(fin)]);
    return filas.map(g => ({
        descripcion: g.descripcion || '',
        monto: round2(g.monto),
        fecha: g.fecha,
        categoria: g.categoria,
        dias: Math.round((new Date(g.fecha + 'T00:00:00') - hoy) / 86400000)
    }));
}

/**
 * @param {{dias?: string|number}} [opciones] ventana de próximos gastos
 * @param {Date} [hoy]
 */
async function getResumen({ dias } = {}, hoy = new Date()) {
    const mesActual = mesLocal(hoy);

    const [mes, hucha_principal, hucha_cr, hucha_bolsa, proximos_gastos] = await Promise.all([
        getMes(mesActual),
        parte('hucha manual', async () =>
            (await new HuchaService().getAll()).reduce((s, r) => s + (parseFloat(r.cantidad) || 0), 0)),
        parte('saldo de la cuenta remunerada', async () =>
            parseFloat((await new CuentaRemuneradaService().getSaldoHoy())?.saldo)),
        // BUG-06: a precio de mercado, con el coste si no hay precio.
        parte('valor de la bolsa', () => new BolsaService().getValorMercado(yahooFinanceService)),
        getProximosGastos(hoy, diasVentana(dias))
    ]);

    return {
        periodo: mesActual,
        generado: hoy.toISOString(),
        ...mes,
        total_hucha: round2(hucha_principal + hucha_cr + hucha_bolsa),
        hucha_principal: round2(hucha_principal),
        hucha_cr: round2(hucha_cr),
        hucha_bolsa: round2(hucha_bolsa),
        total_proximos: round2(proximos_gastos.reduce((s, g) => s + g.monto, 0)),
        proximos_gastos
    };
}

module.exports = { getResumen, diasVentana };
