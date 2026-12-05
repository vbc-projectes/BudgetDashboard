/**
 * TabUiCommonUtils.initSubtabs / initOldToggle en un DOM real.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

function cargar(html) {
    const dom = new JSDOM(`<!DOCTYPE html><body>${html}</body>`, { runScripts: 'outside-only', url: 'http://localhost/' });
    const w = dom.window;
    w.eval(fs.readFileSync(path.join(__dirname, '../public/js/tabModules/utils/uiCommonUtils.js'), 'utf8'));
    return w;
}

test('initSubtabs muestra el panel del botón pulsado y activa el primero', () => {
    const w = cargar(`
        <section id="t">
          <button class="subtab-btn" data-target="a">A</button>
          <button class="subtab-btn" data-target="b">B</button>
          <div id="a" class="subtab" style="display:block"></div>
          <div id="b" class="subtab" style="display:none"></div>
        </section>`);
    w.TabUiCommonUtils.initSubtabs('#t');
    const [ba, bb] = w.document.querySelectorAll('.subtab-btn');
    expect(ba.classList.contains('active')).toBe(true);
    bb.click();
    expect(bb.classList.contains('active')).toBe(true);
    expect(ba.classList.contains('active')).toBe(false);
    expect(w.document.getElementById('a').style.display).toBe('none');
    expect(w.document.getElementById('b').style.display).toBe('block');
});

test('initOldToggle sincroniza checks y etiquetas, recarga y responde al cambio de idioma una sola vez', () => {
    const w = cargar(`
        <input type="checkbox" id="c1"><label id="l1"></label>
        <input type="checkbox" id="c2"><label id="l2"></label>`);
    let idioma = 'es';
    w.traducir = (k, f) => (idioma === 'en' ? `EN:${k}` : f);
    const manager = { loadData: jest.fn() };
    const cfg = { flag: 'showOldX', checkIds: ['c1', 'c2'], labelIds: ['l1', 'l2'], manager, i18nPrefix: 'gastos' };

    w.TabUiCommonUtils.initOldToggle(cfg);
    w.TabUiCommonUtils.initOldToggle(cfg); // volver a entrar en la pestaña no duplica el listener de idioma
    expect(w.showOldX).toBe(false);
    expect(w.document.getElementById('l1').textContent).toBe('Mostrar antiguos');

    const c1 = w.document.getElementById('c1');
    c1.checked = true;
    c1.dispatchEvent(new w.Event('change'));
    expect(w.showOldX).toBe(true);
    expect(w.document.getElementById('c2').checked).toBe(true);
    expect(w.document.getElementById('l2').textContent).toBe('Ocultar antiguos');
    expect(manager.loadData).toHaveBeenCalled();

    idioma = 'en';
    const spy = jest.spyOn(w, 'traducir');
    w.document.dispatchEvent(new w.CustomEvent('idiomaActualizado'));
    expect(w.document.getElementById('l1').textContent).toBe('EN:gastos.ocultarAntiguos');
    expect(spy).toHaveBeenCalledTimes(2); // mostrar + ocultar, una sola vez
});
