/**
 * src/routes/bolsa.js
 * Rutas para operaciones de bolsa, dividendos, cartera e histórico de tickers
 */
'use strict';

const express = require('express');
const responder = require('./responder');
const BolsaService = require('../services/BolsaService');
const yahooFinanceService = require('../services/yahooFinanceService');
const logger = require('../utils/logger');

const router = express.Router();
const bolsaService = new BolsaService();

// ── Operaciones ────────────────────────────────────────────────────────
router.get('/bolsa/operaciones', responder(() => bolsaService.getOperaciones()));

router.post('/bolsa/operaciones', async (req, res, next) => {
    try {
        await bolsaService.addOperacion(req.body);
        res.json({ success: true });
        bolsaService.refreshTickerHistory(req.body.ticker) // en segundo plano
            .catch(err => logger.warn(`refreshTickerHistory [${req.body.ticker}]:`, err.message ?? err));
    } catch (err) { next(err); }
});

router.put('/bolsa/operaciones/:id', async (req, res, next) => {
    try { await bolsaService.updateOperacion({ ...req.body, id: req.params.id }); res.json({ success: true }); } catch (err) { next(err); }
});

router.delete('/bolsa/operaciones/:id', async (req, res, next) => {
    try { await bolsaService.deleteOperacion(req.params.id); res.json({ success: true }); } catch (err) { next(err); }
});

// ── Dividendos ─────────────────────────────────────────────────────────
router.get('/bolsa/dividendos', responder(() => bolsaService.getDividendos()));

router.post('/bolsa/dividendos', async (req, res, next) => {
    try { await bolsaService.addDividendo(req.body); res.json({ success: true }); } catch (err) { next(err); }
});

router.put('/bolsa/dividendos/:id', async (req, res, next) => {
    try { await bolsaService.updateDividendo({ ...req.body, id: req.params.id }); res.json({ success: true }); } catch (err) { next(err); }
});

router.delete('/bolsa/dividendos/:id', async (req, res, next) => {
    try { await bolsaService.deleteDividendo(req.params.id); res.json({ success: true }); } catch (err) { next(err); }
});

// Auto-sync dividends from Yahoo Finance for all active positions
router.post('/bolsa/sync-dividendos', async (req, res, next) => {
    try {
        const result = await bolsaService.syncDividendosAuto(yahooFinanceService);
        res.json({ success: true, stats: result.stats, totalAdded: result.totalAdded, totalUpdated: result.totalUpdated });
    } catch (err) { next(err); }
});

// ── Posiciones y resumen ───────────────────────────────────────────────
router.get('/bolsa/posiciones', responder(() => bolsaService.getPosiciones()));

router.get('/bolsa/resumen', responder(() => bolsaService.getResumen()));

router.get('/bolsa/estadisticas', responder(() => bolsaService.getEstadisticasOperaciones()));

// ── Cuenta Remunerada — saldo diario vinculado a bolsa ──────────────────
router.get('/bolsa/cuenta-remunerada/saldo-diario', responder(req => bolsaService.getSaldoDiarioCR(req.query.retencionDivPct)));

// ── Ticker history (DB-cached) ─────────────────────────────────────────
// Returns cached history for a ticker. Fetches from Yahoo if stale/missing.
router.get('/bolsa/ticker-history/:ticker', async (req, res, next) => {
    try {
        const ticker = String(req.params.ticker || '').trim().toUpperCase();
        if (!ticker) return res.status(400).json({ error: 'Ticker requerido' });
        // Must start with a letter and contain only letters, digits, dots and hyphens
        if (!/^[A-Z][A-Z0-9.-]{0,19}$/.test(ticker)) return res.status(400).json({ error: 'Ticker inválido' });

        res.json(await bolsaService.getTickerHistory(ticker));
    } catch (err) { next(err); }
});

module.exports = router;
