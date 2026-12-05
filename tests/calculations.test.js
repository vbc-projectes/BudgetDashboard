const {
    calcularMontoIpc,
    contarAniosCompletos,
    parseIpcDate,
    generarArrayMeses,
    esMensualActivo,
    agregarPuntualesPorMes,
    agregarMensualesPorMes
} = require('../src/utils/calculations');

describe('calculations utils', () => {
    test('parseIpcDate handles YYYY-MM', () => {
        const date = parseIpcDate('2026-02');
        expect(date.getFullYear()).toBe(2026);
        expect(date.getMonth()).toBe(1);
        expect(date.getDate()).toBe(1);
    });

    test('contarAniosCompletos counts full years', () => {
        const from = new Date(2020, 5, 15);
        const toBefore = new Date(2021, 5, 14);
        const toExact = new Date(2021, 5, 15);
        expect(contarAniosCompletos(from, toBefore)).toBe(0);
        expect(contarAniosCompletos(from, toExact)).toBe(1);
    });

    test('calcularMontoIpc applies annual percentage', () => {
        const monto = 100;
        const adjusted = calcularMontoIpc(monto, 5, '2020-01-01', '2021-01-02');
        expect(adjusted).toBeCloseTo(105, 5);
    });

    test('calcularMontoIpc returns monto when ipc is 0', () => {
        const monto = 100;
        const adjusted = calcularMontoIpc(monto, 0, '2020-01-01', '2022-01-01');
        expect(adjusted).toBe(100);
    });

    test('esMensualActivo validates month activity', () => {
        const hastaDate = new Date('2026-03-31');
        expect(esMensualActivo('2026-02', hastaDate, '2026-01', '2026-03')).toBe(true);
        expect(esMensualActivo('2026-04', hastaDate, '2026-01', '2026-03')).toBe(false);
    });

    test('agregarPuntualesPorMes sums by month', () => {
        const meses = generarArrayMeses('2026-01-01', '2026-02-01', { total: 0 });
        const transacciones = [
            { fecha: '2026-01-10', monto: 10 },
            { fecha: '2026-01-25', monto: 5 },
            { fecha: '2026-02-02', monto: 7 }
        ];

        agregarPuntualesPorMes(transacciones, meses, 'total');

        const enero = meses.find(m => m.mes === '2026-01');
        const febrero = meses.find(m => m.mes === '2026-02');
        expect(enero.total).toBe(15);
        expect(febrero.total).toBe(7);
    });

    test('agregarMensualesPorMes sums active months', () => {
        const meses = generarArrayMeses('2026-01-01', '2026-03-01', { total: 0 });
        const hastaDate = new Date('2026-03-31');
        const transacciones = [
            { desde: '2026-01', hasta: '2026-02', monto: 10 }
        ];

        agregarMensualesPorMes(transacciones, meses, hastaDate, 'total');

        const enero = meses.find(m => m.mes === '2026-01');
        const febrero = meses.find(m => m.mes === '2026-02');
        const marzo = meses.find(m => m.mes === '2026-03');
        expect(enero.total).toBe(10);
        expect(febrero.total).toBe(10);
        expect(marzo.total).toBe(0);
    });
});

describe('esMesDePago', () => {
    const { esMesDePago, ym } = require('../src/utils/calculations');

    // Expresión que había copiada en línea en dashboardService antes de extraerla
    const original = (desde, mes, frec) => {
        const fm = frec > 1 ? frec : 1;
        const [dy, dm] = desde.split('-').map(Number);
        const [ty, tm] = mes.split('-').map(Number);
        return ((ty - dy) * 12 + (tm - dm)) % fm === 0;
    };

    test('equivale a la expresión original en una rejilla de casos', () => {
        const desdes = ['2024-01', '2024-11', '2025-06'];
        for (const desde of desdes) {
            for (const frec of [undefined, 0, 1, 2, 3, 6, 12]) {
                for (let y = 2023; y <= 2027; y++) {
                    for (let m = 1; m <= 12; m++) {
                        expect(esMesDePago(desde, ym(y, m), frec)).toBe(original(desde, ym(y, m), frec));
                    }
                }
            }
        }
    });

    test('trimestral desde enero paga en enero, abril, julio y octubre', () => {
        const pagos = [];
        for (let m = 1; m <= 12; m++) if (esMesDePago('2026-01', ym(2026, m), 3)) pagos.push(m);
        expect(pagos).toEqual([1, 4, 7, 10]);
    });
});
