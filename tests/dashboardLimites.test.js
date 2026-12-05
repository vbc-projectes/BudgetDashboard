/**
 * BUG-22: los totales de /resumen-periodos no se truncan con muchas filas y
 * /dashboard dice qué tablas llegaron al límite de filas.
 */
process.env.QUERY_LIMIT = '50';

const db = require('../src/config/database');
const { runMigrations } = require('../src/database/migrationRunner');
const { dbRun, dbGet } = require('../src/utils/dbHelpers');
const { withTransaction } = require('../src/utils/transaction');
const { getResumenPeriodos, getDashboardData } = require('../src/services/dashboardService');

const N = 1001;

beforeAll(async () => {
    await runMigrations();
    await dbRun(db, "INSERT INTO categorias (nombre, tipo) VALUES ('Fijos', 'gasto')");
    const { id } = await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Fijos'");
    await withTransaction(async (conn) => {
        for (let i = 0; i < N; i++) {
            await dbRun(conn, "INSERT INTO gastos_mensuales (descripcion, monto, categoria_id, desde, hasta) VALUES (?, 1, ?, '2000-01', '9999-12')", [`g${i}`, id]);
        }
    });
});

test('el gasto del mes suma todas las filas mensuales (sin LIMIT 1000)', async () => {
    const { gastos } = (await getResumenPeriodos())['1mes'];
    expect(gastos).toBeGreaterThan(0);
    expect(gastos % N).toBe(0); // N € por mes; con LIMIT 1000 serían 1000 € por mes
});

test('/dashboard marca las tablas que llegaron al límite', async () => {
    const data = await getDashboardData();
    expect(data.gastos_mensuales).toHaveLength(50);
    expect(data._truncado).toEqual(['gastos_mensuales']);
});
