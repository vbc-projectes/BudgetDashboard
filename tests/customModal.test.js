/**
 * BUG-17: Enter con el foco en "No" no confirma (podía borrar registros).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

function cargar() {
    const { window } = new JSDOM(`<!doctype html><body>
        <div id="customModal"><h3 id="customModalTitle"></h3><p id="customModalMessage"></p>
        <button id="customModalConfirm"></button><button id="customModalCancel"></button></div>
        <input id="fuera"></body>`, { runScripts: 'outside-only' });
    window.console.log = () => {};
    window.traducir = (k, f) => f;
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/customModal.js'), 'utf8'));
    return window;
}

/** Enter sobre `el`; si es un botón, el navegador además hace click. */
function pulsarEnter(window, el) {
    el.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    if (el.tagName === 'BUTTON') el.click();
}

test('SEG-11: el texto de un toast no se interpreta como HTML', () => {
    const window = cargar();
    window.requestAnimationFrame = () => {};
    window.showToast('Error: <img src=x onerror="window.pwned=1">', 'error');
    const toast = window.document.querySelector('.toast');
    expect(toast.querySelector('img')).toBeNull();
    expect(toast.textContent).toContain('<img src=x');
});

test('Enter sobre "No" cancela', async () => {
    const window = cargar();
    const respuesta = window.showConfirm('¿Borrar?');
    const no = window.document.getElementById('customModalCancel');
    no.focus();
    pulsarEnter(window, no);
    await expect(respuesta).resolves.toBe(false);
});

test('Enter sobre "Sí" confirma', async () => {
    const window = cargar();
    const respuesta = window.showConfirm('¿Borrar?');
    pulsarEnter(window, window.document.getElementById('customModalConfirm'));
    await expect(respuesta).resolves.toBe(true);
});

test('Enter fuera de los botones confirma y Escape cancela', async () => {
    const window = cargar();
    const r1 = window.showConfirm('a');
    pulsarEnter(window, window.document.body);
    await expect(r1).resolves.toBe(true);

    const r2 = window.showConfirm('b');
    window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await expect(r2).resolves.toBe(false);
});
