describe('tabModules feature modules', () => {
    beforeAll(() => {
        jest.resetModules();
        global.window = global;

        delete global.ImportacionMapping;
        delete global.ImportacionSavedFiles;
        delete global.IngresosAssetsModule;
        delete global.HuchaSubhuchasModule;

        require('../public/js/tabModules/importacion/importacion.mapping.js');
        require('../public/js/tabModules/importacion/importacion.savedFiles.js');
        require('../public/js/tabModules/ingresos/ingresos.assets.js');
        require('../public/js/tabModules/hucha/hucha.subhuchas.js');
    });

    afterAll(() => {
        delete global.window;
        delete global.ImportacionMapping;
        delete global.ImportacionSavedFiles;
        delete global.IngresosAssetsModule;
        delete global.HuchaSubhuchasModule;
    });

    test('ImportacionMapping parseDate soporta texto y serial de Excel', () => {
        const dateFromText = global.ImportacionMapping.parseDate('31/01/2026', 'DD/MM/YYYY');
        expect(dateFromText).toBeInstanceOf(Date);
        expect(dateFromText.getFullYear()).toBe(2026);
        expect(dateFromText.getMonth()).toBe(0);
        expect(dateFromText.getDate()).toBe(31);

        const excelDate = global.ImportacionMapping.parseDate('45569', 'DD/MM/YYYY');
        expect(excelDate).toBeInstanceOf(Date);
        expect(Number.isNaN(excelDate.getTime())).toBe(false);
    });

    test('ImportacionSavedFiles convierte filas a CSV escapando comillas', () => {
        const csv = global.ImportacionSavedFiles.convertirDatosACSV([
            { concepto: 'Pago "Tarjeta"', importe: 120.5 },
            { concepto: 'Nómina', importe: 2000 }
        ]);

        expect(csv).toContain('concepto,importe');
        expect(csv).toContain('"Pago ""Tarjeta""","120.5"');
        expect(csv.split('\n').length).toBe(3);
    });

    test('IngresosAssetsModule crea controlador con API esperada', () => {
        const controller = global.IngresosAssetsModule.createAssetModule({
            ingresosManager: {
                formatCurrency: (v) => `€${v}`,
                parseAmount: (v) => Number(v) || 0,
                t: (k) => k,
                loadData: jest.fn()
            },
            ingresosRealesManager: {},
            showAlert: jest.fn(),
            showConfirm: jest.fn(),
            notifySuccess: jest.fn(),
            cargarResumenPeriodos: jest.fn()
        });

        expect(typeof controller.cargarAssets).toBe('function');
        expect(typeof controller.openSellModal).toBe('function');
        expect(typeof controller.updateSellCalculations).toBe('function');
    });

    test('HuchaSubhuchasModule calcula saldo acumulado hasta mes actual', () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-06-15T10:00:00Z'));

        const controller = global.HuchaSubhuchasModule.createSubhuchasController({
            showAlert: jest.fn(),
            showConfirm: jest.fn(),
            notifySuccess: jest.fn(),
            notifyError: jest.fn(),
            cargarResumenPeriodos: jest.fn()
        });

        const saldo = controller.calcularSaldo(
            {
                aportacion_inicial: 100,
                aportacion_mensual: 10,
                desde: '2026-01',
                hasta: '2026-12'
            },
            [
                { fecha: '2026-03-03', monto: 5 },
                { fecha: '2026-07-01', monto: 7 }
            ]
        );

        expect(saldo).toBe(155);
        jest.useRealTimers();
    });
});
