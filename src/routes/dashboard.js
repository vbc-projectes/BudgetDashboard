/**
 * src/routes/dashboard.js
 */
'use strict';

const express = require('express');
const responder = require('./responder');
const {
    getDashboardData,
    getDashboardRealData,
    getDashboardRangoFechas,
    getImpuestosMes,
    getImpuestosMesReal,
    getAhorrosMes,
    getAhorrosMesReal,
    getCategoriasPeriodo,
    getCategoriasPeriodoReal,
    getGastosCategoriaMes,
    getGastosCategoriaMesReal,
    getResumenPeriodos,
    getNetWorth,
    getPresupuestosConGasto,
    getAnomalias
} = require('../services/dashboardService');

const router = express.Router();

router.get('/dashboard', responder(() => getDashboardData()));

router.get('/dashboard-real', responder(() => getDashboardRealData()));

router.get('/dashboard-rango-fechas', responder(() => getDashboardRangoFechas()));

router.get('/impuestos-mes', responder(req => getImpuestosMes(req.query.desde, req.query.hasta)));

router.get('/impuestos-mes-real', responder(req => getImpuestosMesReal(req.query.desde, req.query.hasta)));

router.get('/ahorros-mes', responder(req => getAhorrosMes(req.query.desde, req.query.hasta, req.query.categoria_id)));

router.get('/ahorros-mes-real', responder(req => getAhorrosMesReal(req.query.desde, req.query.hasta, req.query.categoria_id)));

router.get('/categorias-periodo', responder(req => getCategoriasPeriodo(req.query.desde, req.query.hasta)));

router.get('/categorias-periodo-real', responder(req => getCategoriasPeriodoReal(req.query.desde, req.query.hasta)));

router.get('/gastos-categoria-mes', responder(req => getGastosCategoriaMes(req.query.desde, req.query.hasta)));

router.get('/gastos-categoria-mes-real', responder(req => getGastosCategoriaMesReal(req.query.desde, req.query.hasta)));

router.get('/resumen-periodos', responder(() => getResumenPeriodos()));

router.get('/dashboard/net-worth', responder(() => getNetWorth()));

router.get('/dashboard/presupuestos', responder(req => getPresupuestosConGasto(req.query.mes, req.query.desde, req.query.hasta)));

router.get('/dashboard/anomalias', responder(req => getAnomalias(parseInt(req.query.meses) || 6)));

module.exports = router;
