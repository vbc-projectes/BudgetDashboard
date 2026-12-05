jest.mock('../src/config/database', () => ({}), { virtual: false });
jest.mock('../src/utils/dbHelpers', () => ({
    dbGet: jest.fn(),
    dbAll: jest.fn()
}));

const { dbGet, dbAll } = require('../src/utils/dbHelpers');
const CuentaRemuneradaService = require('../src/services/CuentaRemuneradaService');

describe('CuentaRemuneradaService', () => {
    let service;

    beforeEach(() => {
        dbGet.mockClear();
        dbAll.mockClear();
        // La caché de simulación es a nivel de módulo (persiste entre tests); el
        // mock de `db` no expone __getDbPath así que todas las claves colapsan en
        // 'default' — hay que limpiarla para que cada test parta de cero.
        CuentaRemuneradaService.invalidateCache();
        service = new CuentaRemuneradaService();
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    // ── Helpers ─────────────────────────────────────────────────────────────

    function makeCuenta(overrides = {}) {
        return {
            id: 1,
            nombre: 'Test CR',
            desde: '2026-01-01',
            hasta: '2026-01-31',
            monto: 1000,
            interes: 3.65,
            retencion: 19,
            aportacion_mensual: 0,
            linked_to_bolsa: 1,
            created_at: '2026-01-01 00:00:00',
            ...overrides
        };
    }

    /**
     * Configura los mocks para una llamada a _simulate():
     *  - dbGet: 1 llamada para la query linked_to_bolsa (devuelve cuenta)
     *  - dbAll: ops → aportaciones → ajustes
     */
    function setupMocks(cuenta, ops = [], aportaciones = [], ajustes = [], tiposInteres = []) {
        dbGet.mockResolvedValueOnce(cuenta);
        dbAll
            .mockResolvedValueOnce(ops)          // operaciones_bolsa
            .mockResolvedValueOnce([])            // dividendos
            .mockResolvedValueOnce(tiposInteres)  // historial_tipos_interes
            .mockResolvedValueOnce(aportaciones)  // cuenta_remunerada_aportaciones
            .mockResolvedValueOnce(ajustes);      // cuenta_remunerada_ajustes
    }

    // ── Tests de _simulate ───────────────────────────────────────────────────

    test('returns zeros when no cuenta exists', async () => {
        jest.setSystemTime(new Date('2026-01-15'));
        dbGet.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

        const result = await service._simulate(false);

        expect(result.cuenta).toBeNull();
        expect(result.saldoHoy).toBe(0);
        expect(result.saldoActual).toBe(0);
        expect(result.interesAcumuladoBruto).toBe(0);
        expect(result.interesAcumuladoNeto).toBe(0);
        expect(result.saldoSeries).toEqual([]);
    });

    test('falls back to first cuenta when none is linked_to_bolsa', async () => {
        jest.setSystemTime(new Date('2026-01-05'));
        const cuenta = makeCuenta({ linked_to_bolsa: 0, desde: '2026-01-01', hasta: '2026-01-05', monto: 500, interes: 0 });
        dbGet
            .mockResolvedValueOnce(null)   // linked query → no result
            .mockResolvedValueOnce(cuenta); // fallback first query
        dbAll
            .mockResolvedValueOnce([])  // ops
            .mockResolvedValueOnce([])  // dividendos
            .mockResolvedValueOnce([])  // tiposInteres
            .mockResolvedValueOnce([])  // aportaciones
            .mockResolvedValueOnce([]); // ajustes

        const result = await service._simulate(false);

        expect(result.cuenta).not.toBeNull();
        expect(result.saldoHoy).toBe(500);
    });

    test('calculates gross interest for a fixed period', async () => {
        jest.setSystemTime(new Date('2026-02-01'));
        setupMocks(makeCuenta({
            desde: '2026-01-01',
            hasta: '2026-01-31',
            monto: 1000,
            interes: 3.65,
            retencion: 0,
            aportacion_mensual: 0
        }));

        const result = await service._simulate(false);

        // tasaDiaria = 3.65/100/365 = 0.0001 per day; 31 days × 1000 = 3.10 bruto
        // Interest is credited to saldo at month-end, so saldoHoy includes the interest
        expect(result.interesAcumuladoBruto).toBeCloseTo(3.1, 1);
        expect(result.saldoHoy).toBeCloseTo(1003.1, 0);
    });

    test('applies retencion to compute net interest', async () => {
        jest.setSystemTime(new Date('2026-02-01'));
        setupMocks(makeCuenta({
            desde: '2026-01-01',
            hasta: '2026-01-31',
            monto: 1000,
            interes: 3.65,
            retencion: 19,
            aportacion_mensual: 0
        }));

        const result = await service._simulate(false);

        expect(result.interesAcumuladoNeto).toBeCloseTo(result.interesAcumuladoBruto * 0.81, 2);
    });

    test('adds monthly aportacion on first day of month after start', async () => {
        jest.setSystemTime(new Date('2026-03-01'));
        setupMocks(makeCuenta({
            desde: '2026-01-01',
            hasta: '2026-02-28',
            monto: 1000,
            interes: 0,
            retencion: 0,
            aportacion_mensual: 200
        }));

        const result = await service._simulate(false);

        // On Feb 1: +200 aportación → final saldo = 1200
        expect(result.saldoHoy).toBe(1200);
    });

    test('uses variable aportacion when desde matches', async () => {
        jest.setSystemTime(new Date('2026-03-01'));
        setupMocks(
            makeCuenta({
                desde: '2026-01-01',
                hasta: '2026-02-28',
                monto: 1000,
                interes: 0,
                retencion: 0,
                aportacion_mensual: 100
            }),
            [],
            [{ desde: '2026-01-20', cantidad: 300 }],
            []
        );

        const result = await service._simulate(false);

        // Feb 1: aportacionEfectiva = 300 (variable applied since '2026-01-20' <= '2026-02-01')
        expect(result.saldoHoy).toBe(1300);
    });

    test('keeps base aportacion when variable desde is after the month', async () => {
        jest.setSystemTime(new Date('2026-02-05'));
        setupMocks(
            makeCuenta({
                desde: '2026-01-01',
                hasta: '2026-02-05',
                monto: 1000,
                interes: 0,
                retencion: 0,
                aportacion_mensual: 100
            }),
            [],
            [{ desde: '2026-02-15', cantidad: 500 }], // starts AFTER Feb 1
            []
        );

        const result = await service._simulate(false);

        // Feb 1: variable desde='2026-02-15' > '2026-02-01' → uses base 100
        expect(result.saldoHoy).toBe(1100);
    });

    test('ajuste manual overrides saldo on that date', async () => {
        jest.setSystemTime(new Date('2026-01-10'));
        setupMocks(
            makeCuenta({
                desde: '2026-01-01',
                hasta: '2026-01-10',
                monto: 1000,
                interes: 0,
                retencion: 0,
                aportacion_mensual: 0
            }),
            [],
            [],
            [{ fecha: '2026-01-05', saldo: 1500 }]
        );

        const result = await service._simulate(false);

        expect(result.saldoHoy).toBe(1500);
    });

    test('interesAcumHoy stops at today when hasta is in the future', async () => {
        jest.setSystemTime(new Date('2026-01-16'));
        setupMocks(makeCuenta({
            desde: '2026-01-01',
            hasta: '2026-12-31',
            monto: 1000,
            interes: 3.65,
            retencion: 0,
            aportacion_mensual: 0
        }));

        const result = await service._simulate(false);

        // Only 16 days from Jan 1 to Jan 16 (inclusive)
        // 0.0001 rate × 16 × 1000 = 1.6
        expect(result.interesAcumuladoBruto).toBeCloseTo(1.6, 0);
    });

    test('bolsa operations reduce/increase saldo on their date', async () => {
        jest.setSystemTime(new Date('2026-01-10'));
        setupMocks(
            makeCuenta({
                desde: '2026-01-01',
                hasta: '2026-01-10',
                monto: 1000,
                interes: 0,
                retencion: 0,
                aportacion_mensual: 0
            }),
            [
                // Compra el día 5: resta efectivo
                { fecha: '2026-01-05', tipo: 'compra', cantidad: 10, precio_unitario: 50, comision: 0 }
            ]
        );

        const result = await service._simulate(false);

        // Jan 5: compra 10×50 = 500 → saldo 1000 - 500 = 500
        expect(result.saldoHoy).toBe(500);
        expect(result.saldoInvertido).toBe(500);
    });

    // ── getSaldoDiario ───────────────────────────────────────────────────────

    test('getSaldoDiario returns saldoSeries with one entry per day', async () => {
        jest.setSystemTime(new Date('2026-01-05'));
        dbGet.mockResolvedValueOnce(makeCuenta({
            desde: '2026-01-01',
            hasta: '2026-01-05',
            monto: 1000,
            interes: 0,
            aportacion_mensual: 0
        }));
        dbAll
            .mockResolvedValueOnce([])  // ops
            .mockResolvedValueOnce([])  // dividendos
            .mockResolvedValueOnce([])  // tiposInteres
            .mockResolvedValueOnce([])  // aportaciones
            .mockResolvedValueOnce([]); // ajustes

        const result = await service.getSaldoDiario();

        expect(result.saldoSeries).toHaveLength(5); // Jan 1..5 inclusive
        expect(result.saldoSeries[0]).toHaveProperty('fecha', '2026-01-01');
        expect(result.saldoSeries[0]).toHaveProperty('saldo');
    });

    // ── getSaldoHoy ──────────────────────────────────────────────────────────

    test('getSaldoHoy returns expected keys', async () => {
        jest.setSystemTime(new Date('2026-01-31'));
        setupMocks(makeCuenta());

        const result = await service.getSaldoHoy();

        expect(result).toHaveProperty('cuenta');
        expect(result).toHaveProperty('saldo');
        expect(result).toHaveProperty('saldoInvertido');
        expect(result).toHaveProperty('interesAcumuladoBruto');
        expect(result).toHaveProperty('interesAcumuladoNeto');
        expect(result).toHaveProperty('tasaAnualEfectiva');
        expect(result).not.toHaveProperty('saldoSeries');
    });

    // ── Static helpers ───────────────────────────────────────────────────────

    test('_toLocalDateStr formats a Date as YYYY-MM-DD', () => {
        const d = new Date(2026, 0, 5); // Jan 5 2026 local
        expect(CuentaRemuneradaService._toLocalDateStr(d)).toBe('2026-01-05');
    });

    test('_parseDate normalises YYYY-MM to YYYY-MM-01', () => {
        expect(CuentaRemuneradaService._parseDate('2026-03', '')).toBe('2026-03-01');
        expect(CuentaRemuneradaService._parseDate('2026-03-15', '')).toBe('2026-03-15');
        expect(CuentaRemuneradaService._parseDate(null, '2026-01-01')).toBe('2026-01-01');
    });
});
