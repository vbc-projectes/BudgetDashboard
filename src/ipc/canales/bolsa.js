'use strict';
/**
 * Inversiones: operaciones, dividendos, posiciones y precios de mercado.
 * Equivale a routes/bolsa.js.
 */
const BolsaService = require('../../services/BolsaService');
const yahooFinanceService = require('../../services/yahooFinanceService');
const logger = require('../../utils/logger');

const normalizarTicker = t => String(t || '').trim().toUpperCase();

module.exports = function registrar({ handle }) {
    // ── Precios de mercado (Yahoo Finance): nunca fallan, marcan unavailable ──
    handle('get-asset-price', async (event, ticker) => {
        const safeTicker = normalizarTicker(ticker);
        const sinDato = { ticker: safeTicker, currentPrice: null, currency: 'EUR', unavailable: true };
        if (!safeTicker) return sinDato;
        try {
            return await yahooFinanceService.getAssetPrice(safeTicker);
        } catch (err) {
            logger.warn(`get-asset-price no data for ${safeTicker}: ${err.message}`);
            return sinDato;
        }
    });

    handle('get-asset-history', async (event, ticker, period) => {
        const safeTicker = normalizarTicker(ticker);
        const safePeriod = String(period || '1y').trim() || '1y';
        try {
            return await yahooFinanceService.getHistoricalData(safeTicker, safePeriod);
        } catch (err) {
            logger.warn(`get-asset-history no data for ${safeTicker} (${safePeriod}): ${err.message}`);
            return {
                ticker: safeTicker,
                period: safePeriod,
                currency: 'EUR',
                data: [],
                unavailable: true,
                mensaje: err.message || 'No se pudieron obtener datos historicos'
            };
        }
    });

    // ── Cartera ──
    const bolsa = new BolsaService();

    handle('bolsa-get-operaciones', async () => bolsa.getOperaciones());

    handle('bolsa-add-operacion', async (event, data) => {
        await bolsa.addOperacion(data);
        bolsa.refreshTickerHistory(data?.ticker) // en segundo plano
            .catch(err => logger.warn(`refreshTickerHistory [${data?.ticker}]:`, err.message ?? err));
        return { success: true };
    });

    handle('bolsa-update-operacion', async (event, data) => { await bolsa.updateOperacion(data); return { success: true }; });
    handle('bolsa-delete-operacion', async (event, id) => { await bolsa.deleteOperacion(id); return { success: true }; });
    handle('bolsa-get-dividendos', async () => bolsa.getDividendos());
    handle('bolsa-get-posiciones', async () => bolsa.getPosiciones());
    handle('bolsa-get-resumen', async () => bolsa.getResumen());
    handle('bolsa-get-estadisticas', async () => bolsa.getEstadisticasOperaciones());

    handle('bolsa-get-ticker-history', async (event, ticker) => {
        const norm = normalizarTicker(ticker);
        if (!norm) throw new Error('Ticker requerido');
        return bolsa.getTickerHistory(norm);
    });

    handle('bolsa-get-cr-saldo-diario', async (event, params) => bolsa.getSaldoDiarioCR(params?.retencionDivPct));

    handle('bolsa-sync-dividendos', async () => {
        const result = await bolsa.syncDividendosAuto(yahooFinanceService);
        return { success: true, stats: result.stats, totalAdded: result.totalAdded, totalUpdated: result.totalUpdated };
    });
};
