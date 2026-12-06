/**
 * Lectura de importes escritos a mano o en un extracto: "1.234,56 €",
 * "-12.5", "(30,00)", "45,00 Debe".
 *
 * DUP-14: era parseImporte en importacionCoreUtils.js y, con otras reglas,
 * parseLocaleAmount en uiCommonUtils.js (para la hucha).
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.Importes = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    /**
     * Texto → número, o NaN si no hay un importe.
     * El separador decimal es el último de los dos (, o .) que aparezca; si solo
     * hay comas, la coma es decimal. Negativo con "-", con paréntesis o con
     * debe / cargo / débito / retirada / salida; haber / abono / crédito /
     * ingreso / entrada lo dejan positivo.
     * @param {string|number|null} valor
     * @returns {number}
     */
    function parsear(valor) {
        if (valor == null || valor === '') return NaN;
        if (typeof valor === 'number') return Number.isFinite(valor) ? valor : NaN;

        let texto = String(valor).trim();
        if (!texto) return NaN;

        const minusculas = texto.toLowerCase();
        let negativo = false;
        if (texto.includes('(') && texto.includes(')')) negativo = true;
        if (texto.includes('-')) negativo = true;
        if (/\b(debe|cargo|debito|debit|retirada|salida)\b/i.test(minusculas)) negativo = true;
        if (/\b(haber|abono|credito|credit|ingreso|entrada)\b/i.test(minusculas)) negativo = false;

        texto = texto.replace(/[^\d,.-]/g, '');
        if (!texto) return NaN;

        const ultimaComa = texto.lastIndexOf(',');
        const ultimoPunto = texto.lastIndexOf('.');
        if (ultimaComa > -1 && ultimoPunto > -1) {
            texto = ultimaComa > ultimoPunto
                ? texto.replace(/\./g, '').replace(',', '.')
                : texto.replace(/,/g, '');
        } else if (ultimaComa > -1) {
            texto = texto.replace(',', '.');
        }

        const numero = Number(texto);
        if (!Number.isFinite(numero)) return NaN;
        return negativo ? -Math.abs(numero) : numero;
    }

    return { parsear };
});
