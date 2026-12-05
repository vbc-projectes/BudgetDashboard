/**
 * REN-05: la librería de Excel (~880 KB) ya no se carga en cada arranque, sino
 * bajo demanda con TabUiCommonUtils.cargarScript.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

function ventana() {
    const { window } = new JSDOM('<!doctype html><head></head><body></body>', { runScripts: 'outside-only' });
    window.eval(leer('public/js/tabModules/utils/uiCommonUtils.js'));
    return window;
}

test('index.html no carga xlsx al arrancar', () => {
    expect(leer('public/index.html')).not.toMatch(/xlsx/i);
});

test('cargarScript añade el <script> una sola vez y comparte la promesa', async () => {
    const window = ventana();
    const { cargarScript } = window.TabUiCommonUtils;
    const p1 = cargarScript('libs/x.js');
    const p2 = cargarScript('libs/x.js');
    const scripts = window.document.querySelectorAll('script[src="libs/x.js"]');
    expect(scripts).toHaveLength(1);
    scripts[0].onload();
    await expect(Promise.all([p1, p2])).resolves.toBeDefined();
});

test('si falla, rechaza y el siguiente intento vuelve a pedirlo', async () => {
    const window = ventana();
    const { cargarScript } = window.TabUiCommonUtils;
    const p1 = cargarScript('libs/x.js');
    window.document.querySelector('script[src="libs/x.js"]').onerror();
    await expect(p1).rejects.toThrow('No se pudo cargar libs/x.js');
    expect(window.document.querySelectorAll('script[src="libs/x.js"]')).toHaveLength(0);

    cargarScript('libs/x.js');
    expect(window.document.querySelectorAll('script[src="libs/x.js"]')).toHaveLength(1);
});
