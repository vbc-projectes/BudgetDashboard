/**
 * CAL-09: Inversiones usa los modales de la app (no alert/confirm nativos), y
 * borrar una operación avisa si el servidor lo rechaza.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

function cargar(respuestaDelete) {
    const { window } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
    window.TabTextUtils = { escapeHtml: s => String(s) };
    window.traducir = (k, f) => f || k;
    window.alert = jest.fn();
    window.confirm = jest.fn(() => true);
    window.showAlert = jest.fn(async () => {});
    window.showConfirm = jest.fn(async () => true);
    window.fetch = jest.fn(async (url, opts = {}) => (opts.method === 'DELETE'
        ? respuestaDelete
        : { ok: true, json: async () => [] }));
    window.eval(fs.readFileSync(path.join(__dirname, '../public/Pestañas/inversiones/inversiones.js'), 'utf8'));
    window._refreshAll = jest.fn(async () => {});
    return window;
}

test('borrar pide confirmación con el modal de la app', async () => {
    const window = cargar({ ok: true, json: async () => ({}) });
    await window._deleteOperacion(7);
    expect(window.showConfirm).toHaveBeenCalled();
    expect(window.confirm).not.toHaveBeenCalled();
    expect(window._refreshAll).toHaveBeenCalled();
});

test('si el servidor rechaza el borrado, se avisa y no se recarga', async () => {
    const window = cargar({ ok: false, statusText: 'Not Found', json: async () => ({ error: 'Operación no encontrada' }) });
    await window._deleteOperacion(7);
    expect(window.showAlert).toHaveBeenCalledWith('Error eliminando datos: Operación no encontrada');
    expect(window._refreshAll).not.toHaveBeenCalled();
    expect(window.alert).not.toHaveBeenCalled();
});
