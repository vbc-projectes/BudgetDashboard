/**
 * Reglas de los registros recurrentes (gastos/ingresos mensuales).
 *
 * Fuente única para el backend (require desde src/utils/calculations.js) y el
 * navegador (window.Recurrentes): el calendario de Gastos y el dashboard tienen
 * que dar el mismo importe para el mismo mes (BUG-14).
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.Recurrentes = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // fechaBase/fechaObjetivo se repiten en cada combinación fila×mes de las
    // agregaciones: cachear el parseo evita crear el mismo Date una y otra vez.
    const fechas = new Map();

    /** 'YYYY-MM' → día 1 de ese mes (hora local); otra cadena → new Date(valor). */
    function parseIpcDate(value) {
        if (!value) return null;
        if (value instanceof Date) return value;
        let d = fechas.get(value);
        if (d === undefined) {
            if (/^\d{4}-\d{2}$/.test(value)) {
                const [y, m] = value.split('-').map(Number);
                d = new Date(y, m - 1, 1);
            } else {
                d = new Date(value);
            }
            fechas.set(value, d);
        }
        return d;
    }

    /** Aniversarios completos entre dos fechas (0 si hasta < desde). */
    function contarAniosCompletos(desdeDate, hastaDate) {
        if (!desdeDate || !hastaDate || Number.isNaN(desdeDate.getTime()) || Number.isNaN(hastaDate.getTime())) {
            return 0;
        }
        if (hastaDate < desdeDate) return 0;
        let years = hastaDate.getFullYear() - desdeDate.getFullYear();
        const desdeMonth = desdeDate.getMonth(), desdeDay = desdeDate.getDate();
        const hastaMonth = hastaDate.getMonth(), hastaDay = hastaDate.getDate();
        if (hastaMonth < desdeMonth || (hastaMonth === desdeMonth && hastaDay < desdeDay)) {
            years -= 1;
        }
        return Math.max(0, years);
    }

    /**
     * Importe con la subida del IPC aplicada una vez por aniversario completo
     * desde `fechaBase` (el `desde` del registro) hasta `fechaObjetivo`.
     * Las fechas pueden ser Date o 'YYYY-MM'.
     */
    function calcularMontoIpc(monto, ipcPorcentaje, fechaBase, fechaObjetivo) {
        const ipc = parseFloat(ipcPorcentaje);
        if (!ipc || ipc <= 0) return monto;
        const years = contarAniosCompletos(parseIpcDate(fechaBase), parseIpcDate(fechaObjetivo));
        if (years <= 0) return monto;
        return monto * Math.pow(1 + (ipc / 100), years);
    }

    /**
     * ¿Toca pagar en `mes` un recurrente que empieza en `registroDesde` y se paga
     * cada `frecuenciaMeses` meses? Solo mira la frecuencia, no los límites.
     */
    function esMesDePago(registroDesde, mes, frecuenciaMeses = 1) {
        const fm = frecuenciaMeses > 1 ? frecuenciaMeses : 1;
        if (fm === 1) return true;
        const [dy, dm] = registroDesde.split('-').map(Number);
        const [ty, tm] = mes.split('-').map(Number);
        return ((ty - dy) * 12 + (tm - dm)) % fm === 0;
    }

    return { parseIpcDate, contarAniosCompletos, calcularMontoIpc, esMesDePago };
});
