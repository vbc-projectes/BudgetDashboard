/**
 * CAL-08: los reintentos tienen un máximo (antes, bucles infinitos: el resumen de
 * Inicio cada 5 s y el dashboard cada 100 ms aunque el usuario ya no estuviera ahí).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const TOPE = 50; // si se llega aquí, el bucle no tiene fin

/** Ventana cuyos setTimeout se ejecutan al momento (hasta TOPE) y quedan anotados. */
function ventana(html = '') {
    const { window } = new JSDOM(`<!doctype html><body>${html}</body>`, { runScripts: 'outside-only', url: 'http://localhost/' });
    window.console.debug = () => {};
    window.console.warn = jest.fn();
    window.console.error = () => {};
    window.esperas = [];
    window.setTimeout = (fn, ms) => {
        window.esperas.push(ms);
        if (window.esperas.length < TOPE) fn();
        return 0;
    };
    window.setInterval = () => 0;
    return window;
}

test('dashboard: deja de reintentar si su HTML no aparece', () => {
    const window = ventana();
    ['utils/dashboardCoreUtils', 'dashboard/dashboard.chartHelpers', 'dashboard/dashboard.data', 'dashboard/dashboard.kpis', 'dashboard/dashboard.core']
        .forEach(f => window.eval(leer(`public/js/tabModules/${f}.js`)));
    window.initDashboard();
    expect(window.esperas.length).toBeLessThan(TOPE);
    expect(window.console.warn).toHaveBeenCalledWith(expect.stringContaining('se deja de reintentar'));
    window.close();
});

test('resumen de Inicio: reintenta con espera creciente y para', () => {
    const window = ventana('<div id="resumen-error-banner"></div><span id="total-ingresos"></span>');
    window.TabTextUtils = { escapeHtml: s => String(s) };
    window.traducir = (k, f) => f || k;
    window.fetch = async () => ({ ok: true, json: async () => ({}) });
    window.eval([
        'var switchingUser = false; var activeUser = "Ana";',
        ...['moneda', 'inicio', 'ajustes', 'pwa-ui'].map(n => leer(`public/js/main/${n}.js`)),
        leer('public/js/main/periodos-resumen.js')
    ].join('\n;\n'));
    let intentos = 0;
    window.renderInicioInsights = () => { intentos++; throw new Error('fallo'); };

    window.cargarResumenPeriodos();

    expect(intentos).toBe(4); // el intento inicial + 3 reintentos
    expect(window.esperas.filter(ms => ms > 5000)).toEqual([10000, 20000]);
    expect(window.document.getElementById('resumen-error-banner').textContent).toBe('Error cargando datos.');
    window.close();
});
