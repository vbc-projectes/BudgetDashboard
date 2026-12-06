/**
 * ARQ-01 (D1): PresupuestoService, usado por la ruta web y por el canal IPC.
 */
const db = require('../src/config/database');
const { dbRun } = require('../src/utils/dbHelpers');
const { runMigrations } = require('../src/database/migrationRunner');
const CategoriaService = require('../src/services/CategoriaService');
const PresupuestoService = require('../src/services/PresupuestoService');

const service = new PresupuestoService();
let luz, agua;

beforeAll(async () => {
    await runMigrations();
    await dbRun(db, 'DELETE FROM presupuestos_categoria');
    await dbRun(db, 'DELETE FROM categorias');
    const cats = new CategoriaService();
    await cats.add({ nombre: 'Luz', tipo: 'gasto' });
    await cats.add({ nombre: 'Agua', tipo: 'gasto' });
    ({ gastos: [agua, luz] } = await cats.getAgrupadas());
});

test('guardar crea una fila por categoría y la vuelve a usar', async () => {
    await expect(service.guardar({ categoria_id: String(luz.id), limite_mensual: '50' })).resolves.toEqual({ success: true });
    await service.guardar({ categoria_id: agua.id, limite_mensual: 30 });
    await service.guardar({ categoria_id: luz.id, limite_mensual: 60.5 });
    const filas = await service.getAll();
    expect(filas.map(p => [p.categoria, p.limite_mensual])).toEqual([['Agua', 30], ['Luz', 60.5]]);
});

test('actualizarLimite y delete por id', async () => {
    const [aguaP] = await service.getAll();
    await service.actualizarLimite(aguaP.id, { limite_mensual: '45' });
    expect((await service.getAll())[0].limite_mensual).toBe(45);
    await service.delete(aguaP.id);
    expect((await service.getAll()).map(p => p.categoria)).toEqual(['Luz']);
});

test.each([
    [() => service.guardar({ categoria_id: 1 }), 'categoria_id y limite_mensual son requeridos'],
    [() => service.guardar({ limite_mensual: 10 }), 'categoria_id y limite_mensual son requeridos'],
    [() => service.actualizarLimite(1, {}), 'limite_mensual es requerido'],
])('datos incompletos → 400 (%#)', async (llamada, mensaje) => {
    await expect(llamada()).rejects.toMatchObject({ status: 400, message: mensaje });
});

test('BUG-42: guardar con id y sin categoria_id cambia el límite de esa fila', async () => {
    const [p] = await service.getAll();
    await expect(service.guardar({ id: p.id, limite_mensual: 70 })).resolves.toEqual({ success: true });
    expect((await service.getAll())[0]).toMatchObject({ id: p.id, limite_mensual: 70 });
    await expect(service.guardar({ id: p.id })).rejects.toMatchObject({ status: 400 });
});
