/**
 * BUG-13: una posición sin precio no puede dar una pérdida falsa en la Cartera.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

test('sin precio, la posición cuenta a coste en el valor y en la G/P latente', async () => {
    const { window } = new JSDOM(
        '<!doctype html><span id="invValorActual"></span><span id="invPnl"></span>',
        { runScripts: 'outside-only' }
    );
    window.TabTextUtils = { escapeHtml: s => String(s) };
    window.fetch = jest.fn(async (url) => (url === '/asset-price/AAA'
        ? { ok: true, json: async () => ({ currentPrice: 12 }) }
        : { ok: false, json: async () => ({}) }));
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/datosCompartidos.js'), 'utf8'));
    window.eval(fs.readFileSync(path.join(__dirname, '../public/Pestañas/inversiones/inversiones.js'), 'utf8'));
    window._renderAllocationChart = jest.fn();
    window._renderPnlChart = jest.fn();
    window._renderEvolutionChart = jest.fn(async () => {});

    Object.assign(window._inv, {
        posiciones: [
            { ticker: 'AAA', cantidad: 10, coste_total: 100 },
            { ticker: 'BBB', cantidad: 4, coste_total: 100 } // sin precio
        ],
        resumen: { total_invertido: 200, capital_total_desplegado: 200 }
    });

    await window._renderCartera();

    const num = id => window.document.getElementById(id).textContent.replace(/\s/g, '');
    expect(num('invValorActual')).toBe('220,00€');
    expect(num('invPnl')).toBe('20,00€');
    expect(window._renderAllocationChart).toHaveBeenCalledWith({ AAA: 120, BBB: 100 });
    expect(window._renderPnlChart).toHaveBeenCalledWith({ AAA: 20 });
});
