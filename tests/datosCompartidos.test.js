/**
 * REN-01/REN-02: /dashboard (todas las tablas) se pide una vez y se comparte;
 * cualquier escritura la invalida.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const flush = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)); };

function ventana({ electronAPI } = {}) {
    const { window } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'http://localhost/' });
    window.console.debug = () => {};
    window.fetch = window.red = jest.fn(async (url) => ({ ok: true, status: 200, json: async () => ({ url, gastos_puntuales: [] }) }));
    if (electronAPI) window.electronAPI = electronAPI;
    window.eval(leer('public/js/apiConfig.js'));
    window.eval(leer('public/js/datosCompartidos.js'));
    return window;
}

const pedidas = (window, url) => window.fetch.mock.calls.filter(([u]) => u === url).length;

describe('DashboardStore', () => {
    test('tres módulos a la vez → una sola petición', async () => {
        const window = ventana();
        const base = window.red; // el fetch original, antes de que apiConfig lo envuelva
        await Promise.all([1, 2, 3].map(() => window.DashboardStore.obtener()));
        expect(base.mock.calls.filter(([u]) => u === '/dashboard')).toHaveLength(1);
    });

    test('una escritura (web) invalida; una lectura no', async () => {
        const window = ventana();
        const base = window.red;
        await window.DashboardStore.obtener();
        await window.fetch('/categorias');
        await window.DashboardStore.obtener();
        expect(base.mock.calls.filter(([u]) => u === '/dashboard')).toHaveLength(1);

        await window.fetch('/add/gasto_puntual', { method: 'POST', body: '{}' });
        await window.DashboardStore.obtener();
        expect(base.mock.calls.filter(([u]) => u === '/dashboard')).toHaveLength(2);
    });

    test('una escritura por IPC (Electron) también invalida', async () => {
        const getDashboard = jest.fn(async () => ({ gastos_puntuales: [] }));
        const window = ventana({ electronAPI: { getDashboard, addGastoPuntual: async () => ({ success: true }) } });
        // En Electron /dashboard va por IPC: se cuenta en getDashboard.
        await window.DashboardStore.obtener();
        await window.DashboardStore.obtener();
        expect(getDashboard).toHaveBeenCalledTimes(1);
        await window.fetch('/add/gasto_puntual', { method: 'POST', body: '{}' });
        await window.DashboardStore.obtener();
        expect(getDashboard).toHaveBeenCalledTimes(2);
    });
});

test('REN-01: abrir Inicio pide cada dato una sola vez', async () => {
    const { window } = new JSDOM(`<!doctype html><div id="inicioCategoriasList"></div>
        <span id="total-ingresos"></span><span id="total-gastos"></span><span id="saldo"></span><span id="total-taxes"></span>`,
    { runScripts: 'outside-only', url: 'http://localhost/' });
    window.console.debug = () => {};
    window.TabTextUtils = { escapeHtml: s => String(s) };
    window.traducir = (k, f) => f || k;
    window.setInterval = () => 0;
    window.fetch = jest.fn(async () => ({ ok: true, json: async () => [] }));
    window.eval([
        'var switchingUser = false; var activeUser = "Ana";',
        leer('public/js/datosCompartidos.js'),
        leer('public/js/main/finance-home.js'),
        leer('public/js/main/periodos-resumen.js')
    ].join('\n;\n'));
    window.formatearEuro = v => String(v);
    for (const fn of ['renderInicioEvolucion', 'renderInicioCategorias', 'renderInicioDeltas',
        'renderInicioProximosGastos', 'renderInicioProximosGastosFijo', 'renderInicioPresupuestos']) {
        window[fn] = () => {};
    }

    window.initInicio();
    await flush();

    const urls = window.fetch.mock.calls.map(([u]) => u);
    expect(urls.filter(u => u.startsWith('/ahorros-mes'))).toHaveLength(2); // periodo actual y anterior
    expect(urls.filter(u => u.startsWith('/categorias-periodo'))).toHaveLength(1);
    expect(pedidas(window, '/dashboard')).toBe(1);
    window.close();
});
