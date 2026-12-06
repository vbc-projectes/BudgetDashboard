/**
 * CAL-02/03/04: un dato no válido responde 400 (antes, según la ruta, 500 o
 * un error de SQL), con el mismo formato que el resto de errores.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dbe-val-'));
process.env.USERS_ROOT = tmp;
process.env.LOG_LEVEL = 'silent';

const { createApp } = require('../src/app');
const db = require('../src/config/database');

let server;
let base;
let cookie = '';

async function pedir(method, url, body) {
    const res = await fetch(base + url, {
        method,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
}

beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise(r => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}`;
    await pedir('POST', '/users/create', { name: 'Val' });
    await pedir('POST', '/users/select', { name: 'Val' });
    await pedir('POST', '/add/categoria', { nombre: 'Casa', tipo: 'gasto' });
});

afterAll(async () => {
    await new Promise(r => server.close(r));
    await db.__setDbPath(':memory:');
    await db.__closePool();
    fs.rmSync(tmp, { recursive: true, force: true });
});

test.each([
    ['POST', '/update/gasto_puntual', {}, 'ID es requerido'],                                  // CAL-02
    ['POST', '/update/gasto_puntual', { id: 1 }, 'No hay campos que actualizar'],              // CAL-03
    ['POST', '/update/gasto_mensual', { id: 1, desde: '2026-05', hasta: '2026-01' }, 'desde no puede ser posterior a hasta'],
    ['POST', '/add/gasto_puntual', { descripcion: 'x', monto: 'abc', categoria_id: 1, fecha: '2026-01-01' }, 'monto no es un número'],
    ['POST', '/delete/gasto_puntual', {}, 'ID es requerido'],
    ['PUT', '/bolsa/operaciones/1', { cantidad: 1 }, 'ticker, tipo, fecha, cantidad y precio_unitario son requeridos'], // CAL-04
    ['PUT', '/bolsa/operaciones/1', { ticker: 'AAA', tipo: 'regalo', fecha: '2026-01-01', cantidad: 1, precio_unitario: 1 }, 'tipo debe ser "compra" o "venta"']
])('%s %s %j → 400', async (method, url, body, mensaje) => {
    const r = await pedir(method, url, body);
    expect(r.status).toBe(400);
    expect(r.json.error).toBe(mensaje);
});

test('un alta válida sigue funcionando', async () => {
    const r = await pedir('POST', '/add/gasto_puntual', { descripcion: 'Luz', monto: 40, categoria_id: 1, fecha: '2026-01-05' });
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ success: true });
});
