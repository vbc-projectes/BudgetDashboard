/**
 * CSV: lectura (parsear) y generación y descarga para Excel.
 *
 * DUP-14: Importación e Inversiones leían CSV cada una con su parser, y
 * ninguno admitía saltos de línea dentro de un campo entre comillas (una
 * descripción de varias líneas partía la fila en dos).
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

    const SEPARADORES = [';', '\t', ','];

    /** Separador más frecuente fuera de comillas en la primera fila (empate: ; > tab > ,). */
    function detectarSeparador(texto) {
        const cuenta = { ';': 0, '\t': 0, ',': 0 };
        let comillas = false;
        for (const c of texto) {
            if (c === '"') comillas = !comillas;
            else if (!comillas && (c === '\n' || c === '\r')) break;
            else if (!comillas && c in cuenta) cuenta[c]++;
        }
        return SEPARADORES.reduce((mejor, s) => (cuenta[s] > cuenta[mejor] ? s : mejor));
    }

    /**
     * Texto CSV → { columnas, filas }, con cada fila como objeto columna → valor.
     * Admite separadores y saltos de línea dentro de un campo entre comillas,
     * comillas dobladas (""), finales de línea CRLF, LF o CR y BOM inicial.
     * Cabeceras y valores se recortan; las filas vacías se descartan y a una
     * fila corta le faltan valores como ''.
     * @param {string} texto
     * @param {{separador?: string}} [opciones] sin separador, se detecta (; tab ,)
     */
    function parsear(texto, { separador } = {}) {
        const crudo = String(texto ?? '');
        const t = crudo.startsWith(BOM) ? crudo.slice(BOM.length) : crudo;
        const sep = separador || detectarSeparador(t);
        const registros = [];
        let fila = [];
        let campo = '';
        let comillas = false;
        for (let i = 0; i < t.length; i++) {
            const c = t[i];
            if (comillas) {
                if (c !== '"') campo += c;
                else if (t[i + 1] === '"') { campo += '"'; i++; }
                else comillas = false;
            } else if (c === '"') {
                comillas = true;
            } else if (c === sep) {
                fila.push(campo);
                campo = '';
            } else if (c === '\n' || c === '\r') {
                if (c === '\r' && t[i + 1] === '\n') i++;
                fila.push(campo);
                registros.push(fila);
                fila = [];
                campo = '';
            } else {
                campo += c;
            }
        }
        if (campo !== '' || fila.length) { fila.push(campo); registros.push(fila); }

        const limpios = registros.map(r => r.map(v => v.trim())).filter(r => r.some(v => v !== ''));
        if (!limpios.length) return { columnas: [], filas: [] };
        const [columnas, ...resto] = limpios;
        return { columnas, filas: resto.map(r => Object.fromEntries(columnas.map((col, i) => [col, r[i] ?? '']))) };
    }

    return { BOM, celda, generar, descargar, parsear };
});
