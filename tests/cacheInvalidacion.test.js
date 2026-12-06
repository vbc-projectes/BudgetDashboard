/**
 * ARQ-14: las cachés de los cálculos (panel, Inicio, cuenta remunerada) se
 * invalidan al escribir. Antes un cambio podía tardar hasta un minuto en verse
 * y la simulación de la CR dependía de llamar a mano a invalidateCache().
 */
const db = require('../src/config/database');
const { dbRun, dbGet } = require('../src/utils/dbHelpers');
const { runMigrations } = require('../src/database/migrationRunner');
const dashboardService = require('../src/services/dashboardService');
const PuntualService = require('../src/services/PuntualService');
const CuentaRemuneradaService = require('../src/services/CuentaRemuneradaService');
const CuentaRemuneradaCrudService = require('../src/services/CuentaRemuneradaCrudService');
const BolsaService = require('../src/services/BolsaService');

const mes = new Date().toISOString().slice(0, 7);
let categoriaId;

beforeAll(async () => {
    await runMigrations();
    await dbRun(db, "INSERT OR IGNORE INTO categorias (nombre, tipo) VALUES ('Cache', 'gasto')");
    categoriaId = (await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Cache'")).id;
});

afterEach(() => jest.restoreAllMocks());

test('un gasto nuevo se ve en el siguiente agregado del panel', async () => {
    const rango = [`${mes}-01`, `${mes}-31`];
    const gastos = async () => ((await dashboardService.getAhorrosMes(...rango)).find(m => m.mes === mes) || {}).total_gastos || 0;
    const antes = await gastos();

    await new PuntualService('gastos_puntuales').add({ fecha: `${mes}-02`, descripcion: 'x', monto: 25, categoria_id: categoriaId });
    expect(await gastos()).toBe(antes + 25);
});

test('la simulación de la CR se reutiliza hasta que se escribe (también desde Bolsa)', async () => {
    await new CuentaRemuneradaCrudService().add({ monto: 1000, interes: 2, categoria_id: categoriaId, desde: '2026-01', hasta: '9999-12', linked_to_bolsa: true });
    const simular = jest.spyOn(CuentaRemuneradaService.prototype, '_simular');
    const cr = new CuentaRemuneradaService();

    await cr.getSaldoHoy();
    await cr.getSaldoHoy();
    expect(simular).toHaveBeenCalledTimes(1);

    await new BolsaService().addOperacion({ ticker: 'AAA', empresa: 'A', tipo: 'compra', cantidad: 1, precio_unitario: 10, comision: 0, fecha: '2026-02-01' });
    await cr.getSaldoHoy();
    expect(simular).toHaveBeenCalledTimes(2);
});
