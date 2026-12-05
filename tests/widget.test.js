/**
 * BUG-06: el widget valora la bolsa a precio de mercado (antes llamaba a una
 * función inexistente y la valoraba siempre a coste).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dbe-widget-'));
process.env.USERS_ROOT = tmp;
process.env.LOG_LEVEL = 'error';
delete process.env.WIDGET_TOKEN;

jest.mock('../src/services/yahooFinanceService', () => ({
    getAssetPrice: jest.fn(async (t) => (t === 'AAA' ? { currentPrice: 20, currency: 'EUR' } : null)),
    obtenerTasaCambio: jest.fn(async () => 1),
    getHistoricalData: jest.fn(async () => []),
    getDividendEvents: jest.fn(async () => []),
    getAssetMetadata: jest.fn(async () => null)
}));

const { createApp } = require('../src/app');
const db = require('../src/config/database');
const { getUserPaths } = require('../src/config/userManager');
const { dbRun } = require('../src/utils/dbHelpers');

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
    await pedir('POST', '/users/create', { name: 'Wid' });
    expect((await pedir('POST', '/users/select', { name: 'Wid' })).status).toBe(200);

    const conn = db.__openDb(getUserPaths('Wid').dbPath);
    const op = 'INSERT INTO operaciones_bolsa (ticker, empresa, tipo, cantidad, precio_unitario, comision, fecha) VALUES (?,?,?,?,?,?,?)';
    await dbRun(conn, op, ['AAA', 'Con precio', 'compra', 10, 10, 0, '2026-01-02']);
    await dbRun(conn, op, ['BBB', 'Sin precio', 'compra', 4, 25, 0, '2026-01-02']);
});

afterAll(async () => {
    await new Promise(r => server.close(r));
    await db.__setDbPath(':memory:');
    await db.__closePool();
    fs.rmSync(tmp, { recursive: true, force: true });
});

test('la bolsa del widget usa el precio de mercado y, sin precio, el coste', async () => {
    const r = await pedir('GET', '/widget/summary');
    expect(r.status).toBe(200);
    // AAA: 10 × 20 (mercado) + BBB: 4 × 25 (coste, sin precio)
    expect(r.json.hucha_bolsa).toBe(300);
});
