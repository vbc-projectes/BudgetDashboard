describe('tabModules feature modules', () => {
    beforeAll(() => {
        jest.resetModules();
        global.window = global;

        delete global.ImportacionMapping;
        delete global.ImportacionSavedFiles;
        delete global.HuchaSubhuchasModule;

        require('../public/js/tabModules/importacion/importacion.mapping.js');
        require('../public/js/tabModules/importacion/importacion.savedFiles.js');
        require('../public/js/tabModules/hucha/hucha.subhuchas.js');
    });

    afterAll(() => {
        delete global.window;
        delete global.ImportacionMapping;
        delete global.ImportacionSavedFiles;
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

});
