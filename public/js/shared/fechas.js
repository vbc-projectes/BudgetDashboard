/**
 * Fechas de calendario en hora LOCAL ('YYYY-MM-DD' / 'YYYY-MM').
 *
 * Las fechas de la app (fecha, desde, hasta) son días de calendario sin zona.
 * toISOString() pasa a UTC: en España, entre las 00:00 y las 02:00, "hoy" salía
 * como el día anterior (BUG-23). Fuente única para el backend (require) y el
 * navegador (window.Fechas).
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.Fechas = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const dos = n => String(n).padStart(2, '0');

    /** Date → 'YYYY-MM-DD' en hora local (por defecto, hoy). */
    function fechaLocal(date = new Date()) {
        return `${date.getFullYear()}-${dos(date.getMonth() + 1)}-${dos(date.getDate())}`;
    }

    /** Date → 'YYYY-MM' en hora local (por defecto, el mes actual). */
    function mesLocal(date = new Date()) {
        return `${date.getFullYear()}-${dos(date.getMonth() + 1)}`;
    }

    return { fechaLocal, mesLocal };
});
