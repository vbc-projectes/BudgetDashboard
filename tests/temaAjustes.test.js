/**
 * BUG-30: sin tema guardado, el selector de Ajustes mostraba "azul" mientras se
 * aplicaba "verde" (el valor por defecto de GestorTemas).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('el selector de tema muestra el tema aplicado', async () => {
    const virtualConsole = new VirtualConsole();
    const { window } = new JSDOM(`<!doctype html><body>${leer('public/Pestañas/ajustes/ajustes.html')}</body>`,
        { runScripts: 'outside-only', url: 'http://localhost/', virtualConsole });
    window.traducir = (k, f) => f || k;
    window.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    // En la app, GestorTemas se inicializa en DOMContentLoaded, antes de abrir Ajustes.
    if (window.document.readyState === 'loading') {
        await new Promise(r => window.document.addEventListener('DOMContentLoaded', r));
    }
    try {
        window.eval(['var activeUser = "Ana"; var gestorIdiomas = { getIdioma: () => "es" };', leer('public/Temas/temas.js'), leer('public/js/main/finance-home.js'),
            // Las versiones del propio fichero se sustituyen por stubs (no hay SW, push ni cabecera en JSDOM).
            'setUserLabel = () => {}; initPushNotificacionesUI = () => {}; initVersionUI = () => {}; initAjustes();',
            'window.__temaAplicado = gestorTemas.obtenerTemaActual();'].join('\n;\n'));
        const aplicado = window.__temaAplicado;
        expect(window.document.getElementById('themeSelect').value).toBe(aplicado);
    } finally {
        window.close();
    }
});
