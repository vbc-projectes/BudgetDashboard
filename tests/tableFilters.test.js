/**
 * BUG-18: __tableSearchCleanup desconecta los observadores de las tablas (antes
 * lanzaba TypeError porque el registro era un WeakMap y se acumulaban).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const flush = () => new Promise(r => setTimeout(r, 0));

test('tras la limpieza, cambiar la tabla ya no dispara su observador', async () => {
    const { window } = new JSDOM(`<!doctype html><div class="table-container">
        <table id="t"><thead><tr><th>Fecha</th></tr></thead><tbody></tbody></table></div>`,
    { runScripts: 'outside-only', url: 'http://localhost/' });
    window.traducir = (k, f) => f || k;
    const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
    window.eval(['var activeUser = "Ana";', ...['moneda', 'inicio', 'ajustes', 'pwa-ui'].map(n => leer(`public/js/main/${n}.js`)), leer('public/js/main/table-filters.js')].join('\n;\n'));

    const table = window.document.getElementById('t');
    window.attachTableSearch(table);
    window.actualizarAvisoDesbordamiento = jest.fn();

    table.tBodies[0].insertAdjacentHTML('beforeend', '<tr><td>1</td></tr>');
    await flush();
    expect(window.actualizarAvisoDesbordamiento).toHaveBeenCalled();

    expect(() => window.__tableSearchCleanup()).not.toThrow();
    window.actualizarAvisoDesbordamiento.mockClear();
    table.tBodies[0].insertAdjacentHTML('beforeend', '<tr><td>2</td></tr>');
    await flush();
    expect(window.actualizarAvisoDesbordamiento).not.toHaveBeenCalled();
});
