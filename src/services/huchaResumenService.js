'use strict';
/**
 * Total de la hucha y saldo de las sub-huchas (ARQ-06 / ARQ-07): GET /hucha/resumen.
 *
 * Una sola cuenta para Inicio, la pestaña Hucha y el widget; antes la hacían
 * por su lado periodos-resumen.js, hucha.core.js, hucha.subhuchas.js y
 * widgetService.js.
 *
 *   total = hucha manual + saldo de la cuenta remunerada + bolsa a precio de mercado
 *
 * Las sub-huchas van aparte, sin sumar al total: reparten el ahorro en sobres.
 * Cada parte que falle cuenta como 0 y deja un aviso en el log.
 */
const HuchaService = require('./HuchaService');
const SubHuchaService = require('./SubHuchaService');
const CuentaRemuneradaCrudService = require('./CuentaRemuneradaCrudService');
const BolsaService = require('./BolsaService');
const yahooFinanceService = require('./yahooFinanceService');
const { mesLocal } = require('../utils/dates');
const logger = require('../utils/logger');

const MES_RE = /^\d{4}-\d{2}$/;
const round2 = v => Math.round((Number(v) || 0) * 100) / 100;

async function parte(nombre, fn, porDefecto = 0) {
    try { return (await fn()) ?? porDefecto; } catch (err) {
        logger.warn(`hucha: ${nombre} no disponible:`, err.message);
        return porDefecto;
    }
}

/**
 * @param {Object} [opciones]
 * @param {string} [opciones.mes]             YYYY-MM al que se calculan las sub-huchas (por defecto, el actual)
 * @param {string} [opciones.fecha]           YYYY-MM-DD hasta la que se proyecta la cuenta remunerada (por defecto, hoy)
 * @param {number|string} [opciones.retencionDivPct] % de retención de los dividendos que entran en la cuenta
 * @returns {Promise<{manual:number, cuenta_remunerada:{cuenta:Object|null, saldo:number},
 *   bolsa:number, total:number, sub_huchas:Array}>}
 */
async function getResumen({ mes, fecha, retencionDivPct } = {}) {
    const mesRef = MES_RE.test(mes || '') ? mes : mesLocal(new Date());

    const [manual, cr, bolsa, subHuchas] = await Promise.all([
        parte('hucha manual', async () =>
            (await new HuchaService().getAll()).reduce((s, r) => s + (parseFloat(r.cantidad) || 0), 0)),
        parte('saldo de la cuenta remunerada', () =>
            new CuentaRemuneradaCrudService().getSaldoHoy({ retencionDivPct, fecha }), null),
        // BUG-06: a precio de mercado, con el coste si no hay precio.
        parte('valor de la bolsa', () => new BolsaService().getValorMercado(yahooFinanceService)),
        parte('sub-huchas', () => new SubHuchaService().getAllConSaldo(mesRef), [])
    ]);

    const saldoCR = round2(cr?.saldo);
    return {
        manual: round2(manual),
        cuenta_remunerada: { cuenta: cr?.cuenta || null, saldo: saldoCR },
        bolsa: round2(bolsa),
        total: round2(manual + saldoCR + bolsa),
        sub_huchas: subHuchas
    };
}

module.exports = { getResumen };
