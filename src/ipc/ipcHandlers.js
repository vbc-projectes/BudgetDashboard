/**
 * IPC Handlers - Maneja todas las comunicaciones entre renderer y main process
 */

const { ipcMain, BrowserWindow } = require('electron');
const db = require('../config/database');
const logger = require('../utils/logger');
const { runMigrations } = require('../database/migrationRunner');
const { fechaLocal } = require('../utils/dates');
const {
    normalizeUserName,
    listUsers,
    ensureUserFolders,
    readLastUser,
    saveLastUser,
    publicProfile,
    setUserIcon,
    hasUserPin,
    setUserPin,
    removeUserPin
} = require('../config/userManager');
const { normalizeUserIcon } = require('../utils/validation');
const { checkPin, assertProfileAccess } = require('../services/userAuth');

// Services
const PuntualService = require('../services/PuntualService');
const MensualService = require('../services/MensualService');
const HuchaService = require('../services/HuchaService');
const { importBatch } = require('../services/ImportService');
const SubHuchaService = require('../services/SubHuchaService');
const CategoriaService = require('../services/CategoriaService');
const PresupuestoService = require('../services/PresupuestoService');
const SettingsService = require('../services/SettingsService');
const CuentaRemuneradaCrudService = require('../services/CuentaRemuneradaCrudService');
const yahooFinanceService = require('../services/yahooFinanceService');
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

// Inicializar servicios
const gastosPuntualesService = new PuntualService('gastos_puntuales');
const gastosMensualesService = new MensualService('gastos_mensuales');
const ingresosPuntualesService = new PuntualService('ingresos_puntuales');
const ingresosMensualesService = new MensualService('ingresos_mensuales');
const impuestosPuntualesService = new PuntualService('impuestos_puntuales');
const impuestosMensualesService = new MensualService('impuestos_mensuales');
const huchaService = new HuchaService();
const categoriaService = new CategoriaService();
const presupuestoService = new PresupuestoService();
const settingsService = new SettingsService();
const crCrud = new CuentaRemuneradaCrudService();
    const subHuchaService = new SubHuchaService();
const gastosRealesService = new PuntualService('gastos_reales');
const ingresosRealesService = new PuntualService('ingresos_reales');

let currentUser = null;
try { currentUser = readLastUser(); } catch (_) { /* primer arranque: aún no hay usuario */ }

function getActiveUser() {
    return currentUser || readLastUser();
}

function setActiveUser(name) {
    currentUser = name;
    saveLastUser(name);
}

/**
 * Registrar todos los handlers IPC
 */
