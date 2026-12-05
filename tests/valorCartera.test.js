/**
 * REN-03: una sola valoración de la cartera (Inicio y Hucha), con los precios
 * pedidos en paralelo pero sin pasar de un límite.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

function ventana(precios, { retraso = 0 } = {}) {
    const { window } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'http://localhost/' });
    window.traducir = (k, f) => f || k;
    window.enVuelo = 0;
    window.maxEnVuelo = 0;
    window.fetch = jest.fn(async (url) => {
        window.enVuelo++;
        window.maxEnVuelo = Math.max(window.maxEnVuelo, window.enVuelo);
        await new Promise(r => setTimeout(r, retraso));
        window.enVuelo--;
        const ticker = decodeURIComponent(url.split('/').pop());
        return { ok: true, json: async () => ({ currentPrice: precios[ticker] ?? null }) };
    });
    window.eval(leer('public/js/tabModules/utils/uiCommonUtils.js'));
    window.eval(leer('public/js/datosCompartidos.js'));
    window.eval(['var activeUser = "Ana";', ...['moneda', 'inicio', 'ajustes', 'pwa-ui'].map(n => leer(`public/js/main/${n}.js`))].join('\n;\n'));
    return window;
}

test('con precio: cantidad × precio; sin precio: a coste', async () => {
    const window = ventana({ AAA: 12 });
    const total = await window.valorMercadoPosiciones([
        { ticker: 'AAA', cantidad: 10, coste_total: 100 },
        { ticker: 'BBB', cantidad: 4, coste_total: 100, precio_medio: 25 }
    ]);
    expect(total).toBe(220);
});

test('como mucho 4 precios a la vez', async () => {
    const window = ventana({}, { retraso: 5 });
    const posiciones = Array.from({ length: 10 }, (_, i) => ({ ticker: 'T' + i, cantidad: 1, coste_total: 1 }));
    await window.valorMercadoPosiciones(posiciones);
    expect(window.fetch).toHaveBeenCalledTimes(10);
    expect(window.maxEnVuelo).toBeLessThanOrEqual(4);
    expect(window.maxEnVuelo).toBeGreaterThan(1);
});

test('mapConLimite devuelve los resultados en orden', async () => {
    const window = ventana({});
    const r = await window.TabUiCommonUtils.mapConLimite([30, 10, 20], 2,
        n => new Promise(res => setTimeout(() => res(n * 2), n)));
    expect(r).toEqual([60, 20, 40]);
});
