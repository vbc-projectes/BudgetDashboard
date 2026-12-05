/**
 * Contrato frontend ↔ Electron: fetch(url) en el renderer → apiConfig.js →
 * preload.js → canal IPC → handler real (BD en memoria).
 *
 * Cada caso comprueba que una URL que usa el frontend llega al handler con sus
 * parámetros, igual que la ruta web equivalente.
 */
jest.mock('electron');

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const electron = require('electron');
const { runMigrations } = require('../src/database/migrationRunner');
const { registerIpcHandlers } = require('../src/ipc/ipcHandlers');
const CuentaRemuneradaService = require('../src/services/CuentaRemuneradaService');

let window;

beforeAll(async () => {
    await runMigrations();
    registerIpcHandlers();

    // preload.js real, con ipcRenderer conectado a los handlers registrados.
    let expuesto;
    electron.contextBridge = { exposeInMainWorld: (_k, api) => { expuesto = api; } };
    electron.ipcRenderer = {
        invoke: jest.fn(async (canal, ...args) => {
            const handler = electron.__handlers.get(canal);
            if (!handler) throw new Error(`Sin handler IPC: ${canal}`);
            return handler({}, ...args);
        })
    };
    jest.isolateModules(() => require('../preload.js'));

    window = new JSDOM('<!doctype html>', { runScripts: 'outside-only' }).window;
    window.electronAPI = expuesto;
    window.console.log = () => {};
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/apiConfig.js'), 'utf8'));
});

beforeEach(() => electron.ipcRenderer.invoke.mockClear());

/** Último canal IPC invocado y sus argumentos. */
function ultimaInvocacion() {
    const calls = electron.ipcRenderer.invoke.mock.calls;
    return calls[calls.length - 1];
}

test('BUG-10: /api/version devuelve la versión de package.json', async () => {
    const res = await window.fetch('/api/version');
    expect(res.ok).toBe(true);
    expect(await res.json()).toEqual({ version: require('../package.json').version });
});

test('BUG-09: anomalías respeta ?meses', async () => {
    const res = await window.fetch('/dashboard/anomalias?meses=3');
    expect(res.ok).toBe(true);
    expect(ultimaInvocacion()).toEqual(['dashboard-get-anomalias', 3]);
});

test('BUG-07: saldo diario de la CR pasa retencionDivPct hasta el servicio', async () => {
    const spy = jest.spyOn(CuentaRemuneradaService.prototype, 'getSaldoDiario').mockResolvedValue({ serie: [] });
    try {
        const res = await window.fetch('/bolsa/cuenta-remunerada/saldo-diario?retencionDivPct=19');
        expect(res.ok).toBe(true);
        expect(ultimaInvocacion()).toEqual(['bolsa-get-cr-saldo-diario', { retencionDivPct: '19' }]);
        expect(spy).toHaveBeenCalledWith(19);
    } finally {
        spy.mockRestore();
    }
});
