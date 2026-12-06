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
        ...['moneda', 'inicio', 'ajustes', 'pwa-ui'].map(n => leer(`public/js/main/${n}.js`)),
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

describe('PreciosStore (DUP-15)', () => {
    function conPrecios(precios) {
        const window = ventana();
        window.red.mockImplementation(async (url) => {
            const t = decodeURIComponent(url.split('/').pop());
            if (precios[t] === 'error') return { ok: false, status: 502, json: async () => ({}) };
            return { ok: true, status: 200, json: async () => ({ currentPrice: precios[t] ?? null }) };
        });
        window.console.warn = () => {};
        return window;
    }
    const pedidasPrecio = (window, t) => window.red.mock.calls.filter(([u]) => u === '/asset-price/' + t).length;

    test('Inicio e Inversiones comparten el precio y la petición', async () => {
        const window = conPrecios({ AAA: 12.5 });
        const [a, b] = await Promise.all([window.PreciosStore.obtener('aaa'), window.PreciosStore.obtener(' AAA ')]);
        expect([a, b]).toEqual([12.5, 12.5]);
        await window.PreciosStore.obtener('AAA');
        expect(pedidasPrecio(window, 'AAA')).toBe(1);
    });

    test('sin precio o precio no positivo → null; un fallo no se guarda', async () => {
        const window = conPrecios({ CERO: 0, MAL: 'error' });
        expect(await window.PreciosStore.obtener('CERO')).toBeNull();
        expect(await window.PreciosStore.obtener('MAL')).toBeNull();
        await window.PreciosStore.obtener('MAL');
        expect(pedidasPrecio(window, 'CERO')).toBe(1);
        expect(pedidasPrecio(window, 'MAL')).toBe(2);
        expect(await window.PreciosStore.obtener('')).toBeNull();
    });

    test('una escritura no lo invalida; invalidar(ticker) y el cambio de usuario sí', async () => {
        const window = conPrecios({ AAA: 1, BBB: 2 });
        await window.PreciosStore.obtener('AAA');
        await window.PreciosStore.obtener('BBB');
        await window.fetch('/add/gasto_puntual', { method: 'POST', body: '{}' });
        await window.PreciosStore.obtener('AAA');
        expect(pedidasPrecio(window, 'AAA')).toBe(1);

        window.PreciosStore.invalidar('aaa');
        await window.PreciosStore.obtener('AAA');
        await window.PreciosStore.obtener('BBB');
        expect([pedidasPrecio(window, 'AAA'), pedidasPrecio(window, 'BBB')]).toEqual([2, 1]);

        window.dispatchEvent(new window.CustomEvent('dbe:user-changed'));
        await window.PreciosStore.obtener('BBB');
        expect(pedidasPrecio(window, 'BBB')).toBe(2);
    });
});
