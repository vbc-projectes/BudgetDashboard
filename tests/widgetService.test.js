/**
 * ARQ-01 (D1): resumen del widget fuera de la ruta.
 */
jest.mock('../src/services/yahooFinanceService', () => ({
    getAssetPrice: jest.fn(async () => null),
    obtenerTasaCambio: jest.fn(async () => 1)
}));
const db = require('../src/config/database');
const { dbRun } = require('../src/utils/dbHelpers');
const { runMigrations } = require('../src/database/migrationRunner');
const CuentaRemuneradaService = require('../src/services/CuentaRemuneradaService');
const { getResumen, diasVentana } = require('../src/services/widgetService');

const HOY = new Date(2026, 5, 10); // 10-jun-2026, hora local

beforeAll(async () => {
    await runMigrations();
    await dbRun(db, 'INSERT INTO hucha (concepto, cantidad) VALUES (?, ?), (?, ?)', ['A', 100, 'B', 50.555]);
    await dbRun(db, "INSERT OR IGNORE INTO categorias (nombre, tipo) VALUES ('Hogar', 'gasto')");
    const gasto = "INSERT INTO gastos_puntuales (fecha, descripcion, monto, categoria_id) VALUES (?, ?, ?, (SELECT id FROM categorias WHERE nombre = 'Hogar'))";
    await dbRun(db, gasto, ['2026-06-09', 'Ayer', 1]);
    await dbRun(db, gasto, ['2026-06-12', 'Luz', 40]);
    await dbRun(db, gasto, ['2026-07-01', 'Seguro', 200.004]);
});

afterEach(() => jest.restoreAllMocks());

test.each([[undefined, 60], ['abc', 60], ['0', 60], ['-5', 60], ['15', 15], ['9999', 366]])('diasVentana(%p) = %p', (entrada, esperado) => {
    expect(diasVentana(entrada)).toBe(esperado);
});

test('próximos gastos dentro de la ventana y total de la hucha', async () => {
    jest.spyOn(CuentaRemuneradaService.prototype, 'getSaldoHoy').mockResolvedValue({ saldo: 1000 });
    const r = await getResumen({ dias: '30' }, HOY);
    expect(r.periodo).toBe('2026-06');
    expect(r.proximos_gastos.map(g => [g.descripcion, g.dias, g.categoria])).toEqual([['Luz', 2, 'Hogar'], ['Seguro', 21, 'Hogar']]);
    expect(r.total_proximos).toBe(240);
    expect(r).toMatchObject({ hucha_principal: 150.56, hucha_cr: 1000, hucha_bolsa: 0, total_hucha: 1150.56 });
});

test('una parte que falla cuenta como 0 y el resto sigue', async () => {
    jest.spyOn(CuentaRemuneradaService.prototype, 'getSaldoHoy').mockRejectedValue(new Error('sin cuenta'));
    const r = await getResumen({ dias: '1' }, HOY);
    expect(r).toMatchObject({ hucha_cr: 0, hucha_principal: 150.56, total_hucha: 150.56, proximos_gastos: [] });
});
