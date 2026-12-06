/**
 * src/routes/hucha.js
 */
'use strict';

const express = require('express');
const responder = require('./responder');
const HuchaService = require('../services/HuchaService');
const SubHuchaService = require('../services/SubHuchaService');
const huchaResumen = require('../services/huchaResumenService');

const router = express.Router();
const huchaService = new HuchaService();
const subHuchaService = new SubHuchaService();

// ── Hucha ──────────────────────────────────────────────────────────
router.get('/hucha', responder(() => huchaService.getAll()));

// ARQ-06: total de la hucha y saldo de las sub-huchas, calculados aquí y no en la UI.
router.get('/hucha/resumen', responder(req => huchaResumen.getResumen(req.query)));

router.post('/add/hucha', async (req, res, next) => {
    try { await huchaService.add(req.body); res.json({ success: true }); } catch (err) { next(err); }
});

router.post('/update/hucha', async (req, res, next) => {
    try { await huchaService.update(req.body); res.json({ success: true }); } catch (err) { next(err); }
});

router.post('/delete/hucha', async (req, res, next) => {
    try { await huchaService.delete(req.body.id); res.json({ success: true }); } catch (err) { next(err); }
});

// ── Sub-Huchas ─────────────────────────────────────────────────────
router.get('/sub_huchas', responder(req => subHuchaService.getAllConSaldo(req.query.mes)));

router.post('/add/sub_hucha', async (req, res, next) => {
    try { await subHuchaService.add(req.body); res.json({ success: true }); } catch (err) { next(err); }
});

router.post('/update/sub_hucha', async (req, res, next) => {
    try { await subHuchaService.update(req.body); res.json({ success: true }); } catch (err) { next(err); }
});

router.post('/delete/sub_hucha', async (req, res, next) => {
    try { await subHuchaService.delete(req.body.id); res.json({ success: true }); } catch (err) { next(err); }
});

// REN-03: todas las aportaciones de una vez (antes una petición por sub-hucha).
router.get('/sub_huchas/puntuales', responder(() => subHuchaService.getAllPuntuales()));

router.get('/sub_huchas/:id/puntuales', responder(req => subHuchaService.getPuntuales(Number(req.params.id))));

router.post('/add/sub_hucha_puntual', async (req, res, next) => {
    try { await subHuchaService.addPuntual(req.body); res.json({ success: true }); } catch (err) { next(err); }
});

router.post('/delete/sub_hucha_puntual', async (req, res, next) => {
    try { await subHuchaService.deletePuntual(req.body.id); res.json({ success: true }); } catch (err) { next(err); }
});

module.exports = router;
