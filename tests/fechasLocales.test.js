/**
 * BUG-23: "hoy" es el día local, no el de UTC. A las 00:30 en Madrid (23:30 UTC
 * del día anterior) toISOString() devolvía el día anterior.
 */
process.env.TZ = 'Europe/Madrid';

const db = require('../src/config/database');
const { runMigrations } = require('../src/database/migrationRunner');
const { dbGet } = require('../src/utils/dbHelpers');
const BolsaService = require('../src/services/BolsaService');
const { fechaLocal, mesLocal } = require('../src/utils/dates');

const MEDIANOCHE_Y_MEDIA = new Date('2026-03-31T22:30:00Z'); // 00:30 del 1 de abril en Madrid

beforeAll(async () => {
    await runMigrations();
    jest.useFakeTimers({ now: MEDIANOCHE_Y_MEDIA, doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
});

afterAll(() => jest.useRealTimers());

test('fechaLocal y mesLocal usan el calendario local', () => {
    expect(new Date().toISOString().slice(0, 10)).toBe('2026-03-31'); // lo que se hacía antes
    expect(fechaLocal()).toBe('2026-04-01');
    expect(mesLocal()).toBe('2026-04');
});

test('el precio de hoy se guarda con la fecha local', async () => {
    await new BolsaService().cacheTodayPrice('AAA', 10);
    const row = await dbGet(db, "SELECT fecha FROM ticker_history WHERE ticker = 'AAA'");
    expect(row.fecha).toBe('2026-04-01');
});
