/**
 * TST-03 / TST-05: la app Express real (server.js sin listen fijo), con
 * sesión, middlewares, orden de montaje y BD de un usuario en una carpeta
 * temporal. Cubre las rutas que no tenían tests de HTTP: movimientos de
 * routeFactory, hucha y sub-huchas, bolsa, precios, presupuestos, ajustes,
 * push y copia de seguridad. Yahoo Finance se sustituye para no ir a la red.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dbe-http-'));
process.env.USERS_ROOT = tmp;
process.env.LOG_LEVEL = 'error';

jest.mock('../src/services/yahooFinanceService', () => ({
    ...jest.requireActual('../src/services/yahooFinanceService'),
    getAssetPrice: jest.fn(async ticker => {
        if (ticker === 'ROTO') throw new Error('sin red');
        return { ticker, currentPrice: 12.5, currency: 'EUR' };
    }),
    getHistoricalData: jest.fn(async (ticker, period) => ({ ticker, period, currency: 'EUR', data: [{ date: '2026-11-02', close: 11 }] })),
    getAssetMetadata: jest.fn(async () => null),
    getDividendEvents: jest.fn(async () => [])
}));

const { createApp } = require('../src/app');
const db = require('../src/config/database');

let server, base;

beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise(r => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
    await new Promise(r => server.close(r));
    await db.__setDbPath(':memory:');
    await db.__closePool();
    fs.rmSync(tmp, { recursive: true, force: true });
});

/** Cliente con su cookie de sesión, como un navegador. */
function navegador() {
    let cookie = '';
    return async function pedir(method, url, body) {
        const res = await fetch(base + url, {
            method,
            headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        const set = res.headers.get('set-cookie');
        if (set) cookie = set.split(';')[0];
        const tipo = res.headers.get('content-type') || '';
        const datos = tipo.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
        return { status: res.status, datos, tipo };
    };
}

let pedir;
let categoriaGasto;

beforeAll(async () => {
    pedir = navegador();
    expect((await pedir('POST', '/users/create', { name: 'http' })).status).toBe(200);
    expect((await pedir('POST', '/users/select', { name: 'http' })).status).toBe(200);
    await pedir('POST', '/add/categoria', { nombre: 'Casa', tipo: 'gasto' });
    const cats = (await pedir('GET', '/categorias')).datos;
    categoriaGasto = (Array.isArray(cats) ? cats : cats.gastos).find(c => c.nombre === 'Casa').id;
});

describe('sesión y montaje (TST-05)', () => {
    test('sin sesión, las rutas de datos responden 401', async () => {
        const anonimo = navegador();
        for (const url of ['/dashboard', '/hucha', '/bolsa/posiciones', '/backup/download']) {
            expect([url, (await anonimo('GET', url)).status]).toEqual([url, 401]);
        }
    });

    test('rutas fijas y con parámetro de sub-huchas no se pisan', async () => {
        const puntuales = await pedir('GET', '/sub_huchas/puntuales');
        const resumen = await pedir('GET', '/hucha/resumen');
        const deUna = await pedir('GET', '/sub_huchas/999/puntuales');
        expect([puntuales.status, resumen.status, deUna.status]).toEqual([200, 200, 200]);
        expect(Array.isArray(puntuales.datos)).toBe(true);
        expect(resumen.datos).toHaveProperty('total');
        expect(deUna.datos).toEqual([]);
    });

    test('un error de validación es 400 con mensaje, no 500', async () => {
        const r = await pedir('POST', '/add/gasto_puntual', { fecha: '2026-11-03', descripcion: 'x', monto: 'abc', categoria_id: categoriaGasto });
        expect(r.status).toBe(400);
        expect(r.datos.error).toEqual(expect.any(String));
    });
});

test('movimientos: alta, edición y borrado por HTTP (routeFactory)', async () => {
    const alta = await pedir('POST', '/add/gasto_puntual', { fecha: '2026-11-03', descripcion: 'Luz', monto: 60, categoria_id: categoriaGasto });
    expect(alta.status).toBe(200);
    const fila = () => pedir('GET', '/dashboard').then(r => r.datos.gastos_puntuales.find(g => g.descripcion.startsWith('Luz')));
    const { id } = await fila();

    await pedir('POST', '/update/gasto_puntual', { id, fecha: '2026-11-03', descripcion: 'Luz nov', monto: 65, categoria_id: categoriaGasto });
    expect(await fila()).toEqual(expect.objectContaining({ id, descripcion: 'Luz nov', monto: 65 }));

    const mensual = await pedir('POST', '/add/gasto_mensual', { desde: '2026-01', hasta: '9999-12', descripcion: 'Alquiler', monto: 700, categoria_id: categoriaGasto });
    expect(mensual.status).toBe(200);
    const meses = (await pedir('GET', '/ahorros-mes?desde=2026-10-01&hasta=2026-11-30')).datos;
    expect(meses.find(m => m.mes === '2026-11').gastos).toBeCloseTo(765);

    await pedir('POST', '/delete/gasto_puntual', { id });
    expect(await fila()).toBeUndefined();
});

test('hucha y sub-huchas', async () => {
    expect((await pedir('POST', '/add/hucha', { concepto: 'Colchón', cantidad: 1000 })).status).toBe(200);
    expect((await pedir('GET', '/hucha')).datos).toEqual([expect.objectContaining({ concepto: 'Colchón', cantidad: 1000 })]);

    const sub = await pedir('POST', '/add/sub_hucha', { nombre: 'Viaje', aportacion_inicial: 100, aportacion_mensual: 50, desde: '2026-01', hasta: '9999-12' });
    expect(sub.status).toBe(200);
    const subs = (await pedir('GET', '/sub_huchas')).datos;
    const viaje = subs.find(s => s.nombre === 'Viaje');
    expect(viaje).toBeDefined();

    expect((await pedir('POST', '/add/sub_hucha_puntual', { sub_hucha_id: viaje.id, fecha: '2026-11-01', monto: 25, descripcion: 'extra' })).status).toBe(200);
    expect((await pedir('GET', `/sub_huchas/${viaje.id}/puntuales`)).datos).toEqual([expect.objectContaining({ monto: 25 })]);

    // ARQ-06/07: el saldo y el total los calcula el servidor
    // inicial + 3 meses (feb, mar, abr); la puntual de noviembre aún no cuenta
    const enAbril = (await pedir('GET', '/sub_huchas?mes=2026-04')).datos.find(s => s.id === viaje.id);
    expect(enAbril.saldo).toBe(250);
    const { datos: resumen } = await pedir('GET', '/hucha/resumen?mes=2026-11');
    expect(resumen.manual).toBe(1000);
    expect(resumen.total).toBe(resumen.manual + resumen.cuenta_remunerada.saldo + resumen.bolsa);
    expect(resumen.sub_huchas.find(s => s.id === viaje.id).saldo).toBe(100 + 10 * 50 + 25);

    await pedir('POST', '/delete/sub_hucha', { id: viaje.id });
    expect((await pedir('GET', '/sub_huchas')).datos.find(s => s.nombre === 'Viaje')).toBeUndefined();
});

test('bolsa: operaciones, posiciones y resumen', async () => {
    const compra = await pedir('POST', '/bolsa/operaciones', { ticker: 'acme', tipo: 'compra', fecha: '2026-10-01', cantidad: 10, precio_unitario: 10, comision: 1 });
    expect(compra.status).toBe(200);
    const ops = (await pedir('GET', '/bolsa/operaciones')).datos;
    const op = ops.find(o => o.ticker === 'ACME');
    expect(op).toBeDefined();

    expect((await pedir('GET', '/bolsa/posiciones')).datos).toEqual([expect.objectContaining({ ticker: 'ACME', cantidad: 10 })]);

    expect((await pedir('PUT', `/bolsa/operaciones/${op.id}`, { ...op, cantidad: 4 })).status).toBe(200);
    expect((await pedir('GET', '/bolsa/posiciones')).datos[0].cantidad).toBe(4);

    const resumen = await pedir('GET', '/bolsa/resumen');
    expect(resumen.status).toBe(200);
    expect((await pedir('GET', '/bolsa/estadisticas')).status).toBe(200);

    const mala = await pedir('POST', '/bolsa/operaciones', { ticker: 'ACME', tipo: 'regalo', fecha: '2026-10-01', cantidad: 1, precio_unitario: 1 });
    expect(mala.status).toBe(400);

    expect((await pedir('DELETE', `/bolsa/operaciones/${op.id}`)).status).toBe(200);
    expect((await pedir('GET', '/bolsa/posiciones')).datos).toEqual([]);
});

test('precios: ticker en mayúsculas, histórico y fallo sin red', async () => {
    expect((await pedir('GET', '/asset-price/acme')).datos).toEqual({ ticker: 'ACME', currentPrice: 12.5, currency: 'EUR' });
    expect((await pedir('GET', '/asset-price/roto')).datos).toEqual(expect.objectContaining({ ticker: 'ROTO', currentPrice: null, unavailable: true }));
    expect((await pedir('GET', '/asset-history/acme?period=1m')).datos).toEqual(expect.objectContaining({ ticker: 'ACME', period: '1m' }));
});

test('presupuestos y ajustes clave-valor', async () => {
    expect((await pedir('POST', '/presupuestos', { categoria_id: categoriaGasto, limite_mensual: 300 })).status).toBe(200);
    const [p] = (await pedir('GET', '/presupuestos')).datos;
    expect(p).toEqual(expect.objectContaining({ categoria_id: categoriaGasto, limite_mensual: 300 }));
    expect((await pedir('PUT', `/presupuestos/${p.id}`, { limite_mensual: 350 })).status).toBe(200);
    expect((await pedir('GET', '/presupuestos')).datos[0].limite_mensual).toBe(350);
    expect((await pedir('DELETE', `/presupuestos/${p.id}`)).status).toBe(200);

    expect((await pedir('POST', '/settings/tema', { value: 'verde' })).status).toBe(200);
    expect((await pedir('GET', '/settings/tema')).datos).toEqual({ key: 'tema', value: 'verde' });
    expect((await pedir('POST', '/settings/tema', {})).status).toBe(400);
});

test('push: suscripción, estado y baja', async () => {
    expect((await pedir('GET', '/push/vapid-public-key')).status).toBe(200);
    expect((await pedir('POST', '/push/subscribe', { subscription: { nada: 1 } })).status).toBe(400);
    const sub = { endpoint: 'https://push.example/abc', keys: { p256dh: 'k', auth: 'a' } };
    expect((await pedir('POST', '/push/subscribe', { subscription: sub })).status).toBe(200);
    expect((await pedir('GET', `/push/status?endpoint=${encodeURIComponent(sub.endpoint)}`)).datos).toEqual({ subscribed: true });
    expect((await pedir('POST', '/push/unsubscribe', { endpoint: sub.endpoint })).status).toBe(200);
    expect((await pedir('GET', `/push/status?endpoint=${encodeURIComponent(sub.endpoint)}`)).datos).toEqual({ subscribed: false });
});

test('copia de seguridad: el fichero SQLite del usuario de la sesión', async () => {
    const r = await pedir('GET', '/backup/download');
    expect(r.status).toBe(200);
    expect(r.datos.subarray(0, 15).toString()).toBe('SQLite format 3');
});

test('BUG-45: los datos inválidos de hucha, sub-huchas, importación y dashboard son 400, no 500', async () => {
    const casos = [
        ['POST', '/add/hucha', { concepto: 'x', cantidad: 0 }],
        ['POST', '/update/hucha', { concepto: 'x' }],
        ['POST', '/delete/hucha', {}],
        ['POST', '/add/sub_hucha', { nombre: 'x', desde: '2026-05', hasta: '2026-01' }],
        ['POST', '/add/sub_hucha_puntual', { sub_hucha_id: 1, fecha: '2026-11-01' }],
        ['POST', '/delete/sub_hucha_puntual', {}],
        ['POST', '/import/gasto_puntual', { gastos: [] }],
        ['GET', '/ahorros-mes'],
        ['GET', '/ahorros-mes?desde=2026-01-01'],
        ['GET', '/categorias-periodo'],
    ];
    const resultado = [];
    for (const [m, url, body] of casos) {
        const r = await pedir(m, url, body);
        resultado.push(`${m} ${url} → ${r.status}${r.datos?.error ? '' : ' (sin mensaje)'}`);
    }
    expect(resultado).toEqual(casos.map(([m, url]) => `${m} ${url} → 400`));
});
