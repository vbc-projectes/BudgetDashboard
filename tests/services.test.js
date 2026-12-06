jest.mock('../src/utils/dbHelpers', () => ({
    dbRun: jest.fn(),
    dbGet: jest.fn(),
    dbAll: jest.fn()
}));

const { dbRun, dbGet, dbAll } = require('../src/utils/dbHelpers');
const BaseService = require('../src/services/BaseService');
const MensualService = require('../src/services/MensualService');
const PuntualService = require('../src/services/PuntualService');
const HuchaService = require('../src/services/HuchaService');

describe('BaseService', () => {
    beforeEach(() => {
        dbRun.mockClear();
        dbGet.mockClear();
        dbAll.mockClear();
    });

    test('add includes ipc_porcentaje only for gastos_mensuales', async () => {
        const mensualService = new BaseService('gastos_mensuales', 'desde');
        await mensualService.add({
            descripcion: 'Test',
            monto: 10,
            categoria_id: 1,
            desde: '2026-01',
            hasta: '2026-02',
            ipc_porcentaje: 3.5
        });

        expect(dbRun).toHaveBeenCalled();
        const sqlMensual = dbRun.mock.calls[0][1];
        const paramsMensual = dbRun.mock.calls[0][2];
        expect(sqlMensual).toContain('ipc_porcentaje');
        expect(paramsMensual).toContain(3.5);

        dbRun.mockClear();

        const puntualService = new BaseService('gastos_puntuales', 'fecha');
        await puntualService.add({
            descripcion: 'Test',
            monto: 10,
            categoria_id: 1,
            fecha: '2026-01-05',
            ipc_porcentaje: 4.2
        });

        const sqlPuntual = dbRun.mock.calls[0][1];
        expect(sqlPuntual).not.toContain('ipc_porcentaje');
    });

    test('update resolves category name to id', async () => {
        dbGet.mockResolvedValue({ id: 9 });

        const service = new BaseService('ingresos_puntuales', 'fecha');
        await service.update({
            id: 1,
            descripcion: 'Edit',
            monto: 10,
            categoria: 'Salario'
        });

        expect(dbGet).toHaveBeenCalled();
        expect(dbRun).toHaveBeenCalled();
        const params = dbRun.mock.calls[0][2];
        expect(params).toContain(9);
    });
});

describe('MensualService', () => {
    beforeEach(() => {
        dbGet.mockClear();
        dbAll.mockClear();
    });

    test('getTotalByPeriod returns total', async () => {
        dbGet.mockResolvedValue({ total: 42 });
        const service = new MensualService('gastos_mensuales');
        const total = await service.getTotalByPeriod('2026-01-01', '2026-02-01');
        expect(total).toBe(42);
        expect(dbGet).toHaveBeenCalled();
    });

    test('getAllForCalculations uses category filter', async () => {
        dbAll.mockResolvedValue([{ monto: 1 }]);
        const service = new MensualService('gastos_mensuales');
        const rows = await service.getAllForCalculations(5);
        expect(rows.length).toBe(1);
        const sql = dbAll.mock.calls[0][1];
        expect(sql).toContain('WHERE categoria_id = ?');
    });
});

describe('PuntualService', () => {
    beforeEach(() => {
        dbGet.mockClear();
        dbAll.mockClear();
    });

    test('getByPeriod returns total', async () => {
        dbGet.mockResolvedValue({ total: 7 });
        const service = new PuntualService('gastos_puntuales');
        const total = await service.getByPeriod('2026-01-01', '2026-01-31');
        expect(total).toBe(7);
    });

    test('getByMonth returns grouped results', async () => {
        dbAll.mockResolvedValue([{ fecha: '2026-01-05', monto: 10 }]);
        const service = new PuntualService('gastos_puntuales');
        const rows = await service.getByMonth('2026-01-01', '2026-02-01');
        expect(rows.length).toBe(1);
        const sql = dbAll.mock.calls[0][1];
        expect(sql).toContain('GROUP BY');
    });
});

describe('HuchaService', () => {
    beforeEach(() => {
        dbRun.mockClear();
    });

    test('add throws on invalid data', async () => {
        const service = new HuchaService();
        await expect(service.add({ concepto: '', cantidad: NaN })).rejects.toThrow('Datos inválidos');
    });

    test('add calls dbRun on valid data', async () => {
        const service = new HuchaService();
        await service.add({ concepto: 'Test', cantidad: 5 });
        expect(dbRun).toHaveBeenCalled();
    });

    test('delete throws when id missing', async () => {
        const service = new HuchaService();
        await expect(service.delete(null)).rejects.toThrow('ID requerido');
    });
});
