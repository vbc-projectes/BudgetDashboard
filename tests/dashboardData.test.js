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

// Filas como las de /ahorros-mes (dashboardService.getAhorrosMes)
const FILAS = [
    { mes: '2026-01', ingresos: 1000, gastos: 400, total_gastos: 450, cuentas_remuneradas: 20, retencion_cr: 4,
        total_ingreso: 1270, impuesto_renta: 254, impuesto_otros: 50, ahorros: 516 },
    { mes: '2026-02', ingresos: 1000, gastos: 600, total_gastos: 600, cuentas_remuneradas: 10, retencion_cr: 0,
        total_ingreso: 1160, impuesto_renta: 150, impuesto_otros: 0, ahorros: 410 }
];

const entrada = (extra = {}) => ({
    dataTotales: FILAS,
    dataAhorrosReal: [{ ingresos: 900, ahorros: 300 }],
    dataCat: { ingresos: { Nómina: 2000 }, gastos: { Casa: 800, Comida: 200 } },
    ...extra
});

test('totales y series del periodo salen de los campos de /ahorros-mes', () => {
    const r = window.DashboardData.calcularPeriodo(entrada());
    expect(r.meses).toEqual(['2026-01', '2026-02']);
    expect(r.totalGastos).toBe(1050);          // total_gastos (con compras de bolsa)
    expect(r.gastosMes).toEqual([400, 600]);
    expect(r.totalImpuestosStandalone).toBe(50);
    expect(r.totalGastosConImpuestos).toBe(1100);
    expect(r.gastosConImpuestosMes).toEqual([500, 600]);
    expect(r.incomeBruto).toBe(2430);
    expect(r.incomeNeto).toBe(2430 - 404);
    expect(r.ingresosTotalesMes).toEqual([1270, 1160]);
    expect(r.ingresoNetoMes).toEqual([1016, 1010]);
    expect(r.cuentasRemuneradasNetasMes).toEqual([16, 10]);
    expect(r.totalRetencionCR).toBe(4);
    expect(r.impuestosIngresosNetMes).toEqual([250, 150]);
    expect(r.totalImpuestosIngresosNoCR).toBe(400);
    expect(r.ratioAhorro).toBeCloseTo(926 / 2430 * 100);
    expect([r.catGastos, r.valGastos]).toEqual([['Casa', 'Comida'], [800, 200]]);
    expect([r.ingresosRealesMes, r.ahorrosRealesMes]).toEqual([[900], [300]]);
});

test('el reparto del ingreso bruto suma 100 %: gastos + impuestos + ahorro', () => {
    const r = window.DashboardData.calcularPeriodo(entrada());
    const partes = r.totalGastos + r.totalImpuestosIngresosNoCR + r.totalRetencionCR + r.totalImpuestosStandalone + r.totalAhorros;
    expect(partes).toBeCloseTo(r.incomeBruto);
});

test('los KPIs del periodo actual y los de la comparativa usan la misma definición', () => {
    const r = window.DashboardData.calcularPeriodo(entrada());
    const resumen = window.DashboardData.resumirPeriodo(FILAS);
    expect(resumen).toEqual({
        ingresosBrutos: r.incomeBruto,
        ingresoNeto: r.incomeNeto,
        gastosConImpuestos: r.totalGastosConImpuestos,
        ahorros: r.totalAhorros,
        ratioAhorro: r.ratioAhorro
    });
});

test('sin filas, sin reales ni ingresos: ceros', () => {
    expect(window.DashboardData.resumirPeriodo(null)).toEqual({ ingresosBrutos: 0, ingresoNeto: 0, gastosConImpuestos: 0, ahorros: 0, ratioAhorro: 0 });
    const r = window.DashboardData.calcularPeriodo(entrada({ dataTotales: [{ mes: '2026-01' }], dataAhorrosReal: null }));
    expect(r.ingresosRealesMes).toEqual([]);
    expect(r.ratioAhorro).toBe(0);
    expect(r.ingresosTotalesMes).toEqual([0]);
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
