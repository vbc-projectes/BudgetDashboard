/**
 * Al cambiar de usuario no debe quedar en memoria nada del anterior.
 * BUG-11: la cartera de Inversiones (window._inv) se servía 60 s más.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

function cargar() {
    const { window } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
    window.console.log = () => {};
    window.TabTextUtils = { escapeHtml: s => String(s) };
    window.scrollPositions = {};
    window.assetPriceCache = {};
    window.eval(leer('public/Pestañas/inversiones/inversiones.js'));
    window.eval(leer('public/js/main/users-window.js'));
    return window;
}

test('BUG-11: la cartera del usuario anterior se vacía y se vuelve a pedir', () => {
    const window = cargar();
    const inv = window._inv;
    const grafico = { destroy: jest.fn() };
    Object.assign(inv, {
        operaciones: [{ ticker: 'AAA' }],
        posiciones: [{ ticker: 'AAA', cantidad: 10 }],
        resumen: { total_invertido: 100 },
        priceCache: { AAA: { price: 20, ts: Date.now() } },
        chartAlloc: grafico,
        dataTs: Date.now()
    });
    window._dashData = { meses: ['2026-01'] };

    window.resetUserScopedState();

    expect(window._inv).toBe(inv); // misma referencia que usa el módulo
    expect(inv.operaciones).toEqual([]);
    expect(inv.posiciones).toEqual([]);
    expect(inv.resumen).toEqual({});
    expect(inv.priceCache).toEqual({});
    expect(inv.dataTs).toBe(0); // fuerza recarga en la próxima visita
    expect(inv.chartAlloc).toBeNull();
    expect(grafico.destroy).toHaveBeenCalled();
    expect(window._dashData).toBeUndefined();
});
