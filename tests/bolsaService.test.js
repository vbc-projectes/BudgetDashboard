jest.mock('../src/utils/dbHelpers', () => ({
    dbRun: jest.fn(),
    dbGet: jest.fn(),
    dbAll: jest.fn()
}));

const { dbRun, dbGet, dbAll } = require('../src/utils/dbHelpers');
const BolsaService = require('../src/services/BolsaService');

// ── helpers ─────────────────────────────────────────────────────────────────

/** Build the operaciones rows that _replayOperaciones() SELECTs */
function makeOps(ops) {
    return ops.map(o => ({
        ticker:          o.ticker,
        empresa:         o.empresa || null,
        tipo:            o.tipo,
        cantidad:        o.cantidad,
        precio_unitario: o.precio,
        comision:        o.comision ?? 0,
        fecha:           o.fecha
    }));
}

let service;
beforeEach(() => {
    dbRun.mockClear();
    dbGet.mockClear();
    dbAll.mockClear();
    service = new BolsaService();
});

// ── _replayOperaciones / getPosiciones ───────────────────────────────────────

describe('BolsaService.getPosiciones', () => {

    test('single buy — open position with correct coste_total and precio_medio', async () => {
        dbAll
            .mockResolvedValueOnce(makeOps([
                { ticker: 'AAPL', empresa: 'Apple', tipo: 'compra', cantidad: 10, precio: 150, comision: 10, fecha: '2024-01-01' }
            ]))
            .mockResolvedValueOnce([]); // dividendos

        const posiciones = await service.getPosiciones();

        expect(posiciones).toHaveLength(1);
        const pos = posiciones[0];
        expect(pos.ticker).toBe('AAPL');
        expect(pos.cantidad).toBe(10);
        expect(pos.coste_total).toBe(1510);    // 10*150 + 10
        expect(pos.precio_medio).toBe(151);    // 1510 / 10
        expect(pos.comisiones).toBe(10);
    });

    test('buy then partial sell — correct remaining position and ganancia', async () => {
        dbAll
            .mockResolvedValueOnce(makeOps([
                { ticker: 'MSFT', tipo: 'compra', cantidad: 20, precio: 100, comision: 5, fecha: '2024-01-01' },
                { ticker: 'MSFT', tipo: 'venta',  cantidad: 10, precio: 120, comision: 5, fecha: '2024-06-01' }
            ]))
            .mockResolvedValueOnce([]);

        const posiciones = await service.getPosiciones();
        expect(posiciones).toHaveLength(1);
        const pos = posiciones[0];
        expect(pos.cantidad).toBe(10);
        // base_coste after partial sell: 2005 * (10/20) = 1002.50
        expect(pos.coste_total).toBe(1002.5);
    });

    test('buy then full sell — position removed from open list', async () => {
        dbAll
            .mockResolvedValueOnce(makeOps([
                { ticker: 'GOOG', tipo: 'compra', cantidad: 5, precio: 200, comision: 0, fecha: '2024-01-01' },
                { ticker: 'GOOG', tipo: 'venta',  cantidad: 5, precio: 210, comision: 0, fecha: '2024-06-01' }
            ]))
            .mockResolvedValueOnce([]);

        const posiciones = await service.getPosiciones();
        expect(posiciones).toHaveLength(0);
    });

    test('multiple tickers — each computed independently', async () => {
        dbAll
            .mockResolvedValueOnce(makeOps([
                { ticker: 'A', tipo: 'compra', cantidad: 10, precio: 10, comision: 0, fecha: '2024-01-01' },
                { ticker: 'B', tipo: 'compra', cantidad: 5,  precio: 20, comision: 0, fecha: '2024-01-02' }
            ]))
            .mockResolvedValueOnce([
                { ticker: 'A', neto: 3.5 }
            ]);

        const posiciones = await service.getPosiciones();
        expect(posiciones).toHaveLength(2);
        const a = posiciones.find(p => p.ticker === 'A');
        const b = posiciones.find(p => p.ticker === 'B');
        expect(a.coste_total).toBe(100);
        expect(a.dividendos_netos).toBe(3.5);
        expect(b.coste_total).toBe(100);
        expect(b.dividendos_netos).toBe(0);
    });

    test('weighted-average cost on multiple buys', async () => {
        dbAll
            .mockResolvedValueOnce(makeOps([
                { ticker: 'X', tipo: 'compra', cantidad: 10, precio: 100, comision: 0, fecha: '2024-01-01' },
                { ticker: 'X', tipo: 'compra', cantidad: 10, precio: 200, comision: 0, fecha: '2024-02-01' }
            ]))
            .mockResolvedValueOnce([]);

        const [pos] = await service.getPosiciones();
        expect(pos.cantidad).toBe(20);
        expect(pos.coste_total).toBe(3000);    // 1000 + 2000
        expect(pos.precio_medio).toBe(150);    // 3000 / 20
    });
});

// ── getResumen ───────────────────────────────────────────────────────────────

