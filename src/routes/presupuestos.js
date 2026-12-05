/**
 * src/routes/presupuestos.js — adaptador HTTP de PresupuestoService.
 */
'use strict';

const express = require('express');
const PresupuestoService = require('../services/PresupuestoService');

const router = express.Router();
const presupuestos = new PresupuestoService();

router.get('/presupuestos', async (req, res, next) => {
    try { res.json(await presupuestos.getAll()); } catch (err) { next(err); }
});

router.post('/presupuestos', async (req, res, next) => {
    try { res.json(await presupuestos.guardar(req.body)); } catch (err) { next(err); }
});

router.put('/presupuestos/:id', async (req, res, next) => {
    try { res.json(await presupuestos.actualizarLimite(req.params.id, req.body)); } catch (err) { next(err); }
});

router.delete('/presupuestos/:id', async (req, res, next) => {
    try { res.json(await presupuestos.delete(req.params.id)); } catch (err) { next(err); }
});

module.exports = router;
