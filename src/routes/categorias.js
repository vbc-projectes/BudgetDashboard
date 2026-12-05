/**
 * src/routes/categorias.js — adaptador HTTP de CategoriaService.
 */
'use strict';

const express = require('express');
const CategoriaService = require('../services/CategoriaService');

const router = express.Router();
const categorias = new CategoriaService();

router.get('/categorias', async (req, res, next) => {
    try { res.json(await categorias.getAgrupadas()); } catch (err) { next(err); }
});

router.post('/add/categoria', async (req, res, next) => {
    try { res.json(await categorias.add(req.body)); } catch (err) { next(err); }
});

router.post('/update/categoria', async (req, res, next) => {
    try { res.json(await categorias.update(req.body)); } catch (err) { next(err); }
});

router.post('/delete/categoria', async (req, res, next) => {
    try { res.json(await categorias.delete(req.body)); } catch (err) { next(err); }
});

module.exports = router;