describe('BolsaService.getResumen', () => {

    function setupResumenMocks({ ops = [], divPerTicker = [], divTotal = 0, capitalRow = 0, totalComisiones = 0, numOps = 0 }) {
        dbAll
            .mockResolvedValueOnce(makeOps(ops))      // _replayOperaciones: operaciones
            .mockResolvedValueOnce(divPerTicker)      // _replayOperaciones: dividendos per ticker
            .mockResolvedValueOnce([{ neto: divTotal }])        // resumen: total dividendos
            .mockResolvedValueOnce([{ total: capitalRow }])     // resumen: capital desplegado
            .mockResolvedValueOnce([{ total: totalComisiones }])// resumen: total comisiones
            .mockResolvedValueOnce([{ total: numOps }]);        // resumen: num operaciones
    }

    test('no operations — returns zeros', async () => {
        setupResumenMocks({ ops: [], divTotal: null, capitalRow: null, totalComisiones: null, numOps: 0 });

        const res = await service.getResumen();
        expect(res.total_invertido).toBe(0);
        expect(res.total_dividendos).toBe(0);
        expect(res.ganancia_realizada).toBe(0);
        expect(res.num_posiciones).toBe(0);
        expect(res.num_operaciones).toBe(0);
    });

    test('buy and sell — ganancia_realizada reflects profit', async () => {
        setupResumenMocks({
            ops: [
                { ticker: 'T', tipo: 'compra', cantidad: 10, precio: 100, comision: 0, fecha: '2024-01-01' },
                { ticker: 'T', tipo: 'venta',  cantidad: 10, precio: 150, comision: 0, fecha: '2024-06-01' }
            ],
            capitalRow: 1000
        });

        const res = await service.getResumen();
        expect(res.ganancia_realizada).toBe(500); // 10*(150-100)
        expect(res.num_posiciones).toBe(0);       // fully sold
    });

    test('open position — total_invertido equals coste_total of open positions', async () => {
        setupResumenMocks({
            ops: [
                { ticker: 'Z', tipo: 'compra', cantidad: 5, precio: 200, comision: 10, fecha: '2024-01-01' }
            ],
            capitalRow: 1010
        });

        const res = await service.getResumen();
        expect(res.total_invertido).toBe(1010);   // 5*200 + 10
        expect(res.num_posiciones).toBe(1);
        expect(res.capital_total_desplegado).toBe(1010);
    });
});

// ── addOperacion ─────────────────────────────────────────────────────────────

describe('BolsaService.addOperacion', () => {

    test('throws when required fields missing', async () => {
        await expect(service.addOperacion({ ticker: 'AAPL' }))
            .rejects.toThrow();
    });

    test('throws for invalid tipo', async () => {
        await expect(service.addOperacion({
            ticker: 'AAPL', tipo: 'transfer', fecha: '2024-01-01', cantidad: 1, precio_unitario: 100
        })).rejects.toThrow('tipo debe ser');
    });

    test('throws when cantidad <= 0', async () => {
        await expect(service.addOperacion({
            ticker: 'AAPL', tipo: 'compra', fecha: '2024-01-01', cantidad: 0, precio_unitario: 100
        })).rejects.toThrow('cantidad');
    });

    test('valid compra inserts a row', async () => {
        dbRun.mockResolvedValue({});

        await service.addOperacion({
            ticker: 'AAPL', empresa: 'Apple', tipo: 'compra',
            fecha: '2024-01-01', cantidad: 10, precio_unitario: 150, comision: 5
        });

        expect(dbRun).toHaveBeenCalledTimes(1);
        const sql = dbRun.mock.calls[0][1];
        expect(sql).toMatch(/INSERT INTO operaciones_bolsa/i);
    });
});

describe('BolsaService.refreshTickerHistory / getTickerHistory', () => {
    const yahoo = require('../src/services/yahooFinanceService');
    let spy;
    beforeEach(() => {
        spy = jest.spyOn(yahoo, 'getHistoricalData').mockResolvedValue({ data: [{ date: '2026-01-02', price: 10 }] });
    });
    afterEach(() => spy.mockRestore());

    test('sin histórico descarga 2 años y lo guarda', async () => {
        dbGet.mockResolvedValueOnce({ last_date: null });
        await service.refreshTickerHistory(' acme ');
        expect(spy).toHaveBeenCalledWith('ACME', '2y');
        expect(dbRun).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('INSERT OR REPLACE INTO ticker_history'), ['ACME', '2026-01-02', 10]);
    });

    test('con histórico antiguo descarga 3 meses', async () => {
        dbGet.mockResolvedValueOnce({ last_date: '2020-01-01' });
        await service.refreshTickerHistory('ACME');
        expect(spy).toHaveBeenCalledWith('ACME', '3mo');
    });

    test('al día no descarga', async () => {
        dbGet.mockResolvedValueOnce({ last_date: '2999-01-01' });
        await service.refreshTickerHistory('ACME');
        expect(spy).not.toHaveBeenCalled();
    });

    test('getTickerHistory sirve la BD aunque falle la descarga', async () => {
        dbGet.mockResolvedValueOnce({ last_date: null });
        spy.mockRejectedValueOnce(new Error('sin red'));
        dbAll.mockResolvedValueOnce([{ fecha: '2025-12-31', precio_cierre: 9 }]);
        await expect(service.getTickerHistory('acme')).resolves.toEqual({ ticker: 'ACME', data: [{ fecha: '2025-12-31', precio_cierre: 9 }] });
    });
});
