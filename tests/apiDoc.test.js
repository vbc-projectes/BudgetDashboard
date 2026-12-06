/**
 * DOC-03: docs/API.md se genera desde apiConfig.js, preload.js y
 * src/routes/soloWeb.js (npm run docs:api) y no puede quedarse atrás.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { generar, rutasFrontend } = require('../scripts/generar-api-doc');

test('el generador lee todas las filas de la tabla RUTAS', () => {
    const { window } = new JSDOM('<!doctype html>', { runScripts: 'outside-only' });
    window.electronAPI = {};
    window.console.debug = () => {};
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/apiConfig.js'), 'utf8'));
    const tabla = window.API.rutas.map(r => `${r.method} ${r.path}`);
    expect(rutasFrontend().map(f => `${f.metodo} ${f.ruta}`)).toEqual(tabla);
    window.close();
});

test('docs/API.md está al día (si falla: npm run docs:api)', () => {
    const doc = fs.readFileSync(path.join(__dirname, '../docs/API.md'), 'utf8').replace(/\r\n/g, '\n');
    expect(doc).toBe(generar());
});
