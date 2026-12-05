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

// ── Rutas exactas (consulta O(1)) ──────────────────────────────────
// Construida una sola vez (REN-09: antes, ~90 closures en cada llamada).
// Cada entrada recibe la API de Electron, el cuerpo JSON y la query string.
const RUTAS_EXACTAS = {
    // Categorías
    'GET:/categorias':                     (api, body, params) => api.getCategorias(),
    'POST:/add/categoria':                 (api, body, params) => api.addCategoria(body),
    'POST:/update/categoria':              (api, body, params) => api.updateCategoria(body),
    'POST:/delete/categoria':              (api, body, params) => api.deleteCategoria(body),
    // Gastos Puntuales
    'POST:/add/gasto_puntual':             (api, body, params) => api.addGastoPuntual(body),
    'POST:/delete/gasto_puntual':          (api, body, params) => api.deleteGastoPuntual(body),
    'POST:/update/gasto_puntual':          (api, body, params) => api.updateGastoPuntual(body),
    // Gastos Reales
    'POST:/add/gasto_real':                (api, body, params) => api.addGastoReal(body),
    'POST:/delete/gasto_real':             (api, body, params) => api.deleteGastoReal(body),
    'POST:/update/gasto_real':             (api, body, params) => api.updateGastoReal(body),
    // Gastos Mensuales
    'POST:/add/gasto_mensual':             (api, body, params) => api.addGastoMensual(body),
    'POST:/delete/gasto_mensual':          (api, body, params) => api.deleteGastoMensual(body),
    'POST:/update/gasto_mensual':          (api, body, params) => api.updateGastoMensual(body),
    // Ingresos Puntuales
    'POST:/add/ingreso_puntual':           (api, body, params) => api.addIngresoPuntual(body),
    'POST:/delete/ingreso_puntual':        (api, body, params) => api.deleteIngresoPuntual(body),
    'POST:/update/ingreso_puntual':        (api, body, params) => api.updateIngresoPuntual(body),
    // Ingresos Reales
    'POST:/add/ingreso_real':              (api, body, params) => api.addIngresoReal(body),
    'POST:/delete/ingreso_real':           (api, body, params) => api.deleteIngresoReal(body),
    'POST:/update/ingreso_real':           (api, body, params) => api.updateIngresoReal(body),
    // Ingresos Mensuales
    'POST:/add/ingreso_mensual':           (api, body, params) => api.addIngresoMensual(body),
    'POST:/delete/ingreso_mensual':        (api, body, params) => api.deleteIngresoMensual(body),
    'POST:/update/ingreso_mensual':        (api, body, params) => api.updateIngresoMensual(body),
    // Import (banco)
    'POST:/import/gasto_puntual':          (api, body, params) => api.importGastosPuntuales(body),
    'POST:/import/ingreso_puntual':        (api, body, params) => api.importIngresosPuntuales(body),
    'POST:/import/gasto_real':             (api, body, params) => api.importGastosReales(body),
    'POST:/import/ingreso_real':           (api, body, params) => api.importIngresosReales(body),
    // Impuestos Puntuales
    'POST:/add/impuesto_puntual':          (api, body, params) => api.addImpuestoPuntual(body),
    'POST:/delete/impuesto_puntual':       (api, body, params) => api.deleteImpuestoPuntual(body),
    'POST:/update/impuesto_puntual':       (api, body, params) => api.updateImpuestoPuntual(body),
    // Impuestos Mensuales
    'POST:/add/impuesto_mensual':          (api, body, params) => api.addImpuestoMensual(body),
    'POST:/delete/impuesto_mensual':       (api, body, params) => api.deleteImpuestoMensual(body),
    'POST:/update/impuesto_mensual':       (api, body, params) => api.updateImpuestoMensual(body),
    // Hucha
    'GET:/hucha':                          (api, body, params) => api.getHucha(),
    'POST:/add/hucha':                     (api, body, params) => api.addHucha(body),
    'POST:/update/hucha':                  (api, body, params) => api.updateHucha(body),
    'POST:/delete/hucha':                  (api, body, params) => api.deleteHucha(body),
    // Sub-Huchas
    'GET:/sub_huchas':                     (api, body, params) => api.getSubHuchas(),
    'GET:/sub_huchas/puntuales':           (api, body, params) => api.getSubHuchasPuntuales(),
    'POST:/add/sub_hucha':                 (api, body, params) => api.addSubHucha(body),
    'POST:/update/sub_hucha':              (api, body, params) => api.updateSubHucha(body),
    'POST:/delete/sub_hucha':              (api, body, params) => api.deleteSubHucha(body),
    'POST:/add/sub_hucha_puntual':         (api, body, params) => api.addSubHuchaPuntual(body),
    'POST:/delete/sub_hucha_puntual':      (api, body, params) => api.deleteSubHuchaPuntual(body),
    // Cuenta Remunerada
    'GET:/cuenta_remunerada':              (api, body, params) => api.getCuentaRemunerada(),
    'POST:/add/cuenta_remunerada':         (api, body, params) => api.addCuentaRemunerada(body),
    'POST:/update/cuenta_remunerada':      (api, body, params) => api.updateCuentaRemunerada(body),
    'POST:/delete/cuenta_remunerada':      (api, body, params) => api.deleteCuentaRemunerada(body),
    'POST:/cuenta_remunerada/set-link':    (api, body, params) => api.setCuentaRemuneradaLink(body),
    // Dashboard
    'GET:/dashboard':                      (api, body, params) => api.getDashboard(),
    'GET:/dashboard-real':                 (api, body, params) => api.getDashboardReal(),
    'GET:/resumen-periodos':               (api, body, params) => api.getResumenPeriodos(),
    // Importación Bancaria
    'GET:/api/importacion/listar':         (api, body, params) => api.importList(),
    'POST:/api/importacion/guardar':       (api, body, params) => api.importSave(body),
    // Usuarios
    'GET:/users':                          (api, body, params) => api.listUsers(),
    'GET:/users/current':                  (api, body, params) => api.getCurrentUser(),
    'POST:/users/create':                  (api, body, params) => api.createUser(body),
    'POST:/users/select':                  (api, body, params) => api.setCurrentUser(body),
    // Bolsa / Inversiones
    'GET:/bolsa/operaciones':              (api, body, params) => api.bolsaGetOperaciones(),
    'POST:/bolsa/operaciones':             (api, body, params) => api.bolsaAddOperacion(body),
    'GET:/bolsa/dividendos':               (api, body, params) => api.bolsaGetDividendos(),
    'GET:/bolsa/posiciones':               (api, body, params) => api.bolsaGetPosiciones(),
    'GET:/bolsa/resumen':                  (api, body, params) => api.bolsaGetResumen(),
    'GET:/bolsa/estadisticas':             (api, body, params) => api.bolsaGetEstadisticas(),
    'POST:/bolsa/sync-dividendos':         (api, body, params) => api.bolsaSyncDividendos(),
    'GET:/bolsa/cuenta-remunerada/saldo-diario': (api, body, params) => api.bolsaGetCRSaldoDiario({ retencionDivPct: params.get('retencionDivPct') }),
    'GET:/cuenta-remunerada/saldo-hoy':    (api, body, params) => api.getCRSaldoHoy({ retencionDivPct: params.get('retencionDivPct'), fecha: params.get('fecha') }),
    // Dashboard extensiones
    'GET:/dashboard/net-worth':            (api, body, params) => api.getDashboardNetWorth(),
    // Presupuestos
    'GET:/presupuestos':                   (api, body, params) => api.presupuestosGetAll(),
    'POST:/presupuestos':                  (api, body, params) => api.presupuestosSave(body),
    // App
    'GET:/api/version':                    (api, body, params) => api.getAppVersion(),
    // Backup
    'GET:/backup/download':                (api, body, params) => api.backupDownload(),
};

