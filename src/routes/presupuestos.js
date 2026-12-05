/**
 * src/routes/presupuestos.js — adaptador HTTP de PresupuestoService.
 */
'use strict';

const express = require('express');
const PresupuestoService = require('../services/PresupuestoService');
const responder = require('./responder');

const router = express.Router();
const presupuestos = new PresupuestoService();

router.get('/presupuestos', responder(() => presupuestos.getAll()));
router.post('/presupuestos', responder(req => presupuestos.guardar(req.body)));
router.put('/presupuestos/:id', responder(req => presupuestos.actualizarLimite(req.params.id, req.body)));
router.delete('/presupuestos/:id', responder(req => presupuestos.delete(req.params.id)));

module.exports = router;
