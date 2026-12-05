/**
 * SEG-12: los CSV exportados neutralizan las fórmulas (= + - @) y llevan BOM.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const Csv = require('../public/js/shared/csv');

describe('Csv.celda', () => {
    test.each([
        ['=HYPERLINK("http://x","clic")', `"'=HYPERLINK(""http://x"",""clic"")"`],
        ['+cmd|calc', "'+cmd|calc"],
        ['-2+3+cmd|calc', "'-2+3+cmd|calc"],
        ['@SUMA(A1)', "'@SUMA(A1)"],
        ['\t=1', "'=1"], // trim quita el tab; el = sigue neutralizado
    ])('neutraliza %s', (valor, esperado) => {
        expect(Csv.celda(valor)).toBe(esperado);
    });

    test.each(['-1.234,56 €', '-12.5', '+3,5 %', 'Mercadona', ''])('no toca %s', (valor) => {
        expect(Csv.celda(valor)).toBe(valor.includes(',') ? `"${valor}"` : valor);
    });

    test('generar antepone el BOM', () => {
        expect(Csv.generar([['a', 'b']])).toBe('\ufeffa;b');
    });
});

test('la exportación de tablas neutraliza fórmulas y añade BOM', async () => {
    const { window } = new JSDOM(`<!doctype html><div class="table-container">
        <table id="t"><thead><tr><th>Concepto</th><th>Importe</th></tr></thead>
        <tbody><tr><td>=HYPERLINK("http://evil","x")</td><td>-12,50 €</td></tr></tbody></table></div>`,
    { runScripts: 'outside-only', url: 'http://localhost/' });
    window.traducir = (k, f) => f || k;
    const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
    window.eval(['var activeUser = "Ana";', leer('public/js/shared/fechas.js'), leer('public/js/shared/csv.js'),
        ...['moneda', 'inicio', 'ajustes', 'pwa-ui'].map(n => leer(`public/js/main/${n}.js`)), leer('public/js/main/table-filters.js')].join('\n;\n'));

    let blob;
    window.URL.createObjectURL = b => { blob = b; return 'blob:x'; };
    window.URL.revokeObjectURL = () => {};
    window.HTMLAnchorElement.prototype.click = () => {};

    try {
        window.exportarFilasVisiblesTabla(window.document.getElementById('t'));
        const bytes = new Uint8Array(await new Promise((resolve) => {
            const r = new window.FileReader();
            r.onload = () => resolve(r.result);
            r.readAsArrayBuffer(blob);
        }));
        expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
        const texto = Buffer.from(bytes).toString('utf8').slice(1);
        expect(texto.split('\n')).toEqual(['Concepto;Importe', `"'=HYPERLINK(""http://evil"",""x"")";"-12,50 €"`]);
    } finally {
        window.close();
    }
});
