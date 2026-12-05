/**
 * ARQ-08: tarjetas KPI (dashboard.kpis.js) y estadísticas (dashboard.data.js)
 * fuera de la closure de initDashboard.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const IDS = ['Ingresos', 'Gastos', 'Ahorros', 'Neto', 'Ratio', 'PeriodoIngresos', 'DeltaIngresos', 'DeltaGastos', 'DeltaAhorros', 'DeltaNeto'];

let window;
beforeEach(() => {
    ({ window } = new JSDOM(`<!doctype html><body>${IDS.map(id => `<span id="dashKpi${id}"></span>`).join('')}
        <div id="dashboard"></div><div id="dashboardLoader" class="hidden"></div></body>`, { runScripts: 'outside-only' }));
    window.traducir = (k, f) => f;
    window.eval(leer('public/js/main/moneda.js'));
    ['utils/dashboardCoreUtils', 'dashboard/dashboard.data', 'dashboard/dashboard.kpis']
        .forEach(f => window.eval(leer(`public/js/tabModules/${f}.js`)));
});
afterEach(() => window.close());

const texto = id => window.document.getElementById('dashKpi' + id).textContent;
const clases = id => window.document.getElementById('dashKpi' + id).className;

test('pinta totales, ratio y deltas frente al periodo anterior', () => {
    window.DashboardKpis.actualizarResumenKpis({
        totalIngresos: 2000, totalGastosConImpuestos: 1500, totalAhorros: 500, ingresoNeto: 500, ratioAhorro: 25,
        desde: '2026-01-01', hasta: '2026-03-31',
        comparativa: { totalIngresos: 1800, totalGastosConImpuestos: 1500, totalAhorros: 600, ingresoNeto: 300 }
    });
    expect(texto('Ingresos')).toContain('2000');
    expect(texto('Ratio')).toBe('Ratio ahorro 25.0%');
    expect(texto('PeriodoIngresos')).toContain('2026');
    expect(texto('DeltaIngresos')).toMatch(/^vs periodo anterior: \+/);
    expect(clases('DeltaIngresos')).toBe('is-positive');
    expect(clases('DeltaGastos')).toBe('is-neutral');
    expect(clases('DeltaAhorros')).toBe('is-negative');
});

test('sin comparativa: texto base y deltas neutros', () => {
    window.DashboardKpis.actualizarResumenKpis({ desde: '', hasta: '' });
    expect(texto('DeltaNeto')).toBe('Sin comparativa');
    expect(clases('DeltaNeto')).toBe('is-neutral');
    expect(texto('PeriodoIngresos')).toBe('Periodo activo');
});

test('estado de carga: muestra y oculta el loader', () => {
    const loader = window.document.getElementById('dashboardLoader');
    window.DashboardKpis.setDashboardLoadingState(true);
    expect(loader.classList.contains('hidden')).toBe(false);
    expect(window.document.getElementById('dashboard').classList.contains('is-loading')).toBe(true);
    window.DashboardKpis.setDashboardLoadingState(false);
    expect(loader.classList.contains('hidden')).toBe(true);
});

test('media y desviación muestral ignoran NaN', () => {
    const { calcularMedia, calcularDesviacion } = window.DashboardData;
    expect(calcularMedia([1, 2, 3, NaN])).toBe(2);
    expect(calcularMedia([])).toBe(0);
    expect(calcularDesviacion([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(Math.sqrt(32 / 7));
    expect(calcularDesviacion([5])).toBe(0);
});
