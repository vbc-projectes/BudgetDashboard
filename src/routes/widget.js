/**
 * GET /widget/summary — adaptador HTTP de widgetService.
 * Endpoint para widgets externos (Homepage, Homarr, etc.).
 *
 * Acceso: WIDGET_TOKEN (?token=<valor> o Authorization: Bearer <valor>) o una
 * sesión web.
 */
'use strict';

const express = require('express');
const { getResumen } = require('../services/widgetService');
const { requireUser } = require('../middleware/session');
const config = require('../config/config');
const responder = require('./responder');

const router = express.Router();

// ── Acceso: WIDGET_TOKEN o sesión web (SEG-01) ───────────────────────────────
// Con token, el widget lee la BD del último usuario elegido. Sin token
// configurado ya no es público: hace falta una sesión del navegador.
function checkToken(req, res, next) {
    const required = config.WIDGET_TOKEN;
    const fromQuery  = req.query.token;
    const fromHeader = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (required && (fromQuery === required || fromHeader === required)) return next();
    if (req.user) return requireUser(req, res, next);
    res.status(401).json({ error: required ? 'Unauthorized' : 'Define WIDGET_TOKEN para usar el widget sin sesión' });
}

router.get('/widget/summary', checkToken, responder(req => getResumen({ dias: req.query.dias })));

module.exports = router;
