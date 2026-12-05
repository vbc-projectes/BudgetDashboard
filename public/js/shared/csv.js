/**
 * Generación y descarga de CSV para Excel.
 *
 * SEG-12: las celdas que empiezan por = + - @ (o tab / retorno de carro) Excel
 * las ejecuta como fórmula, y parte de los textos vienen de fuera (descripciones
 * de extractos bancarios). Se prefijan con ' salvo que sean un número, para no
 * estropear importes negativos. El BOM hace que Excel lea el fichero en UTF-8
 * (sin él, los acentos y el € salen rotos).
 */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.Csv = api;
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const BOM = '\ufeff';
    const INICIO_FORMULA = /^[=+\-@\t\r]/;
    // Importes tal como se muestran o guardan: -1.234,56 €, +3,5 %, -12.5
    const NUMERO = /^[+-]?[\d.,\s\u00a0]+\s?[€%]?$/;

    /** Neutraliza un valor que Excel interpretaría como fórmula. */
    function neutralizar(texto) {
        if (!INICIO_FORMULA.test(texto) || NUMERO.test(texto)) return texto;
        return `'${texto}`;
    }

    /** Un valor → celda CSV (sin saltos de línea, neutralizada y entrecomillada si hace falta). */
    function celda(valor, sep = ';') {
        const texto = neutralizar(String(valor ?? '').replace(/\r?\n|\r/g, ' ').trim());
        if (texto.includes('"') || texto.includes(sep) || texto.includes(',') || texto.includes(';')) {
            return `"${texto.replace(/"/g, '""')}"`;
        }
        return texto;
    }

    /** Filas (arrays de valores) → texto CSV con BOM. */
    function generar(filas, sep = ';') {
        return BOM + filas.map(fila => fila.map(v => celda(v, sep)).join(sep)).join('\n');
    }

    /** Descarga las filas como fichero CSV (solo navegador). */
    function descargar(nombre, filas, sep = ';') {
        const blob = new Blob([generar(filas, sep)], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = nombre;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    return { BOM, celda, generar, descargar };
});
