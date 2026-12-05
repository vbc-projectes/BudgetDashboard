/**
 * BUG-16: las tarjetas de Inicio (ingresos, gastos, ahorro, impuestos) tienen
 * una sola fuente: los meses naturales del periodo, como el gráfico y los deltas.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const flush = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)); };

test('las tarjetas salen de /ahorros-mes y no de /resumen-periodos', async () => {
    const { window } = new JSDOM(`<!doctype html>
        <div id="inicioCategoriasList"></div>
        <span id="total-ingresos"></span><span id="total-gastos"></span>
        <span id="saldo"></span><span id="total-taxes"></span>`, { runScripts: 'outside-only', url: 'http://localhost/' });
    window.console.log = () => {};
    window.TabTextUtils = { escapeHtml: s => String(s) };
    window.traducir = (k, fallback) => fallback || k;

    const mes = new Date();
    const ym = `${mes.getFullYear()}-${String(mes.getMonth() + 1).padStart(2, '0')}`;
    window.fetch = jest.fn(async (url) => {
        const json = url.startsWith('/ahorros-mes')
            ? [{ mes: ym, total_ingreso: 2000, total_gastos: 500, ahorros: 1500, impuestos: 100 }]
            : url.startsWith('/resumen-periodos')
                ? { '1mes': { total_ingreso: 9999, total_gastos: 9999, ahorro: 9999 } }
                : {};
        return { ok: true, json: async () => json };
    });

    // Un solo eval: los `let` de nivel superior no se comparten entre evals.
    window.eval([
        'var switchingUser = false; var activeUser = "Ana";',
        leer('public/js/datosCompartidos.js'),
        ...['moneda', 'inicio', 'ajustes', 'pwa-ui'].map(n => leer(`public/js/main/${n}.js`)),
        leer('public/js/main/periodos-resumen.js')
    ].join('\n;\n'));
    window.formatearEuro = v => `${Number(v).toFixed(2)} €`;
    for (const fn of ['renderInicioEvolucion', 'renderInicioCategorias', 'renderInicioDeltas',
        'renderInicioProximosGastos', 'renderInicioProximosGastosFijo', 'renderInicioPresupuestos']) {
        window[fn] = jest.fn();
    }

    await window.cargarResumenPeriodos();
    await flush();

    const texto = id => window.document.getElementById(id).textContent;
    expect(texto('total-ingresos')).toBe('2000.00 €');
    expect(texto('total-gastos')).toBe('500.00 €');
    expect(window.fetch.mock.calls.map(([u]) => u)).not.toContain('/resumen-periodos');
    window.close(); // periodos-resumen.js deja un setInterval de 5 min
});