function registerIpcHandlers() {
    // Central error logging wrapper for all IPC handlers.
    // Electrons catches handler rejections and forwards them to the renderer,
    // but this ensures every error is logged with the channel name for easier debugging.
    const _origHandle = ipcMain.handle.bind(ipcMain);
    const safeHandle = (channel, fn) => _origHandle(channel, async (...args) => {
        try {
            return await fn(...args);
        } catch (err) {
            logger.error(`IPC [${channel}]:`, err.message ?? err);
            throw err;
        }
    });

    // ============= APP =============
    // Igual que GET /api/version (BUG-10).
    safeHandle('get-app-version', async () => ({ version: require('../../package.json').version }));

    // ============= WINDOW CONTROLS =============
    safeHandle('window-minimize', async (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) return { success: false };
        win.minimize();
        return { success: true };
    });

    safeHandle('window-maximize-toggle', async (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) return { success: false, isMaximized: false };

        if (win.isMaximized()) {
            win.unmaximize();
        } else {
            win.maximize();
        }

        return { success: true, isMaximized: win.isMaximized() };
    });

    safeHandle('window-close', async (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) return { success: false };
        win.close();
        return { success: true };
    });

    safeHandle('window-is-maximized', async (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        return { isMaximized: !!win && win.isMaximized() };
    });

    safeHandle('list-users', async () => {
        return { users: listUsers(), currentUser: getActiveUser() || null };
    });

    safeHandle('create-user', async (event, data) => {
        const name = normalizeUserName(data?.name);
        ensureUserFolders(name);
        logger.info(`User created: ${name}`);
        return { success: true, name };
    });

    safeHandle('get-current-user', async () => {
        return { name: getActiveUser() || null };
    });

    safeHandle('set-current-user', async (event, data) => {
        const name = normalizeUserName(data?.name);
        checkPin(name, data?.pin);
        const paths = ensureUserFolders(name);
        await db.__setDbPath(paths.dbPath);
        await runMigrations();
        setActiveUser(name);
        logger.info(`Active user: ${name}`);
        return { success: true, name };
    });

    safeHandle('get-user-profile', async (event, data) => {
        const name = normalizeUserName(data?.name);
        return { profile: publicProfile(name) };
    });

    safeHandle('set-user-icon', async (event, data) => {
        const name = normalizeUserName(data?.name);
        const icon = normalizeUserIcon(data?.icon);
        assertProfileAccess(name, { sessionUser: getActiveUser(), pin: data?.pin });
        ensureUserFolders(name);
        setUserIcon(name, icon);
        return { success: true, profile: publicProfile(name) };
    });

    safeHandle('has-user-pin', async (event, data) => {
        const name = normalizeUserName(data?.name);
        return { hasPin: hasUserPin(name) };
    });

    safeHandle('verify-user-pin', async (event, data) => {
        const name = normalizeUserName(data?.name);
        try {
            checkPin(name, data?.pin);
        } catch (err) {
            if (err.code === 'PIN_INVALID') return { success: false };
            throw err;
        }
        return { success: true };
    });

    safeHandle('set-user-pin', async (event, data) => {
        const name = normalizeUserName(data?.name);
        if (hasUserPin(name)) checkPin(name, data?.currentPin);
        setUserPin(name, String(data?.pin ?? ''));
        return { success: true };
    });

    safeHandle('remove-user-pin', async (event, data) => {
        const name = normalizeUserName(data?.name);
        checkPin(name, data?.currentPin);
        removeUserPin(name);
        return { success: true };
    });

    // ============= CATEGORIAS =============
    // Mismo servicio que routes/categorias.js (ARQ-01).
    safeHandle('get-categorias', async () => categoriaService.getAgrupadas());
    safeHandle('add-categoria', async (event, data) => categoriaService.add(data));
    safeHandle('update-categoria', async (event, data) => categoriaService.update(data));
    safeHandle('delete-categoria', async (event, data) => categoriaService.delete(data));

    // ============= GASTOS =============
    
    safeHandle('add-gasto-puntual', async (event, data) => {
        await gastosPuntualesService.add(data);
        return { success: true };
    });

    safeHandle('delete-gasto-puntual', async (event, data) => {
        await gastosPuntualesService.delete(data.id);
        return { success: true };
    });

    safeHandle('update-gasto-puntual', async (event, data) => {
        await gastosPuntualesService.update(data);
        return { success: true };
    });

    safeHandle('add-gasto-mensual', async (event, data) => {
        await gastosMensualesService.add(data);
        return { success: true };
    });

    safeHandle('delete-gasto-mensual', async (event, data) => {
        await gastosMensualesService.delete(data.id);
        return { success: true };
    });

    safeHandle('update-gasto-mensual', async (event, data) => {
        await gastosMensualesService.update(data);
        return { success: true };
    });

    // ============= INGRESOS =============
    
    safeHandle('add-ingreso-puntual', async (event, data) => {
        await ingresosPuntualesService.add(data);
        return { success: true };
    });

    safeHandle('delete-ingreso-puntual', async (event, data) => {
        await ingresosPuntualesService.delete(data.id);
        return { success: true };
    });

    safeHandle('update-ingreso-puntual', async (event, data) => {
        await ingresosPuntualesService.update(data);
        return { success: true };
    });

    safeHandle('add-ingreso-mensual', async (event, data) => {
        await ingresosMensualesService.add(data);
        return { success: true };
    });

    safeHandle('delete-ingreso-mensual', async (event, data) => {
        await ingresosMensualesService.delete(data.id);
        return { success: true };
    });

    safeHandle('update-ingreso-mensual', async (event, data) => {
        await ingresosMensualesService.update(data);
        return { success: true };
    });

    // ============= GASTOS REALES =============

    safeHandle('add-gasto-real', async (event, data) => {
        await gastosRealesService.add(data);
        return { success: true };
    });

    safeHandle('delete-gasto-real', async (event, data) => {
        await gastosRealesService.delete(data.id);
        return { success: true };
    });

    safeHandle('update-gasto-real', async (event, data) => {
        await gastosRealesService.update(data);
        return { success: true };
    });

    // ============= INGRESOS REALES =============

    safeHandle('add-ingreso-real', async (event, data) => {
        await ingresosRealesService.add(data);
        return { success: true };
    });

    safeHandle('delete-ingreso-real', async (event, data) => {
        await ingresosRealesService.delete(data.id);
        return { success: true };
    });

    safeHandle('update-ingreso-real', async (event, data) => {
        await ingresosRealesService.update(data);
        return { success: true };
    });

    // ============= IMPORT BANCO =============
    
    safeHandle('import-gastos-puntuales', async (event, data) => {
        return importBatch(gastosPuntualesService, data?.datos);
    });

    safeHandle('import-ingresos-puntuales', async (event, data) => {
        return importBatch(ingresosPuntualesService, data?.datos);
    });

    // ============= IMPORT REAL (BANCO) =============

    safeHandle('import-gastos-reales', async (event, data) => {
        return importBatch(gastosRealesService, data?.datos, { dedupTable: 'gastos_reales' });
    });

    safeHandle('import-ingresos-reales', async (event, data) => {
        return importBatch(ingresosRealesService, data?.datos, { dedupTable: 'ingresos_reales' });
    });

    // ============= IMPUESTOS =============
    
    safeHandle('add-impuesto-puntual', async (event, data) => {
        await impuestosPuntualesService.add(data);
        return { success: true };
    });

    safeHandle('delete-impuesto-puntual', async (event, data) => {
        await impuestosPuntualesService.delete(data.id);
        return { success: true };
    });

    safeHandle('update-impuesto-puntual', async (event, data) => {
        await impuestosPuntualesService.update(data);
        return { success: true };
    });

    safeHandle('add-impuesto-mensual', async (event, data) => {
        await impuestosMensualesService.add(data);
        return { success: true };
    });

    safeHandle('delete-impuesto-mensual', async (event, data) => {
        await impuestosMensualesService.delete(data.id);
        return { success: true };
    });

    safeHandle('update-impuesto-mensual', async (event, data) => {
        await impuestosMensualesService.update(data);
        return { success: true };
    });

    // ============= HUCHA =============
    
    safeHandle('get-hucha', async () => {
        return await huchaService.getAll();
    });

    safeHandle('add-hucha', async (event, data) => {
        await huchaService.add(data);
        return { success: true };
    });

    safeHandle('update-hucha', async (event, data) => {
        await huchaService.update(data);
        return { success: true };
    });

    safeHandle('delete-hucha', async (event, data) => {
        await huchaService.delete(data.id);
        return { success: true };
    });

    // ============= SUB-HUCHAS =============

    safeHandle('get-sub-huchas', async () => {
        return await subHuchaService.getAll();
    });

    safeHandle('add-sub-hucha', async (event, data) => {
        await subHuchaService.add(data);
        return { success: true };
    });

    safeHandle('update-sub-hucha', async (event, data) => {
        await subHuchaService.update(data);
        return { success: true };
    });

    safeHandle('delete-sub-hucha', async (event, data) => {
        await subHuchaService.delete(data.id);
        return { success: true };
    });

    safeHandle('get-sub-huchas-puntuales', async () => {
        return await subHuchaService.getAllPuntuales();
    });

    safeHandle('get-sub-hucha-puntuales', async (event, id) => {
        return await subHuchaService.getPuntuales(id);
    });

    safeHandle('add-sub-hucha-puntual', async (event, data) => {
        await subHuchaService.addPuntual(data);
        return { success: true };
    });

    safeHandle('delete-sub-hucha-puntual', async (event, data) => {
        await subHuchaService.deletePuntual(data.id);
        return { success: true };
    });

    safeHandle('get-sub-huchas-total', async (event, mes) => {
        const total = await subHuchaService.calcularTotalSubHuchas(mes);
        return { total };
    });

    // ============= CUENTA REMUNERADA =============
    // Mismo servicio que routes/cuentaRemunerada.js (ARQ-01).
    safeHandle('get-cuenta-remunerada', async () => crCrud.getAll());
    safeHandle('add-cuenta-remunerada', async (event, data) => crCrud.add(data));
    safeHandle('update-cuenta-remunerada', async (event, data) => crCrud.update(data));
    safeHandle('delete-cuenta-remunerada', async (event, data) => crCrud.delete(data));
    safeHandle('cuenta-remunerada-set-link', async (event, data) => crCrud.setLink(data));
    safeHandle('cr-get-saldo-hoy', async (event, data) => crCrud.getSaldoHoy(data));
    safeHandle('cr-informe-fiscal', async () => crCrud.getInformeFiscal());

    // Tablas hijas: el id del GET/POST es el de la cuenta; el del DELETE, el de la fila.
    const CR_HIJAS = [
        ['aportaciones', 'cr-get-aportaciones', 'cr-add-aportacion', 'cr-delete-aportacion'],
        ['ajustes', 'cr-get-ajustes', 'cr-add-ajuste', 'cr-delete-ajuste'],
        ['tiposInteres', 'cr-get-tipos-interes', 'cr-add-tipo-interes', 'cr-delete-tipo-interes'],
    ];
    for (const [nombre, listar, anadir, borrar] of CR_HIJAS) {
        safeHandle(listar, async (event, data) => crCrud.listar(nombre, data?.id));
        safeHandle(anadir, async (event, data) => crCrud.anadir(nombre, data?.id, data));
        safeHandle(borrar, async (event, data) => crCrud.borrar(nombre, data?.id));
    }

    // ============= PRECIOS DE MERCADO (Yahoo Finance) =============

    safeHandle('get-asset-price', async (event, ticker) => {
        const safeTicker = String(ticker || '').trim().toUpperCase();
        if (!safeTicker) {
            return { ticker: safeTicker, currentPrice: null, currency: 'EUR', unavailable: true };
        }

        try {
            return await yahooFinanceService.getAssetPrice(safeTicker);
        } catch (err) {
            logger.warn(`get-asset-price no data for ${safeTicker}: ${err.message}`);
            return { ticker: safeTicker, currentPrice: null, currency: 'EUR', unavailable: true };
        }
    });

    safeHandle('get-asset-history', async (event, ticker, period) => {
        const safeTicker = String(ticker || '').trim().toUpperCase();
        const safePeriod = String(period || '1y').trim() || '1y';
        try {
            return await yahooFinanceService.getHistoricalData(safeTicker, safePeriod);
        } catch (err) {
            logger.warn(`get-asset-history no data for ${safeTicker} (${safePeriod}): ${err.message}`);
            return {
                ticker: safeTicker,
                period: safePeriod,
                currency: 'EUR',
                data: [],
                unavailable: true,
                mensaje: err.message || 'No se pudieron obtener datos historicos'
            };
        }
    });

    // ============= DASHBOARD =============
    
    safeHandle('get-dashboard-data', async () => {
        return await getDashboardData();
    });

    safeHandle('get-dashboard-real-data', async () => {
        return await getDashboardRealData();
    });

    safeHandle('get-dashboard-rango-fechas', async () => {
        return await getDashboardRangoFechas();
    });

    safeHandle('get-impuestos-mes', async (event, params) => {
        return await getImpuestosMes(params.desde, params.hasta);
    });

    safeHandle('get-impuestos-mes-real', async (event, params) => {
        return await getImpuestosMesReal(params.desde, params.hasta);
    });

    safeHandle('get-ahorros-mes', async (event, params) => {
        return await getAhorrosMes(params.desde, params.hasta, params.categoria_id);
    });

    safeHandle('get-ahorros-mes-real', async (event, params) => {
        return await getAhorrosMesReal(params.desde, params.hasta, params.categoria_id);
    });

    safeHandle('get-categorias-periodo', async (event, params) => {
        return await getCategoriasPeriodo(params.desde, params.hasta);
    });

    safeHandle('get-categorias-periodo-real', async (event, params) => {
        return await getCategoriasPeriodoReal(params.desde, params.hasta);
    });

    safeHandle('get-gastos-categoria-mes', async (event, params) => {
        return await getGastosCategoriaMes(params.desde, params.hasta);
    });

    safeHandle('get-gastos-categoria-mes-real', async (event, params) => {
        return await getGastosCategoriaMesReal(params.desde, params.hasta);
    });

    safeHandle('get-resumen-periodos', async () => {
        return await getResumenPeriodos();
    });

    // ============= IMPORTACION BANCARIA =============
    // Misma lógica que /api/importacion/* (importFilesService).
    const importFiles = require('../services/importFilesService');

    safeHandle('import-list', async () => importFiles.listar(getActiveUser()));
    safeHandle('import-content', async (event, id) => importFiles.contenido(getActiveUser(), id));
    safeHandle('import-delete', async (event, id) => importFiles.eliminar(getActiveUser(), id));
    safeHandle('import-save', async (event, data) => importFiles.guardar(getActiveUser(), data));

    // ============= BOLSA / INVERSIONES =============

    const BolsaService = require('../services/BolsaService');
    const bolsaService = new BolsaService();

    // (Se eliminó 'bolsa-ensure-setup': solo repetía runMigrations() en cada
    // visita a Inversiones. Las migraciones ya se ejecutan al arrancar y al
    // cambiar de usuario, y en modo web ese endpoint ni siquiera existía.)

    safeHandle('bolsa-get-operaciones', async () => {
        return await bolsaService.getOperaciones();
    });

    safeHandle('bolsa-add-operacion', async (event, data) => {
        await bolsaService.addOperacion(data);
        bolsaService.refreshTickerHistory(data?.ticker) // en segundo plano
            .catch(err => logger.warn(`refreshTickerHistory [${data?.ticker}]:`, err.message ?? err));
        return { success: true };
    });

    safeHandle('bolsa-update-operacion', async (event, data) => {
        await bolsaService.updateOperacion(data);
        return { success: true };
    });

    safeHandle('bolsa-delete-operacion', async (event, id) => {
        await bolsaService.deleteOperacion(id);
        return { success: true };
    });

    safeHandle('bolsa-get-dividendos', async () => {
        return await bolsaService.getDividendos();
    });

    safeHandle('bolsa-get-posiciones', async () => {
        return await bolsaService.getPosiciones();
    });

    safeHandle('bolsa-get-resumen', async () => {
        return await bolsaService.getResumen();
    });

    safeHandle('bolsa-get-estadisticas', async () => {
        return await bolsaService.getEstadisticasOperaciones();
    });

    safeHandle('bolsa-get-ticker-history', async (event, ticker) => {
        const norm = String(ticker || '').trim().toUpperCase();
        if (!norm) throw new Error('Ticker requerido');

        return bolsaService.getTickerHistory(norm);
    });

    safeHandle('bolsa-get-cr-saldo-diario', async (event, params) => {
        return await bolsaService.getSaldoDiarioCR(params?.retencionDivPct);
    });

    safeHandle('bolsa-sync-dividendos', async () => {
        const result = await bolsaService.syncDividendosAuto(yahooFinanceService);
        return { success: true, stats: result.stats, totalAdded: result.totalAdded, totalUpdated: result.totalUpdated };
    });

    // ============= DASHBOARD EXTENSIONES =============

    safeHandle('dashboard-get-net-worth', async () => {
        return await getNetWorth();
    });

    safeHandle('dashboard-get-presupuestos', async (event, params) => {
        return await getPresupuestosConGasto(params?.mes, params?.desde, params?.hasta);
    });

    safeHandle('dashboard-get-anomalias', async (event, meses) => {
        return await getAnomalias(meses || 6);
    });

    // ============= PRESUPUESTOS =============
    // Mismo servicio que routes/presupuestos.js (ARQ-01).
    safeHandle('presupuestos-get-all', async () => presupuestoService.getAll());
    safeHandle('presupuestos-save', async (event, data) => presupuestoService.guardar(data));
    safeHandle('presupuestos-delete', async (event, id) => presupuestoService.delete(id));

    // ============= BACKUP =============

    safeHandle('backup-download', async (event) => {
        const { dialog } = require('electron');
        const fsExtra = require('fs');
        const dbPath = db.__getDbPath();
        if (!dbPath || dbPath === ':memory:') throw new Error('Backup no disponible para DB en memoria');
        const today = fechaLocal();
        const defaultName = `finanzas_backup_${today}.db`;
        const win = BrowserWindow.fromWebContents(event.sender);
        const { canceled, filePath: destPath } = await dialog.showSaveDialog(win, {
            title: 'Guardar copia de seguridad',
            defaultPath: defaultName,
            filters: [{ name: 'SQLite Database', extensions: ['db'] }]
        });
        if (canceled || !destPath) return { success: false, canceled: true };
        fsExtra.copyFileSync(dbPath, destPath);
        return { success: true, path: destPath };
    });

    // ============= AJUSTES (clave-valor por usuario) =============
    // Mismo servicio que routes/settings.js (ARQ-01).
    safeHandle('get-app-setting', async (event, key) => settingsService.get(key));
    safeHandle('set-app-setting', async (event, { key, value }) => settingsService.set(key, value));

    logger.info('IPC handlers registered');
}

module.exports = { registerIpcHandlers };
