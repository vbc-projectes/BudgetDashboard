/**
 * CAL-01: un fallo al cargar los datos de una pantalla deja rastro en la consola
 * y avisa al usuario, en lugar de mostrar la pantalla vacía como si no hubiera datos.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const flush = () => new Promise(r => setTimeout(r, 0));
const MODAL = `<div id="customModal"><h3 id="customModalTitle"></h3><p id="customModalMessage"></p>
    <button id="customModalConfirm"></button><button id="customModalCancel"></button></div>`;

function ventana(html = '') {
    const { window } = new JSDOM(`<!doctype html><body>${MODAL}${html}</body>`, { runScripts: 'outside-only' });
    window.requestAnimationFrame = () => {};
    window.traducir = (k, f) => f;
    window.console.log = () => {};
    window.console.warn = jest.fn();
    window.eval(leer('public/js/customModal.js'));
    return window;
}

test('notifyLoadError registra el error con su contexto y muestra un aviso', () => {
    const window = ventana();
    const err = new Error('sin red');
    window.notifyLoadError('gastos: calendario', err);
    expect(window.console.warn).toHaveBeenCalledWith('[gastos: calendario]', err);
    const toast = window.document.querySelector('.toast');
    expect(toast.classList.contains('toast-error')).toBe(true);
    expect(toast.textContent).toContain('Error al cargar los datos');
});

test('el calendario de Gastos avisa si /dashboard falla', async () => {
    const window = ventana(`<div id="gastoCalTitle"></div><div id="gastoCalSummary"></div>
        <button id="gastoCalNext"></button><button id="gastoCalToday"></button>`);
    window.TabTextUtils = { escapeHtml: s => String(s) };
    window.fetch = jest.fn(async () => { throw new TypeError('Failed to fetch'); });
    window.eval(leer('public/js/shared/recurrentes.js'));
    window.eval(leer('public/js/datosCompartidos.js'));
    window.eval(leer('public/js/tabModules/gastos/gastos.calendar.js'));
    window.initGastosCalendar();
    await flush();
    expect(window.console.warn).toHaveBeenCalledWith('[gastos: calendario]', expect.any(TypeError));
    expect(window.document.querySelector('.toast')).not.toBeNull();
});

test('i18n: mensajes.errorCargando existe en los seis idiomas', () => {
    for (const lang of ['es', 'en', 'ca', 'eu', 'fr', 'pt']) {
        expect(leer(`public/idiomas/${lang}.js`)).toMatch(/errorCargando: '[^']+'/);
    }
});
