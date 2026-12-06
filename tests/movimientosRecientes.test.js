/**
 * Versión móvil: /movimientos/recientes junta reales y previstos, del más
 * reciente al más antiguo, y cuenta el uso de cada categoría en 90 días.
 */
const db = require('../src/config/database');
const { runMigrations } = require('../src/database/migrationRunner');
const { dbRun, dbGet } = require('../src/utils/dbHelpers');
const { fechaLocal } = require('../src/utils/dates');
const { getRecientes } = require('../src/services/movimientosRecientesService');

const haceDias = n => { const d = new Date(); d.setDate(d.getDate() - n); return fechaLocal(d); };
let comida;
let sueldo;

beforeAll(async () => {
    await runMigrations();
    await dbRun(db, "INSERT INTO categorias (nombre, tipo) VALUES ('Comida', 'gasto'), ('Sueldo', 'ingreso')");
    comida = (await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Comida'")).id;
    sueldo = (await dbGet(db, "SELECT id FROM categorias WHERE nombre = 'Sueldo'")).id;
    await dbRun(db, "INSERT INTO gastos_reales (fecha, descripcion, monto, categoria_id, archivo_origen) VALUES (?, 'súper', 54.2, ?, 'manual')", [haceDias(1), comida]);
    await dbRun(db, "INSERT INTO gastos_puntuales (fecha, descripcion, monto, categoria_id) VALUES (?, 'cena', 30, ?)", [haceDias(0), comida]);
    await dbRun(db, "INSERT INTO ingresos_reales (fecha, descripcion, monto, categoria_id, archivo_origen) VALUES (?, 'nómina', 1500, ?, 'manual')", [haceDias(3), sueldo]);
    await dbRun(db, "INSERT INTO ingresos_puntuales (fecha, descripcion, monto, categoria_id) VALUES (?, 'antigua', 10, ?)", [haceDias(200), sueldo]);
});

test('reales y previstos juntos, del más reciente al más antiguo', async () => {
    const { movimientos } = await getRecientes();
    expect(movimientos.map(m => `${m.origen} ${m.descripcion}`)).toEqual([
        'gasto_puntual cena', 'gasto_real súper', 'ingreso_real nómina', 'ingreso_puntual antigua'
    ]);
    expect(movimientos[0]).toEqual({
        id: expect.any(Number), origen: 'gasto_puntual', tipo: 'gasto', clase: 'previsto',
        fecha: haceDias(0), descripcion: 'cena', monto: 30, categoria_id: comida, categoria: 'Comida'
    });
});

test('el límite se respeta; sin número válido, 15', async () => {
    expect((await getRecientes({ limite: '2' })).movimientos).toHaveLength(2);
    expect((await getRecientes({ limite: '-3' })).movimientos).toHaveLength(1);
    expect((await getRecientes({ limite: 'x' })).movimientos).toHaveLength(4);
});

test('uso por categoría: solo los últimos 90 días', async () => {
    const { uso } = await getRecientes();
    expect(uso).toEqual({ [comida]: 2, [sueldo]: 1 });
});
