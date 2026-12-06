/**
 * BUG-17: Enter con el foco en "No" no confirma (podía borrar registros).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

function cargar() {
    const { window } = new JSDOM(`<!doctype html><body>
        <div id="customModal"><h3 id="customModalTitle"></h3><p id="customModalMessage"></p><input id="customModalInput" type="text" hidden>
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

describe('showPrompt (CAL-09: sustituye a window.prompt)', () => {
    test('Aceptar devuelve el texto escrito', async () => {
        const window = cargar();
        const r = window.showPrompt('Nombre:', 'Preset banco');
        const input = window.document.getElementById('customModalInput');
        expect(input.hidden).toBe(false);
        expect(input.value).toBe('Preset banco');
        input.value = 'Mi banco';
        window.document.getElementById('customModalConfirm').click();
        await expect(r).resolves.toBe('Mi banco');
    });

    test('Enter en el campo acepta; Escape devuelve null', async () => {
        const window = cargar();
        const r1 = window.showPrompt('Nombre:');
        const input = window.document.getElementById('customModalInput');
        input.value = 'X';
        pulsarEnter(window, input);
        await expect(r1).resolves.toBe('X');

        const r2 = window.showPrompt('Nombre:');
        window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await expect(r2).resolves.toBeNull();
    });

    test('una confirmación posterior oculta el campo y devuelve booleano', async () => {
        const window = cargar();
        const r1 = window.showPrompt('Nombre:');
        window.document.getElementById('customModalCancel').click();
        await expect(r1).resolves.toBeNull();

        const r2 = window.showConfirm('¿Seguro?');
        expect(window.document.getElementById('customModalInput').hidden).toBe(true);
        window.document.getElementById('customModalConfirm').click();
        await expect(r2).resolves.toBe(true);
    });
});
