/**
 * src/routes/assets.js
 * Precio actual e histórico de un ticker (Yahoo Finance / stooq).
 */
'use strict';

const express = require('express');
const yahooFinanceService = require('../services/yahooFinanceService');
const BolsaService = require('../services/BolsaService');
const logger = require('../utils/logger');

const router = express.Router();
const bolsaService = new BolsaService();

router.get('/asset-price/:ticker', async (req, res, next) => {
    try {
        const ticker = String(req.params.ticker || '').trim().toUpperCase();
        if (!ticker) return res.json({ ticker, currentPrice: null, currency: 'EUR', unavailable: true });
        try {
            const data = await yahooFinanceService.getAssetPrice(ticker);
            res.json(data);
            // Cache today's price in DB (fire-and-forget)
            if (data?.currentPrice) {
                bolsaService.cacheTodayPrice(ticker, data.currentPrice)
                    .catch(err => logger.warn(`assets: precio de ${ticker} no cacheado:`, err.message));
            }
        } catch (err) {
            res.json({ ticker, currentPrice: null, currency: 'EUR', unavailable: true });
        }
    } catch (err) { next(err); }
});

router.get('/asset-history/:ticker', async (req, res, next) => {
    try {
        const ticker = String(req.params.ticker || '').trim().toUpperCase();
        const period = String(req.query.period || '1y').trim() || '1y';
        try {
            const data = await yahooFinanceService.getHistoricalData(ticker, period);
            res.json(data);
        } catch (err) {
            res.json({ ticker, period, currency: 'EUR', data: [], unavailable: true, mensaje: err.message });
        }
    } catch (err) { next(err); }
});

module.exports = router;
