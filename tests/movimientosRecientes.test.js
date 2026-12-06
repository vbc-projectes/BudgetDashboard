/**
 * Versión móvil: /movimientos/recientes junta reales y previstos, del más
 * reciente al más antiguo; aparte, los próximos (después de hoy), y cuenta el
 * uso de cada categoría en 90 días.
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
    // Un fraccionado en 3: la primera parte hoy, las otras en los meses siguientes
    for (const [dias, parte] of [[0, 1], [30, 2], [61, 3]]) {
        await dbRun(db, "INSERT INTO gastos_puntuales (fecha, descripcion, monto, categoria_id) VALUES (?, ?, 100, ?)",
            [haceDias(-dias), `tele (parte ${parte}/3)`, comida]);
    }
});

test('reales y previstos juntos, del más reciente al más antiguo', async () => {
    const { movimientos } = await getRecientes();
    expect(movimientos.map(m => `${m.origen} ${m.descripcion}`)).toEqual([
        'gasto_puntual tele (parte 1/3)', 'gasto_puntual cena', 'gasto_real súper', 'ingreso_real nómina', 'ingreso_puntual antigua'
    ]);
    expect(movimientos[0]).toEqual({
        id: expect.any(Number), origen: 'gasto_puntual', tipo: 'gasto', clase: 'previsto',
        fecha: haceDias(0), descripcion: 'tele (parte 1/3)', monto: 100, categoria_id: comida, categoria: 'Comida'
    });
});

test('lo posterior a hoy va aparte, en próximos, del más cercano al más lejano', async () => {
    const { proximos } = await getRecientes({ limite: '50' });
    expect(proximos.map(m => [m.descripcion, m.fecha])).toEqual([
        ['tele (parte 2/3)', haceDias(-30)], ['tele (parte 3/3)', haceDias(-61)]
    ]);
});

test('el límite se respeta; sin número válido, 15', async () => {
    expect((await getRecientes({ limite: '2' })).movimientos).toHaveLength(2);
    expect((await getRecientes({ limite: '-3' })).movimientos).toHaveLength(1);
    expect((await getRecientes({ limite: 'x' })).movimientos).toHaveLength(5);
});

test('uso por categoría: solo los últimos 90 días, sin contar lo futuro', async () => {
    const { uso } = await getRecientes();
    expect(uso).toEqual({ [comida]: 3, [sueldo]: 1 });
});
