/**
 * API Adapter - Proporciona una interfaz compatible con fetch para usar IPC
 * Este adaptador permite mantener el código del frontend casi sin cambios
 * En modo web (sin Electron) delega directamente al fetch del navegador.
 */

// Guardar el fetch original
const originalFetch = window.fetch;

/** Una escritura propia invalida los datos compartidos (datosCompartidos.js). */
function avisarSiEscritura(url, method) {
    if (typeof url !== 'string' || !url.startsWith('/')) return;
    if (!method || String(method).toUpperCase() === 'GET') return;
    window.dispatchEvent(new CustomEvent('dbe:data-changed', { detail: { url, method } }));
}

// ── Web mode: no Electron available — use real fetch directly ─────────
if (typeof window.electronAPI === 'undefined') {
    window.API = {
        async fetch(url, opts) {
            const res = await originalFetch(url, opts);
            avisarSiEscritura(url, opts?.method);
            // Sin sesión (o caducada): avisar para volver al selector de usuario (SEG-01).
            if (res.status === 401 && typeof url === 'string' && url.startsWith('/')) {
                window.dispatchEvent(new CustomEvent('dbe:auth-required'));
            }
            return res;
        }
    };
    window.fetch = window.API.fetch.bind(window.API);
    console.debug('✅ API Adapter cargado — modo web (fetch nativo)');
} else {
// ── Electron mode: route API calls through IPC ────────────────────────

// ── Contrato del frontend (ARQ-02) ─────────────────────────────────
// Una fila por ruta: [método, ruta con la forma de Express, llamada a la API
// de preload.js]. tests/apiParidad.test.js comprueba que cada fila existe en
// Express con el mismo método y que su función la expone preload.js.
// La llamada recibe (api, { body, query, params }).
const rango = q => ({ desde: q.get('desde'), hasta: q.get('hasta') });
const id = p => Number(p.id);
const hijo = p => ({ id: Number(p.hijoId) });
const crud = (ruta, nombre) => [
    ['POST', `/add/${ruta}`,    (api, { body }) => api[`add${nombre}`](body)],
    ['POST', `/update/${ruta}`, (api, { body }) => api[`update${nombre}`](body)],
    ['POST', `/delete/${ruta}`, (api, { body }) => api[`delete${nombre}`](body)],
];

const RUTAS = [
    // Categorías
    ['GET', '/categorias', api => api.getCategorias()],
    ...crud('categoria', 'Categoria'),
    // Movimientos
    ...crud('gasto_puntual', 'GastoPuntual'),
    ...crud('gasto_real', 'GastoReal'),
    ...crud('gasto_mensual', 'GastoMensual'),
    ...crud('ingreso_puntual', 'IngresoPuntual'),
    ...crud('ingreso_real', 'IngresoReal'),
    ...crud('ingreso_mensual', 'IngresoMensual'),
    ...crud('impuesto_puntual', 'ImpuestoPuntual'),
    ...crud('impuesto_mensual', 'ImpuestoMensual'),
    // Importación de movimientos
    ['POST', '/import/gasto_puntual',   (api, { body }) => api.importGastosPuntuales(body)],
    ['POST', '/import/ingreso_puntual', (api, { body }) => api.importIngresosPuntuales(body)],
    ['POST', '/import/gasto_real',      (api, { body }) => api.importGastosReales(body)],
    ['POST', '/import/ingreso_real',    (api, { body }) => api.importIngresosReales(body)],
    // Hucha y sub-huchas
    ['GET', '/hucha', api => api.getHucha()],
    ...crud('hucha', 'Hucha'),
    ['GET', '/sub_huchas', api => api.getSubHuchas()],
    ['GET', '/sub_huchas/puntuales', api => api.getSubHuchasPuntuales()],
    ['GET', '/sub_huchas/total', (api, { query }) => api.getSubHuchasTotal(query.get('mes'))],
    ['GET', '/sub_huchas/:id/puntuales', (api, { params }) => api.getSubHuchaPuntuales(id(params))],
    ...crud('sub_hucha', 'SubHucha'),
    ['POST', '/add/sub_hucha_puntual',    (api, { body }) => api.addSubHuchaPuntual(body)],
    ['POST', '/delete/sub_hucha_puntual', (api, { body }) => api.deleteSubHuchaPuntual(body)],
    // Cuenta remunerada
    ['GET', '/cuenta_remunerada', api => api.getCuentaRemunerada()],
    ...crud('cuenta_remunerada', 'CuentaRemunerada'),
    ['POST', '/cuenta_remunerada/set-link', (api, { body }) => api.setCuentaRemuneradaLink(body)],
    ['GET', '/cuenta-remunerada/saldo-hoy', (api, { query }) => api.getCRSaldoHoy({ retencionDivPct: query.get('retencionDivPct'), fecha: query.get('fecha') })],
    ['GET', '/cuenta-remunerada/:id/informe-fiscal', (api, { params }) => api.crInformeFiscal({ id: id(params) })],
    ['GET',    '/cuenta-remunerada/:id/aportaciones',   (api, { params }) => api.getCRAportaciones({ id: id(params) })],
    ['POST',   '/cuenta-remunerada/:id/aportaciones',   (api, { params, body }) => api.addCRAportacion({ id: id(params), ...body })],
    ['DELETE', '/cuenta-remunerada/aportaciones/:hijoId', (api, { params }) => api.deleteCRAportacion(hijo(params))],
    ['GET',    '/cuenta-remunerada/:id/ajustes',        (api, { params }) => api.getCRAjustes({ id: id(params) })],
    ['POST',   '/cuenta-remunerada/:id/ajustes',        (api, { params, body }) => api.addCRAjuste({ id: id(params), ...body })],
    ['DELETE', '/cuenta-remunerada/ajustes/:hijoId',    (api, { params }) => api.deleteCRAjuste(hijo(params))],
    ['GET',    '/cuenta-remunerada/:id/tipos-interes',  (api, { params }) => api.crGetTiposInteres({ id: id(params) })],
    ['POST',   '/cuenta-remunerada/:id/tipos-interes',  (api, { params, body }) => api.crAddTipoInteres({ id: id(params), ...body })],
    ['DELETE', '/cuenta-remunerada/tipos-interes/:hijoId', (api, { params }) => api.crDeleteTipoInteres(hijo(params))],
    // Dashboard
    ['GET', '/dashboard', api => api.getDashboard()],
    ['GET', '/dashboard-real', api => api.getDashboardReal()],
    ['GET', '/dashboard-rango-fechas', api => api.getDashboardRangoFechas()],
    ['GET', '/resumen-periodos', api => api.getResumenPeriodos()],
    ['GET', '/impuestos-mes', (api, { query }) => api.getImpuestosMes(rango(query))],
    ['GET', '/impuestos-mes-real', (api, { query }) => api.getImpuestosMesReal(rango(query))],
    ['GET', '/ahorros-mes', (api, { query }) => api.getAhorrosMes({ ...rango(query), categoria_id: query.get('categoria_id') })],
    ['GET', '/ahorros-mes-real', (api, { query }) => api.getAhorrosMesReal({ ...rango(query), categoria_id: query.get('categoria_id') })],
    ['GET', '/categorias-periodo', (api, { query }) => api.getCategoriasPeriodo(rango(query))],
    ['GET', '/categorias-periodo-real', (api, { query }) => api.getCategoriasPeriodoReal(rango(query))],
    ['GET', '/gastos-categoria-mes', (api, { query }) => api.getGastosCategoriaMes(rango(query))],
    ['GET', '/gastos-categoria-mes-real', (api, { query }) => api.getGastosCategoriaMesReal(rango(query))],
    ['GET', '/dashboard/net-worth', api => api.getDashboardNetWorth()],
    ['GET', '/dashboard/presupuestos', (api, { query }) => api.getDashboardPresupuestos({ mes: query.get('mes'), ...rango(query) })],
    ['GET', '/dashboard/anomalias', (api, { query }) => api.getDashboardAnomalias(query.get('meses') ? parseInt(query.get('meses')) : 6)],
    // Importación bancaria (extractos guardados)
    ['GET', '/api/importacion/listar', api => api.importList()],
    ['POST', '/api/importacion/guardar', (api, { body }) => api.importSave(body)],
    ['GET', '/api/importacion/contenido/:id', (api, { params }) => api.importContent(params.id)],
    ['DELETE', '/api/importacion/eliminar/:id', (api, { params }) => api.importDelete(params.id)],
    // Usuarios
    ['GET', '/users', api => api.listUsers()],
    ['GET', '/users/current', api => api.getCurrentUser()],
    ['POST', '/users/create', (api, { body }) => api.createUser(body)],
    ['POST', '/users/select', (api, { body }) => api.setCurrentUser(body)],
    ['GET', '/users/profile', (api, { query }) => api.getUserProfile({ name: query.get('name') })],
    ['POST', '/users/icon', (api, { body }) => api.setUserIcon(body)],
    ['POST', '/users/verify-pin', (api, { body }) => api.verifyUserPin(body)],
    ['POST', '/users/set-pin', (api, { body }) => api.setUserPin(body)],
    ['POST', '/users/remove-pin', (api, { body }) => api.removeUserPin(body)],
    // Bolsa / inversiones
    ['GET', '/asset-price/:ticker', (api, { params }) => api.getAssetPrice(params.ticker)],
    ['GET', '/asset-history/:ticker', (api, { params, query }) => api.getAssetHistory(params.ticker, query.get('period') || '1y')],
    ['GET', '/bolsa/operaciones', api => api.bolsaGetOperaciones()],
    ['POST', '/bolsa/operaciones', (api, { body }) => api.bolsaAddOperacion(body)],
    ['PUT', '/bolsa/operaciones/:id', (api, { params, body }) => api.bolsaUpdateOperacion({ ...body, id: id(params) })],
    ['DELETE', '/bolsa/operaciones/:id', (api, { params }) => api.bolsaDeleteOperacion(id(params))],
    ['GET', '/bolsa/dividendos', api => api.bolsaGetDividendos()],
    ['POST', '/bolsa/sync-dividendos', api => api.bolsaSyncDividendos()],
    ['GET', '/bolsa/posiciones', api => api.bolsaGetPosiciones()],
    ['GET', '/bolsa/resumen', api => api.bolsaGetResumen()],
    ['GET', '/bolsa/estadisticas', api => api.bolsaGetEstadisticas()],
    ['GET', '/bolsa/cuenta-remunerada/saldo-diario', (api, { query }) => api.bolsaGetCRSaldoDiario({ retencionDivPct: query.get('retencionDivPct') })],
    ['GET', '/bolsa/ticker-history/:ticker', (api, { params }) => api.bolsaGetTickerHistory(params.ticker)],
    // Presupuestos
    ['GET', '/presupuestos', api => api.presupuestosGetAll()],
    ['POST', '/presupuestos', (api, { body }) => api.presupuestosSave(body)],
    ['PUT', '/presupuestos/:id', (api, { params, body }) => api.presupuestosSave({ ...body, id: id(params) })],
    ['DELETE', '/presupuestos/:id', (api, { params }) => api.presupuestosDelete(id(params))],
    // Ajustes clave-valor
    ['GET', '/settings/:key', (api, { params }) => api.getAppSetting(params.key)],
    ['POST', '/settings/:key', (api, { params, body }) => api.setAppSetting(params.key, body?.value)],
    // App
    ['GET', '/api/version', api => api.getAppVersion()],
    // Copia de seguridad: en Electron abre el diálogo de guardar y devuelve { success, path }
    ['GET', '/backup/download', api => api.backupDownload()],
];

// Rutas fijas en un Map (consulta O(1), REN-09); las que llevan :parámetro,
// compiladas una vez a expresión regular.
const RUTAS_FIJAS = new Map();
const RUTAS_CON_PARAMETROS = [];
for (const [method, ruta, llamar] of RUTAS) {
    if (!ruta.includes(':')) { RUTAS_FIJAS.set(`${method} ${ruta}`, llamar); continue; }
    const nombres = [];
    const patron = ruta.replace(/:([A-Za-z_]+)/g, (_m, n) => { nombres.push(n); return '([^/]+)'; });
    RUTAS_CON_PARAMETROS.push({ method, regex: new RegExp(`^${patron}$`), nombres, llamar });
}

window.API = {
    /** Contrato (solo lectura) para tests/apiParidad.test.js. */
    rutas: RUTAS.map(([method, path]) => ({ method, path })),

    /**
     * Simula una llamada fetch pero usa IPC de Electron solo para rutas de la API interna
     * @param {string} url - URL de la API (se convertirá a canal IPC)
     * @param {object} options - Opciones de la petición (method, body, etc.)
     * @returns {Promise<Response>} - Objeto Response compatible con fetch
     */
    async fetch(url, options = {}) {
        // Si es una URL externa (http/https) o archivo HTML, usar fetch original
        if (url.startsWith('http://') || url.startsWith('https://') ||
            url.endsWith('.html') || url.endsWith('.js') || url.endsWith('.css')) {
            return originalFetch(url, options);
        }

        const method = (options.method || 'GET').toUpperCase();
        // El frontend solo envía JSON (desde BUG-05 tampoco FormData).
        const body = options.body ? JSON.parse(options.body) : null;

        try {
            const result = await this._callIPC(url, method, body);
            avisarSiEscritura(url, method);
            const isBusinessSuccess = typeof result?.success === 'boolean' ? result.success : true;
            const status = isBusinessSuccess ? 200 : 400;

            // Crear un objeto Response compatible
            return {
                ok: isBusinessSuccess,
                status,
                json: async () => result,
                text: async () => JSON.stringify(result)
            };
        } catch (error) {
            avisarSiEscritura(url, method);
            console.error('IPC Error:', error);
            return {
                ok: false,
                status: error.status || 500,
                json: async () => ({ error: error.message || 'Error desconocido' }),
                text: async () => JSON.stringify({ error: error.message || 'Error desconocido' })
            };
        }
    },

    /**
     * Busca la ruta en el contrato y llama a la función de preload.js.
     * @private
     */
    async _callIPC(url, method, body) {
        const api = window.electronAPI;
        const qmark = url.indexOf('?');
        const basePath = qmark >= 0 ? url.slice(0, qmark) : url;
        const query = new URLSearchParams(qmark >= 0 ? url.slice(qmark + 1) : '');

        const fija = RUTAS_FIJAS.get(`${method} ${basePath}`);
        if (fija) return fija(api, { body, query, params: {} });

        for (const r of RUTAS_CON_PARAMETROS) {
            if (r.method !== method) continue;
            const m = basePath.match(r.regex);
            if (!m) continue;
            const params = {};
            r.nombres.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); });
            return r.llamar(api, { body, query, params });
        }

        throw new Error(`Ruta no implementada: ${method} ${url}`);
    }
};

// Reemplazar fetch global con nuestro adaptador
window.fetch = window.API.fetch.bind(window.API);

console.debug('✅ API Adapter cargado - fetch redirigido a IPC');

} // end Electron mode
