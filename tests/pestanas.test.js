/**
 * ARQ-12 / CAL-10: cada botón de pestaña de index.html tiene plantilla y un
 * arranque init{Pestaña}() que existe y que loadTab llama.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const raiz = path.join(__dirname, '..', 'public');
const leer = rel => fs.readFileSync(path.join(raiz, rel), 'utf8');

const pestanas = [...new Set([...leer('index.html').matchAll(/data-tab="([^"]+)"/g)].map(m => m[1]))];
const mainJs = leer('main.js');
const registro = Object.fromEntries(
    [...mainJs.matchAll(/^\s{4}(\w+):\s+\{ init: \(\) => [^\n]*?\b(init\w+)\(\)/gm)].map(m => [m[1], m[2]])
);

function ficherosJs(dir = raiz) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) return e.name === 'vendor' ? [] : ficherosJs(p);
        return e.name.endsWith('.js') && !e.name.endsWith('.min.js') ? [p] : [];
    });
}
const fuentes = ficherosJs().map(p => fs.readFileSync(p, 'utf8'));
const defineFuncion = nombre => {
    const re = new RegExp(`(function\\s+${nombre}\\b|window\\.${nombre}\\s*=)`);
    return fuentes.some(src => re.test(src));
};

test('el registro cubre exactamente las pestañas de index.html', () => {
    expect(Object.keys(registro).sort()).toEqual([...pestanas].sort());
});

test.each(pestanas)('%s: plantilla y función de arranque definida', (tab) => {
    expect(fs.existsSync(path.join(raiz, 'Pestañas', tab, `${tab}.html`))).toBe(true);
    expect(registro[tab]).toMatch(/^init[A-Z]/);
    expect(defineFuncion(registro[tab])).toBe(true);
});

test.each(pestanas)('loadTab(%s) pide su plantilla y llama a su init', async (tab) => {
    const { window } = new JSDOM(`<!doctype html><button class="tablink" data-tab="${tab}"></button><div id="tab-content"></div>`, {
        runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost/',
        // El arranque de main.js (DOMContentLoaded) necesita módulos que aquí no se cargan.
        virtualConsole: new VirtualConsole().sendTo(console, { omitJSDOMErrors: true })
    });
    try {
        window.console.debug = () => {};
        window.scrollTo = () => {};
        window.fetch = jest.fn(async () => ({ ok: true, text: async () => '<p></p>' }));
        window.eval(mainJs);
        window[registro[tab]] = jest.fn(async () => {});
        window.initTableSearchers = jest.fn();

        await window.loadTab(tab);
        expect(window.fetch).toHaveBeenCalledWith(`Pestañas/${tab}/${tab}.html`);
        expect(window[registro[tab]]).toHaveBeenCalledTimes(1);
    } finally {
        window.close();
    }
});
