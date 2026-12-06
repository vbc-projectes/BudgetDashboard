/**
 * BUG-50: /ahorros-mes contaba dos veces la retención de la cuenta remunerada
 * y la de los dividendos (una en impuesto_renta y otra dentro del bruto), así
 * que total_ingreso y ahorros salían inflados en esas dos retenciones.
 */
const db = require('../src/config/database');
const { runMigrations } = require('../src/database/migrationRunner');
const { dbRun, dbGet } = require('../src/utils/dbHelpers');
const { getAhorrosMes } = require('../src/services/dashboardService');

let mes;

beforeAll(async () => {
    await runMigrations();
    await dbRun(db, "INSERT INTO categorias (nombre, tipo) VALUES ('Sueldo', 'ingreso')");
    const { id } = await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Sueldo'");
    // Sueldo: 1000 bruto, 800 neto
    await dbRun(db, "INSERT INTO ingresos_puntuales (descripcion, monto, bruto, categoria_id, fecha) VALUES ('nómina', 800, 1000, ?, '2026-03-10')", [id]);
    // Cuenta remunerada con un 19 % de retención
    await dbRun(db, "INSERT INTO cuenta_remunerada (descripcion, monto, interes, retencion, categoria_id, desde, hasta) VALUES ('cr', 120000, 2, 19, ?, '2026-01', '9999-12')", [id]);
    // Dividendo: 100 bruto, 19 retenidos
    await dbRun(db, "INSERT INTO dividendos (ticker, fecha, importe_bruto, retencion) VALUES ('X', '2026-03-15', 100, 19)");
    [mes] = await getAhorrosMes('2026-03-01', '2026-03-31');
});

test('el ingreso bruto suma cada parte una vez', () => {
    expect(mes.retencion_cr).toBeGreaterThan(0);
    const brutoEsperado = 1000 + mes.cuentas_remuneradas + 100;
    expect(mes.total_ingreso).toBeCloseTo(brutoEsperado, 6);
});

test('impuesto_renta junta las tres retenciones y el neto es lo cobrado', () => {
    expect(mes.impuesto_renta).toBeCloseTo(200 + mes.retencion_cr + 19, 6);
    const netoEsperado = 800 + (mes.cuentas_remuneradas - mes.retencion_cr) + 81;
    expect(mes.ingresos_netos).toBeCloseTo(netoEsperado, 6);
    expect(mes.ahorros).toBeCloseTo(netoEsperado, 6); // sin gastos
});

test('lo mismo en /ahorros-mes-real (sin sueldo real: CR y dividendo)', async () => {
    const { getAhorrosMesReal } = require('../src/services/dashboardService');
    const [real] = await getAhorrosMesReal('2026-03-01', '2026-03-31');
    expect(real.retencion_cr).toBeGreaterThan(0);
    expect(real.total_ingreso).toBeCloseTo(real.cuentas_remuneradas + 100, 6);
    expect(real.ahorros).toBeCloseTo(real.cuentas_remuneradas - real.retencion_cr + 81, 6);
});
