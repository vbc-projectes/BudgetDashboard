/**
 * BUG-25: transacciones simultáneas sobre la conexión global.
 * BUG-26: escrituras en segundo plano tras cambiar de usuario (de BD).
 */
jest.mock('../src/services/yahooFinanceService', () => ({
    getAssetMetadata: jest.fn()
}));

const fs = require('fs');
const os = require('os');
const path = require('path');
const db = require('../src/config/database');
const { dbRun, dbGet, dbAll } = require('../src/utils/dbHelpers');
const { runMigrations } = require('../src/database/migrationRunner');
const PuntualService = require('../src/services/PuntualService');
const BolsaService = require('../src/services/BolsaService');
const yahooFinanceService = require('../src/services/yahooFinanceService');
const { importBatch } = require('../src/services/ImportService');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dbe-conc-'));
const dbA = path.join(tmpDir, 'a.db');
const dbB = path.join(tmpDir, 'b.db');

async function useDb(file) {
    await db.__setDbPath(file);
    await runMigrations();
}

afterAll(async () => {
    await db.__setDbPath(':memory:');
    fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('BUG-25: dos importaciones simultáneas no chocan', async () => {
    await useDb(dbA);
    await dbRun(db, "INSERT INTO categorias (nombre, tipo) VALUES ('Conc', 'gasto')");
    const { id } = await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Conc'");
    const mov = (d) => ({ fecha: '2026-01-10', descripcion: d, monto: 1, categoria_id: id, archivo_origen: 'x.csv' });

    const [g, i] = await Promise.all([
        importBatch(new PuntualService('gastos_reales'), [mov('g1'), mov('g2'), mov('g3')], { dedupTable: 'gastos_reales' }),
        importBatch(new PuntualService('gastos_puntuales'), [mov('p1'), mov('p2')].map(({ archivo_origen, ...m }) => m))
    ]);
    expect(g.error).toBeUndefined();
    expect(i.error).toBeUndefined();
    expect(await dbAll(db, 'SELECT id FROM gastos_reales')).toHaveLength(3);
    expect(await dbAll(db, 'SELECT id FROM gastos_puntuales')).toHaveLength(2);
});

test('BUG-26: el metadato que llega tras cambiar de usuario no se escribe en la BD del otro usuario', async () => {
    await useDb(dbB);
    await useDb(dbA);

    let resolveMeta;
    yahooFinanceService.getAssetMetadata.mockReturnValue(new Promise(r => { resolveMeta = r; }));

    const bolsa = new BolsaService();
    await bolsa.addOperacion({ ticker: 'ACME', tipo: 'compra', fecha: '2026-01-02', cantidad: 1, precio_unitario: 10 });
    const { id } = await dbGet(db, "SELECT id FROM operaciones_bolsa WHERE ticker = 'ACME'");

    // En B hay una operación con el mismo id que no debe tocarse
    await db.__setDbPath(dbB);
    await dbRun(db, "INSERT INTO operaciones_bolsa (id, ticker, tipo, fecha, cantidad, precio_unitario) VALUES (?, 'OTRA', 'compra', '2026-01-02', 1, 1)", [id]);

    resolveMeta({ sector: 'Tech', tipo_activo: 'accion' });
    await new Promise(r => setTimeout(r, 50));

    // La conexión de A se cerró al cambiar: el UPDATE falla en silencio en vez de ir a B.
    expect((await dbGet(db, 'SELECT sector FROM operaciones_bolsa WHERE id = ?', [id])).sector).toBeNull();
});
