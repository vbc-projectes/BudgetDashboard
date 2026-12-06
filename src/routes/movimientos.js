/**
 * src/routes/movimientos.js — últimos movimientos apuntados (versión móvil).
 */
'use strict';

const express = require('express');
const { getRecientes } = require('../services/movimientosRecientesService');
const responder = require('./responder');

const router = express.Router();

router.get('/movimientos/recientes', responder(req => getRecientes({ limite: req.query.limite })));

module.exports = router;
