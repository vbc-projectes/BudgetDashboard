/**
 * DUP-14: un solo parser CSV (Importación e Inversiones) y un solo lector de
 * importes (Importación y Hucha).
 */
const { parsear, BOM } = require('../public/js/shared/csv');
const Importes = require('../public/js/shared/importes');

describe('Csv.parsear', () => {
    test('extracto bancario: punto y coma, BOM, CRLF, comillas y salto de línea dentro de un campo', () => {
        const texto = BOM + 'Fecha;Concepto;Importe\r\n'
            + '03/11/2026;"Recibo luz; noviembre";-60,25\r\n'
            + '\r\n'
            + '04/11/2026;"Transferencia\r\ncon nota de dos líneas";1.200,00\r\n'
            + '05/11/2026;"Dice ""hola""";3\r\n';
        const { columnas, filas } = parsear(texto);
        expect(columnas).toEqual(['Fecha', 'Concepto', 'Importe']);
        expect(filas).toEqual([
            { Fecha: '03/11/2026', Concepto: 'Recibo luz; noviembre', Importe: '-60,25' },
            { Fecha: '04/11/2026', Concepto: 'Transferencia\r\ncon nota de dos líneas', Importe: '1.200,00' },
            { Fecha: '05/11/2026', Concepto: 'Dice "hola"', Importe: '3' }
        ]);
    });

    test('Trade Republic: comas, campos entre comillas y filas cortas', () => {
        const texto = 'date,category,type,name,shares,price\n'
            + '2026-10-01,TRADING,BUY,"Apple, Inc.",2,"150.5"\n'
            + '2026-10-02,TRADING,SELL\n';
        const { filas } = parsear(texto, { separador: ',' });
        expect(filas[0]).toEqual({ date: '2026-10-01', category: 'TRADING', type: 'BUY', name: 'Apple, Inc.', shares: '2', price: '150.5' });
        expect(filas[1]).toMatchObject({ type: 'SELL', name: '', shares: '' });
    });

    test('detecta el separador por la cabecera y no cuenta los que van entre comillas', () => {
        expect(parsear('a\tb\n1\t2').filas).toEqual([{ a: '1', b: '2' }]);
        expect(parsear('"x;y",b,c\n1,2,3').columnas).toEqual(['x;y', 'b', 'c']);
        expect(parsear('a;b,c\n1;2,3').columnas).toEqual(['a', 'b,c']);
    });

    test('vacío o solo cabecera: sin filas', () => {
        expect(parsear('')).toEqual({ columnas: [], filas: [] });
        expect(parsear(null)).toEqual({ columnas: [], filas: [] });
        expect(parsear('a;b\n\n')).toEqual({ columnas: ['a', 'b'], filas: [] });
    });
});

describe('Importes.parsear', () => {
    test.each([
        ['1.234,56 €', 1234.56],
        ['€ 9.876,50', 9876.5],
        ['-12.5', -12.5],
        ['1,234.50', 1234.5],
        ['12,5', 12.5],
        ['(30,00)', -30],
        ['45,00 Debe', -45],
        ['45,00 Haber', 45],
        [7, 7]
    ])('%p → %p', (texto, numero) => {
        expect(Importes.parsear(texto)).toBeCloseTo(numero, 6);
    });

    test('sin importe: NaN', () => {
        expect(Importes.parsear('')).toBeNaN();
        expect(Importes.parsear(null)).toBeNaN();
        expect(Importes.parsear('abc')).toBeNaN();
        expect(Importes.parsear(Infinity)).toBeNaN();
    });
});
