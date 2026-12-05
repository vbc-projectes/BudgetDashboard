/**
 * BUG-12, BUG-34 (y BUG-39): el mapa ISIN → ticker de la importación de
 * Trade Republic asignaba operaciones a otra empresa.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const { window } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
window.TabTextUtils = { escapeHtml: s => String(s) };
window.eval(fs.readFileSync(path.join(__dirname, '../public/Pestañas/inversiones/inversiones.js'), 'utf8'));

function tickerDe(isin) {
    return window._mapTradeRepublicRow({
        category: 'TRADING', type: 'BUY', asset_class: 'STOCK',
        symbol: isin, name: 'X', date: '2026-01-05T10:00:00', shares: '1', price: '10', fee: '1'
    }).ticker;
}

test.each([
    ['US92343V1044', 'VZ'],    // Verizon, no Visa (BUG-12)
    ['US92826C8394', 'V'],     // Visa
    ['US0605051046', 'BAC'],   // Bank of America, no Boeing (BUG-34)
    ['US0970231058', 'BA'],    // Boeing
    ['US6311031081', 'NDAQ'],  // Nasdaq Inc, no Nike (BUG-39)
    ['US6541061031', 'NKE'],   // Nike
    ['US02079K1079', 'GOOG'],  // Alphabet C
    ['US02079K3059', 'GOOGL']  // Alphabet A
])('%s → %s', (isin, ticker) => {
    expect(tickerDe(isin)).toBe(ticker);
});

test('un ISIN desconocido se conserva como ticker', () => {
    expect(tickerDe('ES0000000000')).toBe('ES0000000000');
});
