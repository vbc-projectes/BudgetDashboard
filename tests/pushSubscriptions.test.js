/**
 * ARQ-01 (D1): tabla push_subscriptions en un solo módulo (ruta y programador).
 */
jest.mock('../src/config/vapid', () => ({ webpush: { sendNotification: jest.fn() } }));
const { webpush } = require('../src/config/vapid');
const db = require('../src/config/database');
const { runMigrations } = require('../src/database/migrationRunner');
const suscripciones = require('../src/services/pushSubscriptions');
const { enviarPrueba } = require('../src/services/pushService');

const sub = (endpoint, p256dh = 'k') => ({ endpoint, keys: { p256dh, auth: 'a' } });

beforeAll(() => runMigrations());

test('guardar, renovar claves, existe y borrar', async () => {
    await suscripciones.asegurarTabla(db); // idempotente con la migración
    await suscripciones.guardar(db, sub('https://push/1'));
    await suscripciones.guardar(db, sub('https://push/1', 'k2'));
    expect(await suscripciones.listar(db)).toEqual([expect.objectContaining({ endpoint: 'https://push/1', p256dh: 'k2' })]);
    expect(await suscripciones.existe(db, 'https://push/1')).toBe(true);
    expect(await suscripciones.existe(db, undefined)).toBe(false);
    await suscripciones.borrar(db, 'https://push/1');
    expect(await suscripciones.listar(db)).toEqual([]);
});

test.each([
    [() => suscripciones.guardar(db, { endpoint: 'x', keys: { p256dh: 'k' } }), 'Suscripción inválida'],
    [() => suscripciones.guardar(db, undefined), 'Suscripción inválida'],
    [() => suscripciones.borrar(db, ''), 'endpoint requerido'],
])('datos inválidos → 400 (%#)', async (llamada, mensaje) => {
    await expect(llamada()).rejects.toMatchObject({ status: 400, message: mensaje });
});

test('enviarPrueba: sin suscripciones no envía; con una caducada la borra', async () => {
    await expect(enviarPrueba(db)).resolves.toEqual({ enviadas: 0, fallidas: 0, total: 0, motivo: 'sin-suscripciones' });

    await suscripciones.guardar(db, sub('https://push/viva'));
    await suscripciones.guardar(db, sub('https://push/caducada'));
    webpush.sendNotification.mockImplementation(async ({ endpoint }) => {
        if (endpoint.endsWith('caducada')) throw Object.assign(new Error('gone'), { statusCode: 410 });
    });
    const r = await enviarPrueba(db);
    expect(r).toMatchObject({ enviadas: 1, fallidas: 1, total: 2 });
    expect((await suscripciones.listar(db)).map(s => s.endpoint)).toEqual(['https://push/viva']);
});
