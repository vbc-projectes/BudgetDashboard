/**
 * ARQ-08: cálculos del panel fuera de actualizarDashboard (dashboard.data.js).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

let window;
beforeAll(() => {
    ({ window } = new JSDOM('<!doctype html>', { runScripts: 'outside-only' }));
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/tabModules/dashboard/dashboard.data.js'), 'utf8'));
});
afterAll(() => window.close());

const entrada = (extra = {}) => ({
    dataTotales: [
        { mes: '2026-01', ingresos: 1000, gastos: 400, total_gastos: 450, cuentas_remuneradas: 20, retencion_cr: 4, ahorros: 570 },
        { mes: '2026-02', ingresos: 1000, gastos: 600, cuentas_remuneradas: 10, ahorros: 410 }
    ],
    dataAhorrosReal: [{ ingresos: 900, ahorros: 300 }],
    dataCat: { ingresos: { Nómina: 2000 }, gastos: { Casa: 800, Comida: 200 } },
    dataImpuestosMes: [{ impuestos: 150 }, { impuestos: 150 }],
    dataGastoMes: { '2026-01': { Casa: 400, taxes: 50 }, '2026-02': { Casa: 600 } },
    labelsMeses: ['2026-01', '2026-02'],
    simpleMode: false,
    ...extra
});

test('totales y series del periodo', () => {
    const r = window.DashboardData.calcularPeriodo(entrada());
    expect(r.meses).toEqual(['2026-01', '2026-02']);
    expect(r.totalGastos).toBe(1050);          // total_gastos manda sobre gastos
    expect(r.totalImpuestosStandalone).toBe(50);
    expect(r.totalGastosConImpuestos).toBe(1100);
    expect(r.gastosConImpuestosMes).toEqual([450, 600]);
    expect(r.incomeBruto).toBe(2000 + 30 + 300);
    expect(r.incomeNeto).toBe(2030);
    expect(r.ingresosTotalesMes).toEqual([1170, 1160]);
    expect(r.ingresoNetoMes).toEqual([1020, 1010]);
    expect(r.cuentasRemuneradasNetasMes).toEqual([16, 10]);
    expect(r.totalImpuestosIngresosNoCR).toBe(296);
    expect(r.impuestosIngresosNetMes).toEqual([146, 150]);
    expect(r.ratioAhorro).toBeCloseTo(980 / 2330 * 100);
    expect([r.catGastos, r.valGastos]).toEqual([['Casa', 'Comida'], [800, 200]]);
    expect([r.ingresosRealesMes, r.ahorrosRealesMes]).toEqual([[900], [300]]);
});

test('modo simple: sin impuestos propios; sin reales ni ingresos: ceros', () => {
    const r = window.DashboardData.calcularPeriodo(entrada({ simpleMode: true, dataAhorrosReal: null, dataImpuestosMes: null }));
    expect(r.totalImpuestosStandalone).toBe(0);
    expect(r.ingresosRealesMes).toEqual([]);
    expect(r.impuestosMes).toEqual([]);
    const vacio = window.DashboardData.calcularPeriodo(entrada({ dataTotales: [{ mes: '2026-01' }] }));
    expect(vacio.ratioAhorro).toBe(0);
});

test('interés de la CR: proporcional a los días dentro del periodo, por categoría', () => {
    const cuentas = [
        { categoria: 'Intereses', desde: '2026-01', hasta: '2026-12', interes_generado: 120 },
        { categoria: 'Intereses', desde: '2027-01', hasta: '2027-06', interes_generado: 50 }, // fuera
        { categoria: 'Otra', desde: '2026-01', hasta: '2026-12', interes_generado: 0 }
    ];
    const r = window.DashboardData.interesCuentasPorCategoria(cuentas, '2026-01-28', '2026-12-28');
    expect(r.Intereses).toBeCloseTo(120);
    expect(r.Otra).toBe(0);
    const mitad = window.DashboardData.interesCuentasPorCategoria(cuentas.slice(0, 1), '2026-01-28', '2026-07-01');
    expect(mitad.Intereses).toBeGreaterThan(55);
    expect(mitad.Intereses).toBeLessThan(65);
    expect(window.DashboardData.interesCuentasPorCategoria(null, '2026-01-01', '2026-02-01')).toEqual({});
});

test('BUG-44: una cuenta abierta reparte su interés hasta hoy, no hasta el año 9999', () => {
    // interes_generado de una cuenta abierta es el acumulado hasta el mes en curso (BUG-43)
    const hoy = new Date(2026, 11, 15);
    const abiertas = [
        { categoria: 'Sin fin', desde: '2026-01', hasta: '9999-12', interes_generado: 110 },
        { categoria: 'Sin hasta', desde: '2026-01', hasta: null, interes_generado: 110 }
    ];
    const r = window.DashboardData.interesCuentasPorCategoria(abiertas, '2026-01-28', '2026-12-31', hoy);
    expect(r['Sin fin']).toBeCloseTo(110, 0);
    expect(r['Sin hasta']).toBeCloseTo(110, 0);
});
