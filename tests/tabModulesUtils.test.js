describe('tabModules shared utils', () => {
    let storage = {};

    beforeAll(() => {
        jest.resetModules();
        global.window = global;
        global.localStorage = {
            getItem: (key) => (Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null),
            setItem: (key, value) => {
                storage[key] = String(value);
            },
            removeItem: (key) => {
                delete storage[key];
            },
            clear: () => {
                storage = {};
            }
        };

        delete global.TabTextUtils;
        delete global.DashboardCoreUtils;
        delete global.ImportacionCoreUtils;
        delete global.TabUiCommonUtils;

        require('../public/js/tabModules/utils/textUtils.js');
        global.Fechas = require('../public/js/shared/fechas.js');
        require('../public/js/tabModules/utils/dashboardCoreUtils.js');
        require('../public/js/tabModules/utils/importacionCoreUtils.js');
        require('../public/js/tabModules/utils/uiCommonUtils.js');
    });

    beforeEach(() => {
        global.localStorage.clear();
    });

    afterAll(() => {
        delete global.window;
        delete global.localStorage;
        delete global.TabTextUtils;
        delete global.DashboardCoreUtils;
        delete global.ImportacionCoreUtils;
        delete global.TabUiCommonUtils;
        delete global.gestorIdiomas;
    });

    test('TabTextUtils normaliza y escapa texto', () => {
        expect(global.TabTextUtils.normalizarTexto(' ÁRbol, Ñandú!  ')).toBe('arbol nandu');
        expect(global.TabTextUtils.escapeHtml('<b>"ok"</b>')).toBe('&lt;b&gt;&quot;ok&quot;&lt;/b&gt;');
    });

    test('ImportacionCoreUtils parseImporte soporta formatos europeos y negativos', () => {
        expect(global.ImportacionCoreUtils.parseImporte('1.234,56 €')).toBeCloseTo(1234.56, 2);
        expect(global.ImportacionCoreUtils.parseImporte('(45,80)')).toBeCloseTo(-45.8, 2);
        expect(global.ImportacionCoreUtils.parseImporte('debe 10,00')).toBeCloseTo(-10, 2);
    });

    test('ImportacionCoreUtils infiere tipo por texto o signo', () => {
        const normalizar = (v) => String(v || '').toLowerCase().trim();
        expect(global.ImportacionCoreUtils.inferirTipo(normalizar, 'Abono recibido', -20)).toBe('ingreso');
        expect(global.ImportacionCoreUtils.inferirTipo(normalizar, 'cargo mensual', 50)).toBe('gasto');
        expect(global.ImportacionCoreUtils.inferirTipo(normalizar, '', -1)).toBe('gasto');
    });

    test('DashboardCoreUtils calcula rango comparativo y resumen de periodo', () => {
        const rango = global.DashboardCoreUtils.obtenerRangoComparativo('2026-03-01', '2026-03-31');
        expect(rango).toEqual({ desde: '2026-01-29', hasta: '2026-02-28' });

        const resumen = global.DashboardCoreUtils.crearResumenPeriodo([
            {
                ingresos: 100,
                impuestos_ingresos: 20,
                cuentas_remuneradas: 10,
                gastos: 50,
                impuestos_otros: 5,
                ahorros: 30
            }
        ]);

        expect(resumen.ingresosBrutos).toBe(130);
        expect(resumen.gastosConImpuestos).toBe(55);
        expect(resumen.ingresoNeto).toBe(110);
        expect(resumen.ratioAhorro).toBeCloseTo(23.08, 2);
    });

    test('DashboardCoreUtils persiste y recupera preferencias en localStorage', () => {
        global.DashboardCoreUtils.guardarPreferenciasDashboard('dash:prefs', { vista: 'mensual' });
        global.DashboardCoreUtils.guardarPreferenciasDashboard('dash:prefs', { moneda: 'EUR' });

        expect(global.DashboardCoreUtils.cargarPreferenciasDashboard('dash:prefs')).toEqual({
            vista: 'mensual',
            moneda: 'EUR'
        });
    });

    test('TabUiCommonUtils getText usa fallback y parsea importes locales', () => {
        global.traducir = (key, fallback) => (key === 'ok' ? 'texto-ok' : (fallback ?? key));

        expect(global.TabUiCommonUtils.getText('ok', 'fallback')).toBe('texto-ok');
        expect(global.TabUiCommonUtils.getText('missing.key', 'fallback')).toBe('fallback');
        expect(global.TabUiCommonUtils.parseLocaleAmount('€ 9.876,50')).toBeCloseTo(9876.5, 2);
        delete global.traducir;
    });
});

describe('TabTextUtils.escapeHtml (DUP-06)', () => {
    beforeAll(() => {
        global.window = global;
        delete global.TabTextUtils;
        jest.resetModules();
        require('../public/js/tabModules/utils/textUtils.js');
    });
    afterAll(() => {
        delete global.window;
        delete global.TabTextUtils;
    });
    test('escapa comillas simples y muestra 0', () => {
        expect(global.TabTextUtils.escapeHtml("a'b")).toBe('a&#39;b');
        expect(global.TabTextUtils.escapeHtml(0)).toBe('0');
        expect(global.TabTextUtils.escapeHtml(null)).toBe('');
        expect(global.TabTextUtils.escapeHtml(undefined)).toBe('');
    });
});
