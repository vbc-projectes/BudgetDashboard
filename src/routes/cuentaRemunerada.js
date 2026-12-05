/**
 * src/routes/cuentaRemunerada.js — adaptador HTTP de CuentaRemuneradaCrudService.
 */
'use strict';

const express = require('express');
const CuentaRemuneradaCrudService = require('../services/CuentaRemuneradaCrudService');

const router = express.Router();
const cr = new CuentaRemuneradaCrudService();

/** Envuelve una llamada al servicio: responde con su resultado o pasa el error. */
const responder = fn => async (req, res, next) => {
    try { res.json(await fn(req)); } catch (err) { next(err); }
};

router.get('/cuenta_remunerada', responder(() => cr.getAll()));
router.post('/add/cuenta_remunerada', responder(req => cr.add(req.body)));
router.post('/update/cuenta_remunerada', responder(req => cr.update(req.body)));
router.post('/delete/cuenta_remunerada', responder(req => cr.delete(req.body)));
// Vincular/desvincular la cuenta de la cartera de bolsa (transacción atómica)
router.post('/cuenta_remunerada/set-link', responder(req => cr.setLink(req.body)));

// Saldo a una fecha. ?retencionDivPct=0..100  ?fecha=YYYY-MM-DD (por defecto hoy)
router.get('/cuenta-remunerada/saldo-hoy', responder(req => cr.getSaldoHoy(req.query)));
router.get('/cuenta-remunerada/:id/informe-fiscal', responder(() => cr.getInformeFiscal()));

// Tablas hijas: aportaciones variables, ajustes manuales de saldo y tipos de interés.
const SEGMENTOS = { aportaciones: 'aportaciones', ajustes: 'ajustes', tiposInteres: 'tipos-interes' };
for (const [nombre, segmento] of Object.entries(SEGMENTOS)) {
    router.get(`/cuenta-remunerada/:id/${segmento}`, responder(req => cr.listar(nombre, req.params.id)));
    router.post(`/cuenta-remunerada/:id/${segmento}`, responder(req => cr.anadir(nombre, req.params.id, req.body)));
    router.delete(`/cuenta-remunerada/${segmento}/:hijoId`, responder(req => cr.borrar(nombre, req.params.hijoId)));
}

module.exports = router;
