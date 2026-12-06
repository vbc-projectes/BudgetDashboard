jest.mock('../src/utils/dbHelpers', () => ({
    dbRun: jest.fn(),
    dbGet: jest.fn(),
    dbAll: jest.fn()
}));

const { dbRun, dbAll } = require('../src/utils/dbHelpers');
const SubHuchaService = require('../src/services/SubHuchaService');

describe('SubHuchaService', () => {
    beforeEach(() => {
        dbRun.mockClear();
        dbAll.mockClear();
    });

    test('add valida campos requeridos', async () => {
        const service = new SubHuchaService();
        await expect(service.add({ nombre: 'Viaje' })).rejects.toThrow('requeridos');
    });

    test('add inserta con importes normalizados', async () => {
        const service = new SubHuchaService();
        await service.add({
            nombre: 'Viaje',
            aportacion_inicial: '100',
            aportacion_mensual: '20',
            desde: '2026-01',
            hasta: '2026-12'
        });

        expect(dbRun).toHaveBeenCalled();
        const params = dbRun.mock.calls[0][2];
        expect(params).toEqual(['Viaje', 100, 20, '2026-01', '2026-12']);
    });

    test('addPuntual valida datos numéricos', async () => {
        const service = new SubHuchaService();
        await expect(service.addPuntual({ sub_hucha_id: 1, fecha: '2026-01-01', monto: 'abc' })).rejects.toThrow('requeridos');
    });

    test('calcularSaldo respeta rango y puntuales acumulados', () => {
        const service = new SubHuchaService();
        const saldo = service.calcularSaldo(
            {
                aportacion_inicial: 50,
                aportacion_mensual: 25,
                desde: '2026-01',
                hasta: '2026-04'
            },
            [
                { fecha: '2026-02-10', monto: 10 },
                { fecha: '2026-05-01', monto: 99 }
            ],
            '2026-03'
        );

        expect(saldo).toBe(110);
    });

    test('getAllConSaldo devuelve cada sub-hucha con su saldo al mes pedido', async () => {
        const service = new SubHuchaService();

        jest.spyOn(service, 'getAll').mockResolvedValue([
            { id: 1, aportacion_inicial: 100, aportacion_mensual: 10, desde: '2026-01', hasta: '2026-12' },
            { id: 2, aportacion_inicial: 50, aportacion_mensual: 20, desde: '2026-02', hasta: '2026-08' }
        ]);
        jest.spyOn(service, 'getAllPuntuales').mockResolvedValue([
            { sub_hucha_id: 1, fecha: '2026-03-12', monto: 5 },
            { sub_hucha_id: 2, fecha: '2026-03-10', monto: 10 }
        ]);

        const filas = await service.getAllConSaldo('2026-03');
        expect(filas.map(f => [f.id, f.saldo])).toEqual([[1, 125], [2, 80]]);
        expect(filas[0]).toMatchObject({ aportacion_inicial: 100, desde: '2026-01' });
    });
});
