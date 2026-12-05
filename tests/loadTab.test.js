/**
 * BUG-19: dos cambios de pestaña seguidos; gana el último aunque la respuesta
 * de la primera llegue después.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const esperar = ms => new Promise(r => setTimeout(r, ms));

test('la pestaña lenta pedida antes no pisa a la última', async () => {
    const { window } = new JSDOM(`<!doctype html>
        <button class="tablink" data-tab="gastos"></button><button class="tablink" data-tab="hucha"></button>
        <div id="tab-content"></div>`, {
        runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/',
        // El arranque de main.js (DOMContentLoaded) necesita módulos que aquí no se cargan.
        virtualConsole: new VirtualConsole().sendTo(console, { omitJSDOMErrors: true })
    });
    window.console.log = () => {};
    window.scrollTo = () => {};
    window.fetch = jest.fn(async (url) => {
        const lenta = url.includes('gastos');
        await esperar(lenta ? 150 : 0);
        return { ok: true, text: async () => `<p>${lenta ? 'gastos' : 'hucha'}</p>` };
    });
    window.eval(fs.readFileSync(path.join(__dirname, '../public/main.js'), 'utf8'));
    window.cargarGastosForm = jest.fn();
    window.cargarHucha = jest.fn(async () => {});
    window.initTableSearchers = jest.fn();

    const a = window.loadTab('gastos');
    const b = window.loadTab('hucha');
    await Promise.all([a, b]);

    expect(window.document.getElementById('tab-content').innerHTML).toBe('<p>hucha</p>');
    expect(window.cargarGastosForm).not.toHaveBeenCalled();
    expect(window.document.querySelector('.tablink.active').dataset.tab).toBe('hucha');
});
