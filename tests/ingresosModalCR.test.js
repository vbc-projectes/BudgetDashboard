/**
 * BUG-20: el modal de configuración de la cuenta remunerada no se duplica al
 * volver a la pestaña Ingresos ni se queda en <body> al salir.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('al entrar se quita el modal de la visita anterior y al salir el actual', () => {
    const { window } = new JSDOM('<!doctype html><body><div id="tab-content"></div></body>',
        { runScripts: 'outside-only', url: 'http://localhost/' });
    window.console.log = () => {};
    // TransactionManager y el resto de dependencias no importan aquí.
    window.TransactionManager = class { constructor() { return new Proxy({}, { get: () => () => Promise.resolve() }); } };
    window.TabUiCommonUtils = new Proxy({}, { get: () => () => {} });
    window.eval(leer('public/js/tabModules/ingresos/ingresos.core.js'));

    const doc = window.document;
    const modales = () => doc.querySelectorAll('#modalCRConfig');
    const visitar = () => {
        doc.getElementById('tab-content').innerHTML = leer('public/Pestañas/ingresos/ingresos.html');
        window.cargarIngresosForm();
    };

    visitar();
    doc.body.appendChild(modales()[0]); // se abrió el modal: ahora cuelga de <body>
    visitar();                          // otra pestaña y vuelta, sin limpieza

    expect(modales()).toHaveLength(1);
    expect(modales()[0].closest('#tab-content')).not.toBeNull();

    doc.body.appendChild(modales()[0]);
    window.__tabCleanup();              // el usuario cambia de pestaña
    expect(modales()).toHaveLength(0);
});
