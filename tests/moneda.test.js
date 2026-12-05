/**
 * BUG-15: los importes (en EUR) nunca se muestran con otra moneda sin convertir.
 * Se retira el selector EUR/USD; un "USD" guardado por versiones anteriores no
 * cambia el formato.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('formatCurrency siempre formatea en euros', () => {
    const { window } = new JSDOM('<!doctype html>', { runScripts: 'outside-only', url: 'http://localhost/' });
    window.localStorage.setItem('currency', 'USD');
    window.fetch = jest.fn();
    window.eval(leer('public/js/main/finance-home.js'));

    const fmt = v => window.formatCurrency(v).replace(/\s/g, ' ');
    expect(fmt(1234.5)).toBe('1234,50 €');
    expect(fmt(-2)).toBe('-2,00 €');
    expect(fmt('abc')).toBe('0,00 €');
    expect(window.fetch).not.toHaveBeenCalled();
});

test('Ajustes ya no ofrece el selector de moneda', () => {
    expect(leer('public/Pestañas/ajustes/ajustes.html')).not.toContain('currencySelect');
});
