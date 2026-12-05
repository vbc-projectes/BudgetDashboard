/**
 * ARQ-09: presets de mapeo y categorías recordadas, por usuario (CAL-11).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

function ventana(usuario = 'Ana') {
    const { window } = new JSDOM('<!doctype html>', { runScripts: 'outside-only', url: 'http://localhost/' });
    window.eval([
        `var activeUser = ${JSON.stringify(usuario)};`,
        leer('public/js/userStorage.js'),
        leer('public/js/tabModules/importacion/importacion.persistencia.js')
    ].join('\n;\n'));
    return window;
}

test('presets: por usuario y adoptando los guardados sin usuario', () => {
    const window = ventana('Ana');
    try {
        window.localStorage.setItem('importacionBancaria.presets.v1', '[{"id":"viejo"}]');
        const p = window.ImportacionPersistencia;
        expect(p.obtenerPresets()).toEqual([{ id: 'viejo' }]);
        p.guardarPresets([{ id: 'a' }]);
        expect(window.localStorage.getItem('u:Ana:importacionBancaria.presets.v1')).toBe('[{"id":"a"}]');
        expect(window.localStorage.getItem('importacionBancaria.presets.v1')).toBeNull();
        p.guardarPresets('no es lista');
        expect(p.obtenerPresets()).toEqual([]);
    } finally {
        window.close();
    }
});

test('recordarCategorias: solo conceptos con tipo y categoría; conserva lo anterior', () => {
    const window = ventana();
    try {
        const p = window.ImportacionPersistencia;
        p.recordarCategorias({ luz: '3' }, { luz: { tipo: 'gasto' } });
        p.recordarCategorias(
            { nomina: 7, sinMeta: 1, sinCategoria: '' },
            { nomina: { tipo: 'ingreso' }, sinCategoria: { tipo: 'gasto' } }
        );
        expect(p.obtenerRevision()).toEqual({ gasto: { luz: 3 }, ingreso: { nomina: 7 } });
    } finally {
        window.close();
    }
});

test('JSON dañado o con otra forma: valores vacíos', () => {
    const window = ventana();
    try {
        window.localStorage.setItem('u:Ana:importacionBancaria.presets.v1', '{roto');
        window.localStorage.setItem('u:Ana:importacionBancaria.conceptCategoryReview.v1', '[1,2]');
        expect(window.ImportacionPersistencia.obtenerPresets()).toEqual([]);
        expect(window.ImportacionPersistencia.obtenerRevision()).toEqual({});
    } finally {
        window.close();
    }
});
