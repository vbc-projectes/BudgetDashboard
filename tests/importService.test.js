const db = require('../src/config/database');
const { dbRun, dbGet, dbAll } = require('../src/utils/dbHelpers');
const { runMigrations } = require('../src/database/migrationRunner');
const PuntualService = require('../src/services/PuntualService');
const { importBatch } = require('../src/services/ImportService');
const { validateImportItem } = require('../src/utils/validation');

describe('ImportService.importBatch', () => {
    let categoriaId;
    const puntuales = new PuntualService('gastos_puntuales');

    beforeAll(async () => {
        await runMigrations();
        await dbRun(db, "INSERT INTO categorias (nombre, tipo) VALUES ('Import test', 'gasto')");
        categoriaId = (await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Import test'")).id;
    });

    beforeEach(async () => {
        await dbRun(db, 'DELETE FROM gastos_puntuales');
    });

    const item = (over = {}) => ({ fecha: '2026-03-15', descripcion: 'Compra', monto: 12.5, categoria_id: categoriaId, ...over });

    test('lanza si no hay datos', async () => {
        await expect(importBatch(puntuales, [])).rejects.toThrow('No hay datos para importar');
        await expect(importBatch(puntuales, undefined)).rejects.toThrow('No hay datos para importar');
    });

    test('inserta todo el lote en una transacción', async () => {
        const r = await importBatch(puntuales, [item(), item({ descripcion: 'Otra' })]);
        expect(r).toMatchObject({ success: true, total: 2, exitosos: 2, fallidos: 0 });
        expect(await dbAll(db, 'SELECT * FROM gastos_puntuales')).toHaveLength(2);
    });

    test('si un movimiento no valida, no se inserta ninguno', async () => {
        const r = await importBatch(puntuales, [item(), item({ monto: -1 })]);
        expect(r.success).toBe(false);
        expect(r.error).toMatch(/monto inválido/);
        expect(r.detalles[1]).toMatchObject({ ok: false });
        expect(await dbAll(db, 'SELECT * FROM gastos_puntuales')).toHaveLength(0);
    });

    test('validate:false no valida', async () => {
        const r = await importBatch(puntuales, [item({ fecha: '2026-03-15', descripcion: 'x'.repeat(600) })], { validate: false });
        expect(r.success).toBe(true);
    });
});

describe('validateImportItem', () => {
    test.each([
        [{ monto: 0 }, /monto inválido/],
        [{ fecha: '2026-13-01' }, /mes fuera de rango/],
        [{ fecha: '2026-01-32' }, /día fuera de rango/],
        [{ fecha: '15/03/2026' }, /fecha inválida/],
        [{ descripcion: 'd'.repeat(501) }, /500/]
    ])('caso %# es inválido', (it, re) => {
        expect(() => validateImportItem(it)).toThrow(re);
    });

    test('acepta YYYY-MM y YYYY-MM-DD', () => {
        expect(() => validateImportItem({ monto: '3.5', fecha: '2026-03' })).not.toThrow();
        expect(() => validateImportItem({ fecha: '2026-03-31' })).not.toThrow();
    });
});

describe('ImportService deduplicación (gastos_reales)', () => {
    let categoriaId;
    const reales = new PuntualService('gastos_reales');
    const opts = { dedupTable: 'gastos_reales' };

    beforeAll(async () => {
        await runMigrations();
        await dbRun(db, "INSERT OR IGNORE INTO categorias (nombre, tipo) VALUES ('Dedup test', 'gasto')");
        categoriaId = (await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Dedup test'")).id;
    });

    beforeEach(async () => {
        await dbRun(db, 'DELETE FROM gastos_reales');
    });

    const mov = (over = {}) => ({ fecha: '2026-04-02', descripcion: 'Super', monto: 30, categoria_id: categoriaId, archivo_origen: 'extracto.csv', ...over });

    test('BUG-01: un lote nuevo se importa (no se marca como duplicado)', async () => {
        const r = await importBatch(reales, [mov(), mov({ descripcion: 'Farmacia' })], opts);
        expect(r).toMatchObject({ success: true, exitosos: 2 });
        expect(r.duplicados).toHaveLength(0);
        expect(await dbAll(db, 'SELECT * FROM gastos_reales')).toHaveLength(2);
    });

    test('BUG-02: reimportar el mismo lote omite los duplicados', async () => {
        await importBatch(reales, [mov(), mov({ descripcion: 'Farmacia' })], opts);
        const r = await importBatch(reales, [mov(), mov({ descripcion: 'Nuevo' })], opts);
        expect(r).toMatchObject({ success: true, exitosos: 1 });
        expect(r.duplicados).toHaveLength(1);
        expect(await dbAll(db, 'SELECT * FROM gastos_reales')).toHaveLength(3);
    });
});

describe('BaseService.add guarda notas (BUG-02)', () => {
    test('las notas del alta no se pierden', async () => {
        await runMigrations();
        await dbRun(db, "INSERT OR IGNORE INTO categorias (nombre, tipo) VALUES ('Notas test', 'gasto')");
        const { id } = await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Notas test'");
        await new PuntualService('gastos_puntuales').add({ fecha: '2026-05-01', descripcion: 'Con nota', monto: 5, categoria_id: id, notas: 'recordatorio' });
        const row = await dbGet(db, "SELECT notas FROM gastos_puntuales WHERE descripcion = 'Con nota'");
        expect(row.notas).toBe('recordatorio');
    });
});
