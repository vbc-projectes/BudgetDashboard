/**
 * Gasto fraccionado: el reparto del importe (Importes.repartir) y las fechas
 * de cada parte (Fechas.sumarMeses), comunes a la pestaña Gastos y a la
 * versión móvil.
 */
const { repartir } = require('../public/js/shared/importes');
const { sumarMeses } = require('../public/js/shared/fechas');

describe('Importes.repartir', () => {
    test('los céntimos que sobran van a las primeras partes y la suma cuadra', () => {
        expect(repartir(100, 3)).toEqual([33.34, 33.33, 33.33]);
        expect(repartir(10, 4)).toEqual([2.5, 2.5, 2.5, 2.5]);
        expect(repartir(0.05, 3)).toEqual([0.02, 0.02, 0.01]);
        const partes = repartir(1234.57, 7);
        expect(Math.round(partes.reduce((a, b) => a + b, 0) * 100)).toBe(123457);
    });

    test('una parte (o un número no válido) es el importe entero', () => {
        expect(repartir(19.99, 1)).toEqual([19.99]);
        expect(repartir(19.99, 0)).toEqual([19.99]);
        expect(repartir(19.99, NaN)).toEqual([19.99]);
    });
});

describe('Fechas.sumarMeses', () => {
    test('suma meses y cambia de año', () => {
        expect(sumarMeses('2026-12-07', 0)).toBe('2026-12-07');
        expect(sumarMeses('2026-12-07', 1)).toBe('2027-01-07');
        expect(sumarMeses('2026-03-15', 13)).toBe('2027-04-15');
        expect(sumarMeses('2026-03-15', -3)).toBe('2025-12-15');
    });

    test('un día que no existe en el mes de destino pasa al último del mes', () => {
        expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28');
        expect(sumarMeses('2028-01-31', 1)).toBe('2028-02-29');
        expect(sumarMeses('2026-01-31', 2)).toBe('2026-03-31');
        expect(sumarMeses('2026-08-31', 1)).toBe('2026-09-30');
    });
});