window.API = {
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

        const method = options.method || 'GET';
        // El frontend solo envía JSON (desde BUG-05 tampoco FormData).
        const body = options.body ? JSON.parse(options.body) : null;

        try {
            // Mapeo de URLs a canales IPC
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
     * Mapea URLs y métodos HTTP a llamadas IPC.
     * Exact-match routes use a constant-time lookup table.
     * Parameterized routes (path params or query strings) are handled below.
     * @private
     */
    async _callIPC(url, method, body) {
        const api = window.electronAPI;
        const qmark = url.indexOf('?');
        const basePath = qmark >= 0 ? url.slice(0, qmark) : url;
        const params   = qmark >= 0 ? new URLSearchParams(url.slice(qmark + 1)) : new URLSearchParams();

        const exactKey = `${method}:${basePath}`;
        if (RUTAS_EXACTAS[exactKey]) return RUTAS_EXACTAS[exactKey](api, body, params);

        // ── Query-string parameterized GETs ───────────────────────────
        if (method === 'GET') {
            switch (basePath) {
                case '/impuestos-mes':
                    return api.getImpuestosMes({ desde: params.get('desde'), hasta: params.get('hasta') });
                case '/impuestos-mes-real':
                    return api.getImpuestosMesReal({ desde: params.get('desde'), hasta: params.get('hasta') });
                case '/ahorros-mes':
                    return api.getAhorrosMes({ desde: params.get('desde'), hasta: params.get('hasta'), categoria_id: params.get('categoria_id') });
                case '/ahorros-mes-real':
                    return api.getAhorrosMesReal({ desde: params.get('desde'), hasta: params.get('hasta'), categoria_id: params.get('categoria_id') });
                case '/categorias-periodo':
                    return api.getCategoriasPeriodo({ desde: params.get('desde'), hasta: params.get('hasta') });
                case '/categorias-periodo-real':
                    return api.getCategoriasPeriodoReal({ desde: params.get('desde'), hasta: params.get('hasta') });
                case '/gastos-categoria-mes':
                    return api.getGastosCategoriaMes({ desde: params.get('desde'), hasta: params.get('hasta') });
                case '/gastos-categoria-mes-real':
                    return api.getGastosCategoriaMesReal({ desde: params.get('desde'), hasta: params.get('hasta') });
                case '/sub_huchas/total':
                    return api.getSubHuchasTotal(params.get('mes'));
                case '/dashboard/presupuestos':
                    return api.getDashboardPresupuestos({ mes: params.get('mes'), desde: params.get('desde'), hasta: params.get('hasta') });
                case '/dashboard/anomalias':
                    return api.getDashboardAnomalias(params.get('meses') ? parseInt(params.get('meses')) : 6);
            }
        }

        // ── Path-parameterized routes ─────────────────────────────────
        let m;

        if ((m = basePath.match(/^\/asset-price\/(.+)$/)))
            return api.getAssetPrice(decodeURIComponent(m[1]));

        if (method === 'GET' && (m = basePath.match(/^\/asset-history\/(.+)$/)))
            return api.getAssetHistory(decodeURIComponent(m[1]), params.get('period') || '1y');

        if (method === 'GET' && (m = basePath.match(/^\/sub_huchas\/(\d+)\/puntuales$/)))
            return api.getSubHuchaPuntuales(Number(m[1]));

        if (method === 'GET' && (m = basePath.match(/^\/api\/importacion\/contenido\/(.+)$/)))
            return api.importContent(decodeURIComponent(m[1]));

        if ((method === 'POST' || method === 'DELETE') && (m = basePath.match(/^\/api\/importacion\/eliminar\/(.+)$/)))
            return api.importDelete(decodeURIComponent(m[1]));

        if (method === 'PUT' && (m = basePath.match(/^\/bolsa\/operaciones\/(\d+)$/)))
            return api.bolsaUpdateOperacion({ ...body, id: Number(m[1]) });

        if (method === 'DELETE' && (m = basePath.match(/^\/bolsa\/operaciones\/(\d+)$/)))
            return api.bolsaDeleteOperacion(Number(m[1]));

        if (method === 'GET' && (m = basePath.match(/^\/bolsa\/ticker-history\/(.+)$/)))
            return api.bolsaGetTickerHistory(decodeURIComponent(m[1]));

        // CR aportaciones variables
        if (method === 'GET'    && (m = basePath.match(/^\/cuenta-remunerada\/(\d+)\/aportaciones$/)))
            return api.getCRAportaciones({ id: Number(m[1]) });
        if (method === 'POST'   && (m = basePath.match(/^\/cuenta-remunerada\/(\d+)\/aportaciones$/)))
            return api.addCRAportacion({ id: Number(m[1]), ...body });
        if (method === 'DELETE' && (m = basePath.match(/^\/cuenta-remunerada\/aportaciones\/(\d+)$/)))
            return api.deleteCRAportacion({ id: Number(m[1]) });

        // CR ajustes manuales de saldo
        if (method === 'GET'    && (m = basePath.match(/^\/cuenta-remunerada\/(\d+)\/ajustes$/)))
            return api.getCRAjustes({ id: Number(m[1]) });
        if (method === 'POST'   && (m = basePath.match(/^\/cuenta-remunerada\/(\d+)\/ajustes$/)))
            return api.addCRAjuste({ id: Number(m[1]), ...body });
        if (method === 'DELETE' && (m = basePath.match(/^\/cuenta-remunerada\/ajustes\/(\d+)$/)))
            return api.deleteCRAjuste({ id: Number(m[1]) });

        // CR tipos de interés
        if (method === 'GET'    && (m = basePath.match(/^\/cuenta-remunerada\/(\d+)\/tipos-interes$/)))
            return api.crGetTiposInteres({ id: Number(m[1]) });
        if (method === 'POST'   && (m = basePath.match(/^\/cuenta-remunerada\/(\d+)\/tipos-interes$/)))
            return api.crAddTipoInteres({ id: Number(m[1]), ...body });
        if (method === 'DELETE' && (m = basePath.match(/^\/cuenta-remunerada\/tipos-interes\/(\d+)$/)))
            return api.crDeleteTipoInteres({ id: Number(m[1]) });
        if (method === 'GET'    && (m = basePath.match(/^\/cuenta-remunerada\/(\d+)\/informe-fiscal$/)))
            return api.crInformeFiscal({ id: Number(m[1]) });

        // Presupuestos por ID
        if (method === 'PUT'    && (m = basePath.match(/^\/presupuestos\/(\d+)$/)))
            return api.presupuestosSave({ ...body, id: Number(m[1]) });
        if (method === 'DELETE' && (m = basePath.match(/^\/presupuestos\/(\d+)$/)))
            return api.presupuestosDelete(Number(m[1]));

        // Ajustes clave-valor
        if (method === 'GET'  && (m = basePath.match(/^\/settings\/(.+)$/)))
            return api.getAppSetting(decodeURIComponent(m[1]));
        if (method === 'POST' && (m = basePath.match(/^\/settings\/(.+)$/)))
            return api.setAppSetting(decodeURIComponent(m[1]), body?.value);

        throw new Error(`Ruta no implementada: ${method} ${url}`);
    }
};

// Reemplazar fetch global con nuestro adaptador
window.fetch = window.API.fetch.bind(window.API);

console.debug('✅ API Adapter cargado - fetch redirigido a IPC');

} // end Electron mode
