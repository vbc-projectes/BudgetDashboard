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
