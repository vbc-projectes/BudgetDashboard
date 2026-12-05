/**
 * BUG-21: sincronización de dividendos con tickers alias, sobre BD real.
 * - El alias suma a la fila de su ticker principal, no a otra empresa con un
 *   dividendo el mismo día.
 * - Sincronizar dos veces deja los mismos importes.
 */
const db = require('../src/config/database');
const { runMigrations } = require('../src/database/migrationRunner');
const { dbRun, dbAll } = require('../src/utils/dbHelpers');
const BolsaService = require('../src/services/BolsaService');

const FECHA = '2026-03-15';

// AAA y AAA.DE son la misma acción en Yahoo; ZZZ es otra empresa que paga el mismo día.
// SOLO.DE es alias de SOLO, pero SOLO no tenía acciones ese día.
const yahoo = {
    getDividendEvents: jest.fn(async (ticker) => {
        const porTicker = {
            'AAA':     { resolvedTicker: 'AAA',  events: [{ date: FECHA, dividendPerShare: 1 }] },
            'AAA.DE':  { resolvedTicker: 'AAA',  events: [{ date: FECHA, dividendPerShare: 1 }] },
            'ZZZ':     { resolvedTicker: 'ZZZ',  events: [{ date: FECHA, dividendPerShare: 0.5 }] },
            'SOLO':    { resolvedTicker: 'SOLO', events: [{ date: FECHA, dividendPerShare: 2 }] },
            'SOLO.DE': { resolvedTicker: 'SOLO', events: [{ date: FECHA, dividendPerShare: 2 }] }
        };
        return porTicker[ticker];
    })
};

beforeAll(async () => {
    await runMigrations();
    const op = 'INSERT INTO operaciones_bolsa (ticker, empresa, tipo, cantidad, precio_unitario, comision, fecha) VALUES (?,?,?,?,?,0,?)';
    await dbRun(db, op, ['ZZZ', 'Zeta', 'compra', 100, 1, '2026-01-01']);     // ZZZ primero
    await dbRun(db, op, ['AAA', 'Acme', 'compra', 10, 1, '2026-01-02']);
    await dbRun(db, op, ['AAA.DE', 'Acme DE', 'compra', 5, 1, '2026-01-03']);
    await dbRun(db, op, ['SOLO', 'Solo', 'compra', 1, 1, '2026-06-01']);      // después del dividendo
    await dbRun(db, op, ['SOLO.DE', 'Solo DE', 'compra', 3, 1, '2026-01-04']);
});

async function importes() {
    const rows = await dbAll(db, 'SELECT ticker, importe_bruto FROM dividendos ORDER BY ticker');
    return Object.fromEntries(rows.map(r => [r.ticker, r.importe_bruto]));
}

test('el alias suma a su ticker principal y no a otra empresa del mismo día', async () => {
    await new BolsaService().syncDividendosAuto(yahoo);
    expect(await importes()).toEqual({ 'AAA': 15, 'SOLO.DE': 6, 'ZZZ': 50 });
});

test('volver a sincronizar no cambia los importes', async () => {
    await new BolsaService().syncDividendosAuto(yahoo);
    await new BolsaService().syncDividendosAuto(yahoo);
    expect(await importes()).toEqual({ 'AAA': 15, 'SOLO.DE': 6, 'ZZZ': 50 });
});
