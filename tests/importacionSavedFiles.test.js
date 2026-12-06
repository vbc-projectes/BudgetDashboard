/**
 * BUG-05: en web, guardar el extracto debe mandar el JSON que espera
 * /api/importacion/guardar ({ filename, contenido en base64 }), no FormData.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

function cargar({ electronAPI } = {}) {
    const dom = new JSDOM('<!doctype html><div id="listadoArchivos"></div>', { runScripts: 'outside-only' });
    const { window } = dom;
    window.traducir = k => k;
    window.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ success: true, filename: 'x' }) }));
    if (electronAPI) {
        // Como en la app: apiConfig.js cambia fetch por IPC (ARQ-03)
        window.electronAPI = electronAPI;
        window.console.debug = () => {};
        window.eval(fs.readFileSync(path.join(__dirname, '../public/js/apiConfig.js'), 'utf8'));
    }
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/tabModules/importacion/importacion.savedFiles.js'), 'utf8'));
    return window;
}

function ctx() {
    return {
        estadoImportacion: { datosRaw: [{ Fecha: '05/01/2026', Concepto: 'Café ñ', Importe: '-2,5' }] },
        showAlert: jest.fn(),
        showInfoToast: jest.fn(),
        showErrorToast: jest.fn(),
        cargarListadoArchivos: jest.fn()
    };
}

const decodificar = b64 => Buffer.from(b64, 'base64').toString('utf8');

test.each(['guardarArchivoActual', 'guardarDatosEnServidor'])('%s envía JSON con el CSV en base64 (web)', async (fn) => {
    const window = cargar();
    const c = ctx();
    await window.ImportacionSavedFiles[fn]('extracto enero.xlsx', c);

    expect(window.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = window.fetch.mock.calls[0];
    expect(url).toBe('/api/importacion/guardar');
    expect(init.headers['Content-Type']).toBe('application/json');
    const body = JSON.parse(init.body);
    expect(body.filename).toBe('extracto enero.csv');
    expect(decodificar(body.contenido)).toBe('Fecha,Concepto,Importe\n"05/01/2026","Café ñ","-2,5"');
    expect(c.cargarListadoArchivos).toHaveBeenCalled();
    expect(c.showErrorToast).not.toHaveBeenCalled();
});

test('en Electron, el mismo fetch llega al canal importSave (ARQ-03)', async () => {
    const importSave = jest.fn(async () => ({ success: true }));
    const window = cargar({ electronAPI: { importSave } });
    await window.ImportacionSavedFiles.guardarArchivoActual('a.csv', ctx());

    const [payload] = importSave.mock.calls[0];
    expect(payload.filename).toBe('a.csv');
    expect(decodificar(payload.contenido)).toContain('"Café ñ"');
});

test('un error del servidor se muestra al usuario', async () => {
    const window = cargar();
    window.fetch.mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'Nombre de archivo no válido' }) });
    const c = ctx();
    await window.ImportacionSavedFiles.guardarArchivoActual('a.csv', c);
    expect(c.showErrorToast).toHaveBeenCalledWith(expect.stringContaining('Nombre de archivo no válido'));
});
