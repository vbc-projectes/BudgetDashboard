/**
 * ARQ-01 (D1): CategoriaService, usado por la ruta web y por el canal IPC.
 */
const db = require('../src/config/database');
const { dbRun } = require('../src/utils/dbHelpers');
const { runMigrations } = require('../src/database/migrationRunner');
const CategoriaService = require('../src/services/CategoriaService');

const service = new CategoriaService();

beforeAll(async () => {
    await runMigrations();
    await dbRun(db, 'DELETE FROM categorias');
});

test('agrupa por tipo y ordena por nombre', async () => {
    await service.add({ nombre: '  Super ', tipo: 'gasto' });
    await service.add({ nombre: 'Alquiler', tipo: 'gasto' });
    await service.add({ nombre: 'Nómina', tipo: 'ingreso' });
    await service.add({ nombre: 'IRPF', tipo: 'impuestos' });
    const r = await service.getAgrupadas();
    expect(r.gastos.map(c => c.nombre)).toEqual(['Alquiler', 'Super']);
    expect(r.ingresos.map(c => c.nombre)).toEqual(['Nómina']);
    expect(r.impuestos.map(c => c.nombre)).toEqual(['IRPF']);
});

test.each([
    [{ tipo: 'gasto' }, 'Nombre y tipo son requeridos'],
    [{ nombre: 'X', tipo: 'otro' }, 'Tipo de categoría inválido'],
    [{ nombre: 'Super', tipo: 'gasto' }, 'La categoría ya existe para este tipo'],
])('alta inválida %j → 400 "%s"', async (datos, mensaje) => {
    await expect(service.add(datos)).rejects.toMatchObject({ status: 400, message: mensaje });
});

test('editar y borrar', async () => {
    const { gastos } = await service.getAgrupadas();
    const super_ = gastos.find(c => c.nombre === 'Super');
    await expect(service.update({ id: super_.id, nombre: 'Supermercado ' })).resolves.toEqual({ success: true, message: 'Categoría actualizada' });
    await expect(service.delete({ id: gastos.find(c => c.nombre === 'Alquiler').id })).resolves.toMatchObject({ success: true });
    expect((await service.getAgrupadas()).gastos.map(c => c.nombre)).toEqual(['Supermercado']);
    await expect(service.update({ id: super_.id })).rejects.toMatchObject({ status: 400 });
    await expect(service.delete({})).rejects.toMatchObject({ status: 400 });
});
