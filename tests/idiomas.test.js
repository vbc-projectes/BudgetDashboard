/**
 * Gestor de idiomas del frontend (public/idiomas/idiomas.js) cargado en un DOM real.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const IDIOMAS = path.join(__dirname, '../public/idiomas');

async function cargar(idioma = 'es', extra = '') {
    const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { runScripts: 'outside-only', url: 'http://localhost/' });
    const { window } = dom;
    if (window.document.readyState === 'loading') {
        await new Promise(r => window.document.addEventListener('DOMContentLoaded', r));
    }
    window.console.log = () => {};
    window.console.warn = () => {};
    window.localStorage.setItem('idioma', idioma);
    for (const f of ['es.js', 'en.js', 'fr.js', 'idiomas.js']) {
        window.eval(fs.readFileSync(path.join(IDIOMAS, f), 'utf8'));
    }
    if (extra) window.eval(extra);
    return window;
}

test('BUG-28: gestorIdiomas es accesible como window.gestorIdiomas', async () => {
    const w = await cargar('en');
    expect(w.gestorIdiomas).toBeDefined();
    expect(w.gestorIdiomas.idiomaActual).toBe('en');
});

test('BUG-29: una clave que falta en el idioma activo cae al español', async () => {
    const w = await cargar('fr', "TRADUCCIONES.es.__test = { soloEs: 'Sólo en español' };");
    expect(w.gestorIdiomas.obtenerTexto('__test.soloEs')).toBe('Sólo en español');
});

test('BUG-29: traducir() usa el texto de respaldo si la clave no existe en ningún idioma', async () => {
    const w = await cargar('en');
    expect(w.traducir('no.existe', 'Respaldo')).toBe('Respaldo');
    expect(w.traducir('no.existe')).toBe('no.existe');
    expect(w.traducir('app.titulo', 'x')).toBe('Economic Dashboard');
});

test('MUE-11: un solo namespace impuestos, con todas sus claves en los 6 idiomas', () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    for (const l of ['es', 'en', 'ca', 'pt', 'fr', 'eu']) {
        window.eval(fs.readFileSync(path.join(IDIOMAS, `${l}.js`), 'utf8'));
    }
    const pestana = path.join(__dirname, '../public/tabs/impuestos');
    const codigo = ['impuestos.html', 'impuestos.js'].map(f => fs.readFileSync(path.join(pestana, f), 'utf8')).join('\n');
    const usadas = [...new Set([...codigo.matchAll(/['"]impuestos\.(\w+)['"]/g)].map(m => m[1]))];
    expect(usadas.length).toBeGreaterThan(5);
    expect(codigo).not.toMatch(/['"]taxes\./);
    for (const [idioma, textos] of Object.entries(window.TRADUCCIONES)) {
        expect([idioma, textos.taxes]).toEqual([idioma, undefined]);
        expect([idioma, usadas.filter(c => !textos.impuestos?.[c])]).toEqual([idioma, []]);
    }
    window.close();
});

test('versión móvil: cada clave movil.* que usan sus páginas y Ajustes está en los 6 idiomas', () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    for (const l of ['es', 'en', 'ca', 'pt', 'fr', 'eu']) {
        window.eval(fs.readFileSync(path.join(IDIOMAS, `${l}.js`), 'utf8'));
    }
    const leerPublic = rel => fs.readFileSync(path.join(__dirname, '../public', rel), 'utf8');
    const html = ['movil/index.html', 'tabs/ajustes/ajustes.html'].map(leerPublic).join('\n');
    const js = leerPublic('movil/movil.js'); // t('clave') = traducir('movil.clave')
    const usadas = [...new Set([
        ...[...html.matchAll(/data-i18n[\w-]*="movil\.(\w+)"/g)].map(m => m[1]),
        ...[...js.matchAll(/\bt\('(\w+)'/g)].map(m => m[1])
    ])];
    expect(usadas.length).toBeGreaterThan(30);
    for (const [idioma, textos] of Object.entries(window.TRADUCCIONES)) {
        expect([idioma, usadas.filter(c => !textos.movil?.[c])]).toEqual([idioma, []]);
    }
    window.close();
});
