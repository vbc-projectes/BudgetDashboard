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

test('REN-03: /sub_huchas/puntuales devuelve las aportaciones de todas las sub-huchas', async () => {
    const alta = (url, body) => window.fetch(url, { method: 'POST', body: JSON.stringify(body) });
    await alta('/add/sub_hucha', { nombre: 'Viaje', desde: '2026-01', hasta: '9999-12', aportacion_inicial: 0, aportacion_mensual: 0 });
    await alta('/add/sub_hucha', { nombre: 'Coche', desde: '2026-01', hasta: '9999-12', aportacion_inicial: 0, aportacion_mensual: 0 });
    const huchas = await (await window.fetch('/sub_huchas')).json();
    for (const sh of huchas) await alta('/add/sub_hucha_puntual', { sub_hucha_id: sh.id, fecha: '2026-02-01', monto: 10 });

    electron.ipcRenderer.invoke.mockClear();
    const res = await window.fetch('/sub_huchas/puntuales');
    expect(res.ok).toBe(true);
    expect(ultimaInvocacion()).toEqual(['get-sub-huchas-puntuales']);
    const todas = await res.json();
    expect(new Set(todas.map(p => p.sub_hucha_id))).toEqual(new Set(huchas.map(h => h.id)));
});

test('BUG-42: PUT /presupuestos/:id cambia el límite también en Electron', async () => {
    const alta = (url, body, method = 'POST') => window.fetch(url, { method, body: JSON.stringify(body) });
    await alta('/add/categoria', { nombre: 'Presupuesto BUG-42', tipo: 'gasto' });
    const { gastos } = await (await window.fetch('/categorias')).json();
    const cat = gastos.find(c => c.nombre === 'Presupuesto BUG-42');
    await alta('/presupuestos', { categoria_id: cat.id, limite_mensual: 100 });
    const leer = async () => (await (await window.fetch('/presupuestos')).json()).find(p => p.categoria_id === cat.id);
    const { id } = await leer();

    const res = await alta('/presupuestos/' + id, { limite_mensual: 80 }, 'PUT');
    expect(res.ok).toBe(true);
    expect(await leer()).toMatchObject({ id, limite_mensual: 80 });
});
