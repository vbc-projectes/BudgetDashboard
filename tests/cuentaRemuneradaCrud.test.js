/**
 * ARQ-01 (D1): CuentaRemuneradaCrudService, usado por la ruta web y por IPC.
 */
const db = require('../src/config/database');
const { dbRun, dbGet } = require('../src/utils/dbHelpers');
const { runMigrations } = require('../src/database/migrationRunner');
const CuentaRemuneradaService = require('../src/services/CuentaRemuneradaService');
const CuentaRemuneradaCrudService = require('../src/services/CuentaRemuneradaCrudService');

const cr = new CuentaRemuneradaCrudService();
let categoriaId;

beforeAll(async () => {
    await runMigrations();
    await dbRun(db, 'DELETE FROM cuenta_remunerada');
    await dbRun(db, "INSERT OR IGNORE INTO categorias (nombre, tipo) VALUES ('Intereses CR', 'ingreso')");
    categoriaId = (await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Intereses CR'")).id;
});

afterEach(() => jest.restoreAllMocks());

const nueva = extra => ({ monto: 1000, aportacion_mensual: 0, interes: 2, categoria_id: categoriaId, desde: '2026-01', hasta: '2026-12', ...extra });

test('alta: descripción generada si viene vacía y solo una cuenta vinculada', async () => {
    const invalidar = jest.spyOn(CuentaRemuneradaService, 'invalidateCache');
    await cr.add(nueva({ descripcion: 'A', linked_to_bolsa: true }));
    await cr.add(nueva({ descripcion: '  ', linked_to_bolsa: true }));
    expect(invalidar).toHaveBeenCalledTimes(2);

    const cuentas = await cr.getAll();
    expect(cuentas).toHaveLength(2);
    expect(cuentas.filter(c => c.linked_to_bolsa === 1)).toHaveLength(1);
    expect(cuentas.every(c => c.descripcion.trim())).toBe(true);
});

test('cambio: categoría por nombre, conserva la descripción y no toca el vínculo si no viene', async () => {
    const [cuenta] = (await cr.getAll()).filter(c => c.descripcion === 'A');
    await cr.update({ id: cuenta.id, categoria: 'Intereses CR', monto: 1500, desde: '2026-01', hasta: '2026-12', retencion: '19' });
    const fila = await dbGet(db, 'SELECT * FROM cuenta_remunerada WHERE id = ?', [cuenta.id]);
    expect(fila).toMatchObject({ descripcion: 'A', monto: 1500, retencion: 19, categoria_id: categoriaId, linked_to_bolsa: cuenta.linked_to_bolsa });
});

test.each([
    [() => cr.add({ categoria_id: 1, desde: '2026-01' }), 'Monto, categoría y desde son requeridos'],
    [() => cr.update({ categoria_id: 1 }), 'ID es requerido'],
    [() => cr.update({ id: 1, categoria: 'No existe' }), 'Categoría no encontrada'],
    [() => cr.update({ id: 1 }), 'Categoría es requerida'],
    [() => cr.delete({}), 'ID es requerido'],
    [() => cr.setLink({ linked: true }), 'ID requerido'],
])('validación → 400 (%#)', async (llamada, mensaje) => {
    await expect(llamada()).rejects.toMatchObject({ status: 400, message: mensaje });
});

test.each([
    ['aportaciones', { desde: '2026-03', cantidad: 50 }, { desde: '2026-03', cantidad: 50 }, { desde: '2026-03' }],
    ['ajustes', { fecha: '2026-02-10', saldo: 990 }, { fecha: '2026-02-10', saldo: 990, descripcion: null }, { saldo: 990 }],
    ['tiposInteres', { desde: '2026-04', interes: 1.5 }, { desde: '2026-04', interes: 1.5 }, { interes: 1.5 }],
])('tabla hija %s: añadir, listar, borrar y validar', async (nombre, datos, esperado, incompletos) => {
    const [cuenta] = await cr.getAll();
    const invalidar = jest.spyOn(CuentaRemuneradaService, 'invalidateCache');

    await cr.anadir(nombre, cuenta.id, datos);
    const filas = await cr.listar(nombre, cuenta.id);
    expect(filas).toEqual([expect.objectContaining(esperado)]);

    await cr.borrar(nombre, filas[0].id);
    expect(await cr.listar(nombre, cuenta.id)).toEqual([]);
    expect(invalidar).toHaveBeenCalledTimes(2);

    // Antes el canal IPC insertaba sin validar.
    await expect(cr.anadir(nombre, cuenta.id, incompletos)).rejects.toMatchObject({ status: 400 });
    await expect(cr.anadir(nombre, undefined, datos)).rejects.toMatchObject({ status: 400 });
});

test('saldo a fecha: acota la retención y descarta fechas mal formadas', async () => {
    const spy = jest.spyOn(CuentaRemuneradaService.prototype, 'getSaldoHoy').mockResolvedValue({ saldo: 1 });
    await cr.getSaldoHoy({ retencionDivPct: '150', fecha: '2026-13' });
    await cr.getSaldoHoy({ retencionDivPct: '19', fecha: '2026-05-31' });
    expect(spy.mock.calls).toEqual([[100, null], [19, '2026-05-31']]);
});

test('subrecurso desconocido es un error de programación, no un 400', () => {
    expect(() => cr.listar('otra', 1)).toThrow('Subrecurso desconocido');
});

test('BUG-43: alta y cambio sin "hasta" (cuenta abierta) no fallan', async () => {
    const { calcularInteresGenerado } = require('../src/utils/calculations');
    const ahora = new Date();
    const mesActual = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
    const hastaHoy = calcularInteresGenerado(1000, 0, 12, '2026-01', mesActual);
    expect(calcularInteresGenerado(1000, 0, 12, '2026-01', null)).toBeCloseTo(hastaHoy);
    expect(calcularInteresGenerado(1000, 0, 12, '2026-01', '9999-12')).toBeCloseTo(hastaHoy);
    const { calcularInteresesMensuales } = require('../src/utils/calculations');
    expect(Object.keys(calcularInteresesMensuales(1000, 0, 12, '2026-01', '9999-12')).pop()).toBe(mesActual);

    // El formulario de Ingresos envía hasta: null si el campo queda vacío.
    await expect(cr.add(nueva({ descripcion: 'Abierta', hasta: null }))).resolves.toEqual({ success: true });
    const fila = await dbGet(db, "SELECT * FROM cuenta_remunerada WHERE descripcion = 'Abierta'");
    expect(fila.hasta).toBe('9999-12');
    expect(fila.interes_generado).toBeGreaterThan(0);
    await expect(cr.update({ ...fila, hasta: '' })).resolves.toEqual({ success: true });
    expect((await dbGet(db, 'SELECT hasta FROM cuenta_remunerada WHERE id = ?', [fila.id])).hasta).toBe('9999-12');
});
