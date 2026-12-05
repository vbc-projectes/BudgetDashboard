describe('dashboardService', () => {
    afterEach(() => {
        jest.resetModules();
        jest.clearAllMocks();
        jest.useRealTimers();
    });

    test('getDashboardData adds monto_ajustado for gastos_mensuales', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-02-14'));

        const mockDbAll = jest.fn().mockResolvedValue([]);
        const mockDbGet = jest.fn();

        jest.doMock('../src/utils/dbHelpers', () => ({
            dbAll: mockDbAll,
            dbGet: mockDbGet
        }));

        jest.doMock('../src/services/PuntualService', () => {
            return function MockPuntualService(name) {
                this.tableName = name;
                this.getAll = jest.fn().mockResolvedValue([]);
                this.getByMonth = jest.fn();
            };
        });

        jest.doMock('../src/services/MensualService', () => {
            return function MockMensualService(name) {
                this.tableName = name;
                if (name === 'gastos_mensuales') {
                    this.getAll = jest.fn().mockResolvedValue([
                        {
                            id: 1,
                            descripcion: 'Alquiler',
                            monto: 100,
                            ipc_porcentaje: 10,
                            desde: '2025-01',
                            hasta: '2026-12',
                            categoria: 'Vivienda'
                        }
                    ]);
                } else {
                    this.getAll = jest.fn().mockResolvedValue([]);
                }
                this.getAllForCalculations = jest.fn();
            };
        });

        const { getDashboardData } = require('../src/services/dashboardService');
        const result = await getDashboardData();

        expect(result.gastos_mensuales.length).toBe(1);
        expect(result.gastos_mensuales[0]).toHaveProperty('monto_ajustado');
        expect(result.gastos_mensuales[0].monto_ajustado).toBeGreaterThan(100);
        expect(result.gastos_puntuales.length).toBe(0);
    });

    test('getDashboardRangoFechas returns DB range when available', async () => {
        const mockDbAll = jest.fn().mockResolvedValue([]);
        const mockDbGet = jest.fn()
            .mockResolvedValueOnce({ min: '2024-01-01', max: '2026-03-31' })
            .mockResolvedValueOnce(undefined); // sin registros abiertos ('9999-12')

        jest.doMock('../src/utils/dbHelpers', () => ({
            dbAll: mockDbAll,
            dbGet: mockDbGet
        }));

        jest.doMock('../src/services/PuntualService', () => {
            return function MockPuntualService() {
                this.getAll = jest.fn().mockResolvedValue([]);
                this.getByMonth = jest.fn();
            };
        });

        jest.doMock('../src/services/MensualService', () => {
            return function MockMensualService() {
                this.getAll = jest.fn().mockResolvedValue([]);
                this.getAllForCalculations = jest.fn();
            };
        });

        const { getDashboardRangoFechas } = require('../src/services/dashboardService');
        const rango = await getDashboardRangoFechas();

        expect(rango).toEqual({ min: '2024-01-01', max: '2026-03-31' });
    });

    test('getDashboardRangoFechas falls back to last year when DB has no dates', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-05-10T10:00:00Z'));

        const mockDbAll = jest.fn().mockResolvedValue([]);
        const mockDbGet = jest.fn().mockResolvedValue({ min: null, max: null });

        jest.doMock('../src/utils/dbHelpers', () => ({
            dbAll: mockDbAll,
            dbGet: mockDbGet
        }));

        jest.doMock('../src/services/PuntualService', () => {
            return function MockPuntualService() {
                this.getAll = jest.fn().mockResolvedValue([]);
                this.getByMonth = jest.fn();
            };
        });

        jest.doMock('../src/services/MensualService', () => {
            return function MockMensualService() {
                this.getAll = jest.fn().mockResolvedValue([]);
                this.getAllForCalculations = jest.fn();
            };
        });

        const { getDashboardRangoFechas } = require('../src/services/dashboardService');
        const rango = await getDashboardRangoFechas();

        expect(rango).toEqual({ min: '2025-05-10', max: '2026-05-10' });
    });

    // ===== Helper for repeated mock setup =====
    function setupBasicMocks(dbAllReturn = []) {
        jest.doMock('../src/utils/dbHelpers', () => ({
            dbAll: jest.fn().mockResolvedValue(dbAllReturn),
            dbGet: jest.fn().mockResolvedValue(null)
        }));
        jest.doMock('../src/services/PuntualService', () => {
            return function MockPS() {
                this.getAll = jest.fn().mockResolvedValue([]);
                this.getByMonth = jest.fn().mockResolvedValue([]);
            };
        });
        jest.doMock('../src/services/MensualService', () => {
            return function MockMS() {
                this.getAll = jest.fn().mockResolvedValue([]);
                this.getAllForCalculations = jest.fn().mockResolvedValue([]);
            };
        });
    }

    // ===== getImpuestosMes =====
    test('getImpuestosMes throws when dates are missing', async () => {
        setupBasicMocks();
        const { getImpuestosMes } = require('../src/services/dashboardService');
        await expect(getImpuestosMes()).rejects.toThrow('Debes enviar desde y hasta');
    });

    test('getImpuestosMes returns months with zero impuestos with empty DB', async () => {
        setupBasicMocks();
        const { getImpuestosMes } = require('../src/services/dashboardService');
        const result = await getImpuestosMes('2026-01-01', '2026-03-31');
        expect(Array.isArray(result)).toBe(true);
        expect(result.length).toBe(3);
        result.forEach(m => expect(m.impuestos).toBe(0));
    });

    // ===== getImpuestosMesReal =====
    test('getImpuestosMesReal throws when dates are missing', async () => {
        setupBasicMocks();
        const { getImpuestosMesReal } = require('../src/services/dashboardService');
        await expect(getImpuestosMesReal()).rejects.toThrow('Debes enviar desde y hasta');
    });

    test('getImpuestosMesReal returns months with zero impuestos', async () => {
        setupBasicMocks();
        const { getImpuestosMesReal } = require('../src/services/dashboardService');
        const result = await getImpuestosMesReal('2026-01-01', '2026-03-31');
        expect(result.length).toBe(3);
        result.forEach(m => expect(m.impuestos).toBe(0));
    });

    // ===== getAhorrosMes =====
    test('getAhorrosMes throws when dates are missing', async () => {
        setupBasicMocks();
        const { getAhorrosMes } = require('../src/services/dashboardService');
        await expect(getAhorrosMes()).rejects.toThrow('Debes enviar desde y hasta');
    });

    test('getAhorrosMes returns months with zero ahorros with empty data', async () => {
        setupBasicMocks();
        const { getAhorrosMes } = require('../src/services/dashboardService');
        const result = await getAhorrosMes('2026-01-01', '2026-02-28');
        expect(result.length).toBe(2);
        result.forEach(m => {
            expect(m.ingresos).toBe(0);
            expect(m.gastos).toBe(0);
            expect(m.ahorros).toBe(0);
        });
    });

    // ===== getAhorrosMesReal =====
    test('getAhorrosMesReal throws when dates are missing', async () => {
        setupBasicMocks();
        const { getAhorrosMesReal } = require('../src/services/dashboardService');
        await expect(getAhorrosMesReal()).rejects.toThrow('Debes enviar desde y hasta');
    });

    test('getAhorrosMesReal returns months with zero ahorros with empty data', async () => {
        setupBasicMocks();
        const { getAhorrosMesReal } = require('../src/services/dashboardService');
        const result = await getAhorrosMesReal('2026-01-01', '2026-02-28');
        expect(result.length).toBe(2);
        result.forEach(m => {
            expect(m.ingresos).toBe(0);
            expect(m.gastos).toBe(0);
            expect(m.ahorros).toBe(0);
        });
    });

    // ===== getCategoriasPeriodo =====
    test('getCategoriasPeriodo throws when dates are missing', async () => {
        setupBasicMocks();
        const { getCategoriasPeriodo } = require('../src/services/dashboardService');
        await expect(getCategoriasPeriodo()).rejects.toThrow('Debes enviar desde y hasta');
    });

    test('getCategoriasPeriodo returns empty gastos/ingresos with empty DB', async () => {
        setupBasicMocks();
        const { getCategoriasPeriodo } = require('../src/services/dashboardService');
        const result = await getCategoriasPeriodo('2026-01-01', '2026-03-31');
        expect(result).toHaveProperty('gastos');
        expect(result).toHaveProperty('ingresos');
        expect(Object.keys(result.gastos).length).toBe(0);
        expect(Object.keys(result.ingresos).length).toBe(0);
    });

    // ===== getCategoriasPeriodoReal =====
    test('getCategoriasPeriodoReal throws when dates are missing', async () => {
        setupBasicMocks();
        const { getCategoriasPeriodoReal } = require('../src/services/dashboardService');
        await expect(getCategoriasPeriodoReal()).rejects.toThrow('Debes enviar desde y hasta');
    });

    test('getCategoriasPeriodoReal returns empty categories with empty DB', async () => {
        setupBasicMocks();
        const { getCategoriasPeriodoReal } = require('../src/services/dashboardService');
        const result = await getCategoriasPeriodoReal('2026-01-01', '2026-03-31');
        expect(result).toHaveProperty('gastos');
        expect(result).toHaveProperty('ingresos');
    });

    // ===== getGastosCategoriaMes =====
    test('getGastosCategoriaMes throws when dates are missing', async () => {
        setupBasicMocks();
        const { getGastosCategoriaMes } = require('../src/services/dashboardService');
        await expect(getGastosCategoriaMes()).rejects.toThrow('Debes enviar desde y hasta');
    });

    test('getGastosCategoriaMes returns empty object with empty DB', async () => {
        setupBasicMocks();
        const { getGastosCategoriaMes } = require('../src/services/dashboardService');
        const result = await getGastosCategoriaMes('2026-01-01', '2026-03-31');
        expect(typeof result).toBe('object');
        expect(result['2026-01']).toBeDefined();
        expect(Object.keys(result['2026-01']).length).toBe(0);
    });

    // ===== getGastosCategoriaMesReal =====
    test('getGastosCategoriaMesReal throws when dates are missing', async () => {
        setupBasicMocks();
        const { getGastosCategoriaMesReal } = require('../src/services/dashboardService');
        await expect(getGastosCategoriaMesReal()).rejects.toThrow('Debes enviar desde y hasta');
    });

    test('getGastosCategoriaMesReal returns months structure with empty DB', async () => {
        setupBasicMocks();
        const { getGastosCategoriaMesReal } = require('../src/services/dashboardService');
        const result = await getGastosCategoriaMesReal('2026-01-01', '2026-03-31');
        expect(result['2026-01']).toBeDefined();
        expect(result['2026-02']).toBeDefined();
    });

    // ===== getResumenPeriodos =====
    test('getResumenPeriodos returns six-period summary with empty DB', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-06-15T12:00:00Z'));
        setupBasicMocks();
        const { getResumenPeriodos } = require('../src/services/dashboardService');
        const result = await getResumenPeriodos();
        expect(result).toHaveProperty('1mes');
        expect(result).toHaveProperty('3meses');
        expect(result).toHaveProperty('6meses');
        expect(result).toHaveProperty('1año');
        expect(result).toHaveProperty('5años');
        expect(result['1mes']).toHaveProperty('ingresos');
        expect(result['1mes']).toHaveProperty('gastos');
        expect(result['1mes']).toHaveProperty('ahorro');
        expect(result['1mes'].ingresos).toBe(0);
        expect(result['1mes'].gastos).toBe(0);
    });

    // ===== getDashboardRealData =====
    test('getDashboardRealData returns empty real data structure', async () => {
        setupBasicMocks();
        const { getDashboardRealData } = require('../src/services/dashboardService');
        const result = await getDashboardRealData();
        expect(result).toHaveProperty('gastos_reales');
        expect(result).toHaveProperty('ingresos_reales');
        expect(result).toHaveProperty('cuenta_remunerada');
        expect(result.gastos_reales).toEqual([]);
        expect(result.ingresos_reales).toEqual([]);
        expect(result.cuenta_remunerada).toEqual([]);
    });
});
