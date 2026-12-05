/**
 * BUG-36: un gasto mensual sin fin (hasta = '9999-12') hacía que el rango del
 * dashboard llegara al año 9999 y el navegador se colgaba pintando ~95.000 meses.
 */
const db = require('../src/config/database');
const { dbRun, dbGet } = require('../src/utils/dbHelpers');
const { runMigrations } = require('../src/database/migrationRunner');
const { getDashboardRangoFechas } = require('../src/services/dashboardService');

beforeAll(async () => {
    await runMigrations();
    await dbRun(db, "INSERT INTO categorias (nombre, tipo) VALUES ('Casa', 'gasto')");
});

afterEach(async () => {
    jest.useRealTimers();
    await dbRun(db, 'DELETE FROM gastos_mensuales');
});

test('un registro abierto no lleva el máximo a 9999-12: llega hasta hoy', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2026-12-05T12:00:00'));
    const { id } = await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Casa'");
    await dbRun(db, "INSERT INTO gastos_mensuales (descripcion, monto, categoria_id, desde, hasta) VALUES ('Alquiler', 700, ?, '2025-03', '9999-12')", [id]);

    expect(await getDashboardRangoFechas()).toEqual({ min: '2025-03', max: '2026-12-05' });
});

test('un registro cerrado en el futuro conserva su fin', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2026-12-05T12:00:00'));
    const { id } = await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Casa'");
    await dbRun(db, "INSERT INTO gastos_mensuales (descripcion, monto, categoria_id, desde, hasta) VALUES ('Préstamo', 200, ?, '2025-03', '2028-06')", [id]);
    await dbRun(db, "INSERT INTO gastos_mensuales (descripcion, monto, categoria_id, desde, hasta) VALUES ('Alquiler', 700, ?, '2025-03', '9999-12')", [id]);

    expect(await getDashboardRangoFechas()).toEqual({ min: '2025-03', max: '2028-06' });
});
