/**
 * Simulación diaria de la cuenta remunerada contra una BD SQLite real en
 * memoria (TST-07). Antes estos tests simulaban dbGet/dbAll respuesta a
 * respuesta, en el orden exacto de las consultas: cualquier refactor del
 * servicio los rompía sin que cambiara el resultado.
 */
const db = require('../src/config/database');
const { dbRun } = require('../src/utils/dbHelpers');
const { runMigrations } = require('../src/database/migrationRunner');
const CuentaRemuneradaService = require('../src/services/CuentaRemuneradaService');

// Solo se finge la fecha: SQLite y las promesas siguen con los temporizadores reales.
const SOLO_FECHA = { doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'hrtime', 'performance'] };
const TABLAS = ['cuenta_remunerada_aportaciones', 'cuenta_remunerada_ajustes', 'historial_tipos_interes', 'dividendos', 'operaciones_bolsa', 'cuenta_remunerada'];

let categoriaId;
let service;

beforeAll(async () => {
    await runMigrations();
    const r = await dbRun(db, "INSERT INTO categorias (nombre, tipo) VALUES ('Intereses', 'ingreso')");
    categoriaId = r.lastID;
});

beforeEach(async () => {
    for (const t of TABLAS) await dbRun(db, `DELETE FROM ${t}`);
    CuentaRemuneradaService.invalidateCache();
    service = new CuentaRemuneradaService();
});

afterEach(() => jest.useRealTimers());

const hoyEs = fecha => { jest.useFakeTimers(SOLO_FECHA); jest.setSystemTime(new Date(fecha)); };

