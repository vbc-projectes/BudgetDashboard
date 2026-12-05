'use strict';
/**
 * Agregados del panel e Inicio, presupuestos y ajustes clave-valor.
 * Equivale a routes/dashboard.js, presupuestos.js y settings.js.
 */
const d = require('../../services/dashboardService');
const PresupuestoService = require('../../services/PresupuestoService');
const SettingsService = require('../../services/SettingsService');

module.exports = function registrar({ handle }) {
    handle('get-dashboard-data', async () => d.getDashboardData());
    handle('get-dashboard-real-data', async () => d.getDashboardRealData());
    handle('get-dashboard-rango-fechas', async () => d.getDashboardRangoFechas());
    handle('get-resumen-periodos', async () => d.getResumenPeriodos());

    // Rango { desde, hasta } (y categoria_id en ahorros)
    handle('get-impuestos-mes', async (event, p) => d.getImpuestosMes(p.desde, p.hasta));
    handle('get-impuestos-mes-real', async (event, p) => d.getImpuestosMesReal(p.desde, p.hasta));
    handle('get-ahorros-mes', async (event, p) => d.getAhorrosMes(p.desde, p.hasta, p.categoria_id));
    handle('get-ahorros-mes-real', async (event, p) => d.getAhorrosMesReal(p.desde, p.hasta, p.categoria_id));
    handle('get-categorias-periodo', async (event, p) => d.getCategoriasPeriodo(p.desde, p.hasta));
    handle('get-categorias-periodo-real', async (event, p) => d.getCategoriasPeriodoReal(p.desde, p.hasta));
    handle('get-gastos-categoria-mes', async (event, p) => d.getGastosCategoriaMes(p.desde, p.hasta));
    handle('get-gastos-categoria-mes-real', async (event, p) => d.getGastosCategoriaMesReal(p.desde, p.hasta));

    handle('dashboard-get-net-worth', async () => d.getNetWorth());
    handle('dashboard-get-presupuestos', async (event, p) => d.getPresupuestosConGasto(p?.mes, p?.desde, p?.hasta));
    handle('dashboard-get-anomalias', async (event, meses) => d.getAnomalias(meses || 6));

    // Mismo servicio que routes/presupuestos.js (ARQ-01).
    const presupuestos = new PresupuestoService();
    handle('presupuestos-get-all', async () => presupuestos.getAll());
    handle('presupuestos-save', async (event, data) => presupuestos.guardar(data));
    handle('presupuestos-delete', async (event, id) => presupuestos.delete(id));

    // Mismo servicio que routes/settings.js (ARQ-01).
    const settings = new SettingsService();
    handle('get-app-setting', async (event, key) => settings.get(key));
    handle('set-app-setting', async (event, { key, value }) => settings.set(key, value));
};
