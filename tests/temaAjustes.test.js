/**
 * BUG-30: sin tema guardado, el tema aplicado y el que muestra el selector de
 * Ajustes no coincidían (GestorTemas aplicaba 'verde', main.js volvía a aplicar
 * 'azul' en DOMContentLoaded y el selector mostraba uno u otro).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('el selector de tema muestra el tema realmente aplicado', async () => {
    const { window } = new JSDOM(`<!doctype html><body><div id="tab-content"></div>
        ${leer('public/tabs/ajustes/ajustes.html')}</body>`, {
        runScripts: 'outside-only', url: 'http://localhost/',
        // El arranque de main.js necesita módulos que aquí no se cargan.
        virtualConsole: new VirtualConsole()
    });
    window.traducir = (k, f) => f || k;
    window.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    window.scrollTo = () => {};
    try {
        // Como en index.html: temas.js antes que main.js, ambos antes de DOMContentLoaded.
        window.eval(['var activeUser = "Ana"; var gestorIdiomas = { getIdioma: () => "es", cambiarIdioma() {} };',
            leer('public/js/versionMovil.js'), leer('public/Temas/temas.js'), leer('public/js/userStorage.js'), ...['moneda', 'inicio', 'ajustes', 'pwa-ui'].map(n => leer(`public/js/main/${n}.js`)), leer('public/main.js'),
            'window.__TEMAS = TEMAS;'].join('\n;\n'));
        if (window.document.readyState === 'loading') {
            await new Promise(r => window.document.addEventListener('DOMContentLoaded', r));
        }
        // Las versiones del propio fichero se sustituyen por stubs (no hay SW, push ni cabecera en JSDOM).
        window.eval('setUserLabel = () => {}; initPushNotificacionesUI = () => {}; initVersionUI = () => {}; initAjustes();');

        const elegido = window.document.getElementById('themeSelect').value;
        const aplicado = window.document.documentElement.style.getPropertyValue('--primary');
        expect(aplicado).toBe(window.__TEMAS[elegido].primary);
    } finally {
        window.close();
    }
});
