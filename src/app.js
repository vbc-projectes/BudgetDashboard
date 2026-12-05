/**
 * src/app.js — aplicación Express del modo web, sin arrancar el servidor.
 * server.js la pone a escuchar; los tests de integración la usan directamente.
 */
'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const { version: APP_VERSION } = require('../package.json');
const config = require('./config/config');
const {
    securityMiddleware,
    timeoutMiddleware,
    errorHandler,
    notFoundHandler
} = require('./middleware/index');
const routes = require('./routes/index');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');

function createApp() {
    const app = express();

    // ── Trust proxy (Nginx / Caddy / Traefik) ───────────────────────────
    if (config.TRUST_PROXY) {
        app.set('trust proxy', config.TRUST_PROXY);
    }

    // ── Body parsers ────────────────────────────────────────────────────
    app.use(express.json({ limit: config.BODY_LIMIT }));
    app.use(express.urlencoded({ extended: false, limit: config.BODY_LIMIT }));

    // ── Security / CORS / timeout ────────────────────────────────────────
    app.use(securityMiddleware);
    app.use(timeoutMiddleware);

    // ── Service worker con la versión de la app (REN-11) ─────────────────
    const swCodigo = fs.readFileSync(path.join(PUBLIC_DIR, 'sw.js'), 'utf8')
        .replace(/__APP_VERSION__/g, APP_VERSION);
    app.get('/sw.js', (req, res) => {
        res.type('application/javascript').set('Cache-Control', 'no-cache').send(swCodigo);
    });

    // ── Static frontend ──────────────────────────────────────────────────
    app.use(express.static(PUBLIC_DIR));

    // ── API routes ───────────────────────────────────────────────────────
    app.use('/', routes);

    // ── SPA fallback: serve index.html for any non-API GET ───────────────
    const API_PREFIXES = [
        '/api/', '/add/', '/update/', '/delete/', '/import/', '/sell/',
        '/widget/', '/users/', '/dashboard', '/ahorros', '/categorias',
        '/gastos', '/ingresos', '/impuestos', '/presupuestos', '/bolsa',
        '/cuenta', '/sub_huchas', '/hucha', '/backup', '/assets', '/push/',
    ];
    app.get('*', (req, res, next) => {
        if (API_PREFIXES.some(p => req.path.startsWith(p))) return next();
        res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
    });

    // ── Error handling ───────────────────────────────────────────────────
    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}

module.exports = { createApp };
