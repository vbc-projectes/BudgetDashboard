/**
 * src/routes/categorias.js — adaptador HTTP de CategoriaService.
 */
'use strict';

const express = require('express');
const CategoriaService = require('../services/CategoriaService');
const responder = require('./responder');

const router = express.Router();
const categorias = new CategoriaService();

router.get('/categorias', responder(() => categorias.getAgrupadas()));
router.post('/add/categoria', responder(req => categorias.add(req.body)));
router.post('/update/categoria', responder(req => categorias.update(req.body)));
router.post('/delete/categoria', responder(req => categorias.delete(req.body)));

module.exports = router;
