/**
 * src/routes/index.js
 * Central router — mounts all sub-routers and creates entity routes via factory
 */
'use strict';

const express = require('express');
const { createEntityRoutes, createRealEntityRoutes } = require('./routeFactory');
const PuntualService = require('../services/PuntualService');
const MensualService = require('../services/MensualService');

const { sessionMiddleware, requireUser } = require('../middleware/session');

const router = express.Router();

// ── Services for factory-generated routes ────────────────────────────
const gastosPuntualesService   = new PuntualService('gastos_puntuales');
const gastosMensualesService   = new MensualService('gastos_mensuales');
const ingresosPuntualesService = new PuntualService('ingresos_puntuales');
const ingresosMensualesService = new MensualService('ingresos_mensuales');
const impuestosPuntualesService = new PuntualService('impuestos_puntuales');
const impuestosMensualesService = new MensualService('impuestos_mensuales');
const gastosRealesService      = new PuntualService('gastos_reales');
const ingresosRealesService    = new PuntualService('ingresos_reales');

// ── Sesión (SEG-01, ARQ-05) ───────────────────────────────────────────
// req.user sale de la cookie firmada. Rutas públicas: usuarios (abren sesión),
// versión, salud y widget (token propio). Todo lo demás exige sesión y se
// ejecuta contra la BD de ese usuario.
router.use(sessionMiddleware);
router.use('/', require('./users'));
router.use('/', require('./widget'));

// Versión que sirve el servidor. La PWA la compara con la que tiene cacheada
// en el dispositivo: si no coinciden, el móvil está corriendo una copia vieja.
router.get('/api/version', (req, res) => {
    res.json({ version: require('../../package.json').version });
});

// ── Health / diagnostics ──────────────────────────────────────────────
// SEG-08: sin sesión solo { status }; los datos de diagnóstico del proxy
// (IP del cliente, cabeceras x-forwarded-*) solo con sesión.
router.get('/api/health', (req, res) => {
    if (!req.user) return res.json({ status: 'ok' });
    res.json({
        status: 'ok',
        protocol: req.protocol,         // 'https' if trust proxy working
        secure: req.secure,
        ip: req.ip,
        hostname: req.hostname,
        forwarded: {
            proto: req.headers['x-forwarded-proto'],
            for: req.headers['x-forwarded-for'],
            host: req.headers['x-forwarded-host'],
        },
    });
});

const data = express.Router();
router.use(data);
data.use(requireUser);

// ── Factory routes (gastos / ingresos / impuestos / reales) ──────────
data.use('/', createEntityRoutes('gasto', gastosPuntualesService, gastosMensualesService));
data.use('/', createEntityRoutes('ingreso', ingresosPuntualesService, ingresosMensualesService));
data.use('/', createEntityRoutes('impuesto', impuestosPuntualesService, impuestosMensualesService));
data.use('/', createRealEntityRoutes('gasto_real', gastosRealesService));
data.use('/', createRealEntityRoutes('ingreso_real', ingresosRealesService));

// ── Domain routes ─────────────────────────────────────────────────────
data.use('/', require('./categorias'));
data.use('/', require('./movimientos'));
data.use('/', require('./hucha'));
data.use('/', require('./cuentaRemunerada'));
data.use('/', require('./assets'));
data.use('/', require('./dashboard'));
data.use('/', require('./importacion'));
data.use('/', require('./bolsa'));
data.use('/', require('./presupuestos'));
data.use('/', require('./backup'));
data.use('/', require('./settings'));
data.use('/', require('./push'));

module.exports = router;