/** Crea la cuenta y sus filas hijas; devuelve el id de la cuenta. */
async function crear(cuenta = {}, { ops = [], aportaciones = [], ajustes = [] } = {}) {
    const c = {
        descripcion: 'Test CR', desde: '2026-01-01', hasta: '2026-01-31', monto: 1000,
        interes: 3.65, retencion: 19, aportacion_mensual: 0, linked_to_bolsa: 1, ...cuenta
    };
    const { lastID } = await dbRun(db,
        `INSERT INTO cuenta_remunerada (descripcion, monto, aportacion_mensual, interes, categoria_id, desde, hasta, retencion, linked_to_bolsa)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [c.descripcion, c.monto, c.aportacion_mensual, c.interes, categoriaId, c.desde, c.hasta, c.retencion, c.linked_to_bolsa]);
    for (const o of ops) {
        await dbRun(db, 'INSERT INTO operaciones_bolsa (ticker, tipo, fecha, cantidad, precio_unitario, comision) VALUES (?, ?, ?, ?, ?, ?)',
            ['TEST', o.tipo, o.fecha, o.cantidad, o.precio_unitario, o.comision || 0]);
    }
    for (const a of aportaciones) {
        await dbRun(db, 'INSERT INTO cuenta_remunerada_aportaciones (cuenta_id, desde, cantidad) VALUES (?, ?, ?)', [lastID, a.desde, a.cantidad]);
    }
    for (const a of ajustes) {
        await dbRun(db, 'INSERT INTO cuenta_remunerada_ajustes (cuenta_id, fecha, saldo) VALUES (?, ?, ?)', [lastID, a.fecha, a.saldo]);
    }
    return lastID;
}

// ── _simulate ───────────────────────────────────────────────────────────

test('sin cuenta: todo a cero', async () => {
    hoyEs('2026-01-15');
    const result = await service._simulate(false);

    expect(result.cuenta).toBeNull();
    expect(result.saldoHoy).toBe(0);
    expect(result.saldoActual).toBe(0);
    expect(result.interesAcumuladoBruto).toBe(0);
    expect(result.interesAcumuladoNeto).toBe(0);
    expect(result.saldoSeries).toEqual([]);
});

test('sin cuenta vinculada a bolsa usa la primera', async () => {
    hoyEs('2026-01-05');
    await crear({ linked_to_bolsa: 0, hasta: '2026-01-05', monto: 500, interes: 0 });

    const result = await service._simulate(false);

    expect(result.cuenta).not.toBeNull();
    expect(result.saldoHoy).toBe(500);
});

test('interés bruto de un periodo cerrado', async () => {
    hoyEs('2026-02-01');
    await crear({ retencion: 0 });

    const result = await service._simulate(false);

    // tasa diaria = 3,65 / 100 / 365 = 0,0001; 31 días × 1000 = 3,10 bruto,
    // que se abona a fin de mes
    expect(result.interesAcumuladoBruto).toBeCloseTo(3.1, 1);
    expect(result.saldoHoy).toBeCloseTo(1003.1, 0);
});

test('la retención da el interés neto', async () => {
    hoyEs('2026-02-01');
    await crear({ retencion: 19 });

    const result = await service._simulate(false);

    expect(result.interesAcumuladoNeto).toBeCloseTo(result.interesAcumuladoBruto * 0.81, 2);
});

test('aportación mensual el día 1 de cada mes tras el inicio', async () => {
    hoyEs('2026-03-01');
    await crear({ hasta: '2026-02-28', interes: 0, retencion: 0, aportacion_mensual: 200 });

    const result = await service._simulate(false);

    expect(result.saldoHoy).toBe(1200); // 1 de febrero: +200
});

test('aportación variable cuando su desde ya ha llegado', async () => {
    hoyEs('2026-03-01');
    await crear({ hasta: '2026-02-28', interes: 0, retencion: 0, aportacion_mensual: 100 },
        { aportaciones: [{ desde: '2026-01-20', cantidad: 300 }] });

    const result = await service._simulate(false);

    expect(result.saldoHoy).toBe(1300); // 1 de febrero: 300 en lugar de 100
});

test('aportación base si la variable empieza después de ese mes', async () => {
    hoyEs('2026-02-05');
    await crear({ hasta: '2026-02-05', interes: 0, retencion: 0, aportacion_mensual: 100 },
        { aportaciones: [{ desde: '2026-02-15', cantidad: 500 }] });

    const result = await service._simulate(false);

    expect(result.saldoHoy).toBe(1100);
});

test('un ajuste manual fija el saldo en su fecha', async () => {
    hoyEs('2026-01-10');
    await crear({ hasta: '2026-01-10', interes: 0, retencion: 0 }, { ajustes: [{ fecha: '2026-01-05', saldo: 1500 }] });

    const result = await service._simulate(false);

    expect(result.saldoHoy).toBe(1500);
});

test('con hasta en el futuro, el interés acumulado se para hoy', async () => {
    hoyEs('2026-01-16');
    await crear({ hasta: '2026-12-31', retencion: 0 });

    const result = await service._simulate(false);

    expect(result.interesAcumuladoBruto).toBeCloseTo(1.6, 0); // 16 días × 0,0001 × 1000
});

test('las operaciones de bolsa mueven el efectivo en su fecha', async () => {
    hoyEs('2026-01-10');
    await crear({ hasta: '2026-01-10', interes: 0, retencion: 0 },
        { ops: [{ fecha: '2026-01-05', tipo: 'compra', cantidad: 10, precio_unitario: 50 }] });

    const result = await service._simulate(false);

    expect(result.saldoHoy).toBe(500);
    expect(result.saldoInvertido).toBe(500);
});

// ── getSaldoDiario / getSaldoHoy ─────────────────────────────────────────

test('getSaldoDiario: una entrada por día', async () => {
    hoyEs('2026-01-05');
    await crear({ hasta: '2026-01-05', interes: 0 });

    const result = await service.getSaldoDiario();

    expect(result.saldoSeries).toHaveLength(5); // del 1 al 5 de enero
    expect(result.saldoSeries[0]).toHaveProperty('fecha', '2026-01-01');
    expect(result.saldoSeries[0]).toHaveProperty('saldo');
});

test('getSaldoHoy devuelve el resumen sin la serie diaria', async () => {
    hoyEs('2026-01-31');
    await crear();

    const result = await service.getSaldoHoy();

    for (const k of ['cuenta', 'saldo', 'saldoInvertido', 'interesAcumuladoBruto', 'interesAcumuladoNeto', 'tasaAnualEfectiva']) {
        expect(result).toHaveProperty(k);
    }
    expect(result).not.toHaveProperty('saldoSeries');
});

test('una escritura invalida la simulación en caché (ARQ-14)', async () => {
    hoyEs('2026-01-10');
    const id = await crear({ hasta: '2026-01-10', interes: 0, retencion: 0 });
    expect((await service._simulate(false)).saldoHoy).toBe(1000);

    await dbRun(db, 'INSERT INTO cuenta_remunerada_ajustes (cuenta_id, fecha, saldo) VALUES (?, ?, ?)', [id, '2026-01-08', 700]);
    expect((await service._simulate(false)).saldoHoy).toBe(700);
});

// ── Utilidades estáticas ─────────────────────────────────────────────────

test('_toLocalDateStr da YYYY-MM-DD', () => {
    expect(CuentaRemuneradaService._toLocalDateStr(new Date(2026, 0, 5))).toBe('2026-01-05');
});

test('_parseDate completa YYYY-MM con el día 1', () => {
    expect(CuentaRemuneradaService._parseDate('2026-03', '')).toBe('2026-03-01');
    expect(CuentaRemuneradaService._parseDate('2026-03-15', '')).toBe('2026-03-15');
    expect(CuentaRemuneradaService._parseDate(null, '2026-01-01')).toBe('2026-01-01');
});
