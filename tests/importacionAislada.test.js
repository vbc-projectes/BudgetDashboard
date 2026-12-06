/**
 * ARQ-09 / BUG-41: importacion.core.js ya no deja nombres globales. Su
 * `const showAlert(mensaje, tipo)` tapaba el showAlert(mensaje, título) de
 * customModal.js para el resto de scripts: el título se perdía.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

function cargar() {
    const { window } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'http://localhost/' });
    window.console.debug = () => {};
    window.showAlert = jest.fn(); // el de customModal.js
    window.eval(leer('public/js/shared/fechas.js'));
    window.eval(leer('public/js/tabModules/utils/dashboardCoreUtils.js'));
    window.eval(leer('public/js/datosCompartidos.js'));
    // En un solo eval, como scripts clásicos de la misma página: así se ven
    // sus declaraciones de nivel superior.
    window.eval([
        leer('public/js/userStorage.js'),
        leer('public/js/tabModules/importacion/importacion.persistencia.js'),
        leer('public/js/tabModules/importacion/importacion.categorias.js'),
        leer('public/js/tabModules/importacion/importacion.wizard.js'),
        leer('public/js/tabModules/importacion/importacion.core.js'),
        "window.otroScript = () => showAlert('Guardado', 'Título');",
        "window.globalesFiltradas = ['parseDate', 'mostrarSeccion', 'showInfoToast', 'estadoImportacion']" +
        ".filter(n => { try { return typeof eval(n) !== 'undefined'; } catch (_) { return false; } });"
    ].join('\n;\n'));
    return window;
}

test('BUG-41: los demás scripts siguen usando el showAlert de customModal', () => {
    const window = cargar();
    try {
        window.otroScript();
        expect(window.showAlert).toHaveBeenCalledWith('Guardado', 'Título');
    } finally {
        window.close();
    }
});

test('ARQ-09: solo se exponen el arranque, el borrador y ImportacionBancaria', () => {
    const window = cargar();
    try {
        expect(typeof window.initImportacion).toBe('function');
        expect(typeof window.persistirBorradorImportacion).toBe('function');
        expect(Object.keys(window.ImportacionBancaria).sort())
            .toEqual(['generarGraficoEvolucionSaldo', 'initImportacion', 'persistirBorradorImportacion']);
        // estadoImportacion vive en window a propósito (sobrevive al cambio de pestaña)
        expect(window.globalesFiltradas).toEqual(['estadoImportacion']);
    } finally {
        window.close();
    }
});
