// BUG-03 solo se ve con un huso horario por delante de UTC (España).
process.env.TZ = 'Europe/Madrid';

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

describe('importacion bancaria full flow', () => {
    let dom;
    let window;
    let fetchMock;

    const flushAsync = async (ticks = 6) => {
        for (let i = 0; i < ticks; i += 1) {
            await Promise.resolve();
        }
    };

    beforeEach(() => {
        jest.resetModules();

        const htmlPath = path.join(__dirname, '../public/Pestañas/importacionBancaria/importacionBancaria.html');
        const html = fs.readFileSync(htmlPath, 'utf8');

        dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
            url: 'http://localhost',
            runScripts: 'outside-only'
        });

        window = dom.window;

        fetchMock = jest.fn(async (url, options = {}) => {
            if (url === '/categorias') {
                return {
                    json: async () => ({
                        gastos: [{ id: 11, nombre: 'Alimentacion' }],
                        ingresos: [{ id: 22, nombre: 'Salario' }]
                    })
                };
            }

            if (url === '/dashboard') {
                return {
                    json: async () => ({
                        gastos_reales: [],
                        ingresos_reales: []
                    })
                };
            }

            if (url === '/import/gasto_real' || url === '/import/ingreso_real') {
                const payload = JSON.parse(options.body || '{"datos":[]}');
                return {
                    json: async () => ({
                        success: true,
                        exitosos: Array.isArray(payload.datos) ? payload.datos.length : 0,
                        fallidos: 0
                    })
                };
            }

            throw new Error(`Unexpected fetch call: ${url}`);
        });

        window.fetch = fetchMock;
        window.showAlert = jest.fn();
        window.notifyInfo = jest.fn();
        window.notifySuccess = jest.fn();
        window.notifyError = jest.fn();
        window.formatCurrency = (value) => `EUR ${Number(value).toFixed(2)}`;
        window.cargarResumenPeriodos = jest.fn();

        window.traducciones = { es: {} };
        window.idiomaActual = 'es';

        window.TabTextUtils = {
            normalizarTexto: (texto) => String(texto || '').toLowerCase().trim(),
            escapeHtml: (texto) => String(texto || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;')
        };

        window.traducir = (clave, fallback) => fallback ?? clave;

        window.ImportacionCoreUtils = {
            parseImporte: (valor) => Number(valor),
            inferirTipo: (normalizar, valorTipo, importe) => {
                const tipo = normalizar(valorTipo || '');
                if (tipo.includes('ing')) return 'ingreso';
                if (tipo.includes('gas')) return 'gasto';
                return Number(importe) >= 0 ? 'ingreso' : 'gasto';
            }
        };

        window.ImportacionCategoriaUtils = {
            crearMapaConceptosGuardados: () => new Map(),
            resolverCategoriaSugerida: () => ({ categoriaId: null, origen: null })
        };

        window.ImportacionCharts = {
            actualizarKpisAnalisis: jest.fn(),
            generarGraficoCategoria: jest.fn(),
            generarGraficoIngresoVsGasto: jest.fn(),
            generarGraficoEvolucionSaldo: jest.fn(),
            generarGraficoMovimientosPorMes: jest.fn()
        };

        window.ImportacionSavedFiles = {};

        window.eval(fs.readFileSync(path.join(__dirname, '../public/js/shared/fechas.js'), 'utf8'));
        window.eval(fs.readFileSync(path.join(__dirname, '../public/js/tabModules/utils/dashboardCoreUtils.js'), 'utf8'));

        window.eval(fs.readFileSync(path.join(__dirname, '../public/js/datosCompartidos.js'), 'utf8'));
        const corePath = path.join(__dirname, '../public/js/tabModules/importacion/importacion.core.js');
        const coreCode = fs.readFileSync(corePath, 'utf8');
        // Mismo eval: los const de nivel superior no se comparten entre evals.
        window.eval([
            fs.readFileSync(path.join(__dirname, '../public/js/userStorage.js'), 'utf8'),
            fs.readFileSync(path.join(__dirname, '../public/js/tabModules/importacion/importacion.persistencia.js'), 'utf8'),
            fs.readFileSync(path.join(__dirname, '../public/js/tabModules/importacion/importacion.categorias.js'), 'utf8'),
            fs.readFileSync(path.join(__dirname, '../public/js/tabModules/importacion/importacion.wizard.js'), 'utf8'),
            coreCode
        ].join('\n;\n'));
    });

    afterEach(() => {
        if (dom && dom.window) {
            dom.window.close();
        }
    });

    test('goes from analysis save to category assignment and persists to DB endpoints', async () => {
        window.estadoImportacion.datosMapados = [
            {
                fecha: new Date('2026-01-10T12:00:00Z'),
                concepto: 'Supermercado',
                importe: 54.2,
                tipo: 'gasto'
            },
            {
                fecha: new Date('2026-01-12T12:00:00Z'),
                concepto: 'Nomina',
                importe: 1500,
                tipo: 'ingreso'
            }
        ];
        window.estadoImportacion.conceptosSeleccionados = ['Supermercado', 'Nomina'];
        window.estadoImportacion.nombreArchivoOrigen = 'extract.csv';
        window.estadoImportacion.archivoNuevo = false;

        window.initImportacion();

        window.document.getElementById('btnGuardarEnBD').click();
        await flushAsync(20);

        expect(window.estadoImportacion.guardarEnBdPendiente).toBe(true);

        const selects = window.document.querySelectorAll('.categoria-select');
        expect(selects.length).toBe(2);

        window.document.getElementById('btnConfirmarCategorias').click();
        await flushAsync(20);

        expect(window.estadoImportacion.guardarEnBdPendiente).toBe(false);

        const gastoCall = fetchMock.mock.calls.find(([url]) => url === '/import/gasto_real');
        const ingresoCall = fetchMock.mock.calls.find(([url]) => url === '/import/ingreso_real');

        expect(gastoCall).toBeTruthy();
        expect(ingresoCall).toBeTruthy();

        const gastoPayload = JSON.parse(gastoCall[1].body);
        const ingresoPayload = JSON.parse(ingresoCall[1].body);

        expect(gastoPayload).toEqual({
            datos: [
                {
                    fecha: '2026-01-10',
                    descripcion: 'Supermercado',
                    monto: 54.2,
                    categoria_id: 11,
                    archivo_origen: 'extract.csv'
                }
            ]
        });

        expect(ingresoPayload).toEqual({
            datos: [
                {
                    fecha: '2026-01-12',
                    descripcion: 'Nomina',
                    monto: 1500,
                    categoria_id: 22,
                    archivo_origen: 'extract.csv'
                }
            ]
        });

        const successAlert = window.showAlert.mock.calls.some(([mensaje]) =>
            String(mensaje).includes('Guardados: 2/2 registros')
        );
        expect(successAlert).toBe(true);
    });

    test('ARQ-09: elegir una categoría en la tabla la deja en el estado; con todas, guardar no vuelve a pedirlas', async () => {
        window.estadoImportacion.datosMapados = [
            { fecha: new Date('2026-01-10T12:00:00Z'), concepto: 'Supermercado', importe: 54.2, tipo: 'gasto' }
        ];
        window.estadoImportacion.conceptosSeleccionados = [];
        window.initImportacion();

        window.document.getElementById('btnGuardarEnBD').click();
        await flushAsync(20);
        const select = window.document.querySelector('.categoria-select');
        // Una sola categoría posible: ya viene elegida
        expect(select.value).toBe('11');
        select.value = '';
        select.dispatchEvent(new window.Event('change', { bubbles: true }));
        expect(window.estadoImportacion.categoriasPorConcepto).toEqual({});
        select.value = '11';
        select.dispatchEvent(new window.Event('change', { bubbles: true }));
        expect(window.estadoImportacion.categoriasPorConcepto).toEqual({ supermercado: 11 });

        window.estadoImportacion.guardarEnBdPendiente = false;
        window.document.getElementById('btnGuardarEnBD').click();
        await flushAsync(20);
        expect(window.estadoImportacion.guardarEnBdPendiente).toBe(false);
        expect(fetchMock.mock.calls.some(([url]) => url === '/import/gasto_real')).toBe(true);
    });

    test('BUG-40: el gráfico de evolución del saldo se genera (antes ReferenceError: t)', () => {
        expect(() => window.ImportacionBancaria.generarGraficoEvolucionSaldo([], [], ['Saldo'])).not.toThrow();
        expect(window.ImportacionCharts.generarGraficoEvolucionSaldo).toHaveBeenCalled();
    });

    test('BUG-04: al cambiar de usuario el borrador del anterior desaparece y no vuelve', () => {
        window.eval(fs.readFileSync(path.join(__dirname, '../public/js/main/users-window.js'), 'utf8'));
        window.scrollPositions = {};

        window.estadoImportacion.datosMapados = [{ fecha: new window.Date(2026, 0, 5), concepto: 'Bizum de A', importe: 5, tipo: 'gasto' }];
        window.estadoImportacion.conceptosSeleccionados = ['Bizum de A'];

        window.resetUserScopedState();          // cambio al usuario B
        window.persistirBorradorImportacion();  // B sale de la pestaña

        expect(window.estadoImportacion.datosMapados).toEqual([]);
        expect(window.estadoImportacion.conceptosSeleccionados).toEqual([]);
    });

    test('BUG-03: una fecha leída del extracto (medianoche local) se guarda en su día', async () => {
        // parseDate devuelve new Date(año, mes, día): medianoche local, 23:00 UTC del día anterior.
        window.estadoImportacion.datosMapados = [
            { fecha: new window.Date(2026, 0, 1), concepto: 'Supermercado', importe: 10, tipo: 'gasto' }
        ];
        window.estadoImportacion.conceptosSeleccionados = ['Supermercado'];
        window.estadoImportacion.nombreArchivoOrigen = 'extract.csv';
        window.estadoImportacion.archivoNuevo = false;

        window.initImportacion();
        window.document.getElementById('btnGuardarEnBD').click();
        await flushAsync(20);
        window.document.getElementById('btnConfirmarCategorias').click();
        await flushAsync(20);

        const gastoCall = fetchMock.mock.calls.find(([url]) => url === '/import/gasto_real');
        expect(JSON.parse(gastoCall[1].body).datos[0].fecha).toBe('2026-01-01');
    });
});
