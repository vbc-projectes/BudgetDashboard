'use strict';
/**
 * Caché en memoria con caducidad, común a todos los servicios (ARQ-14).
 *
 * Sustituye a cuatro mecanismos hechos a mano (resumen de periodos, agregados
 * del panel, simulación de la cuenta remunerada y precios de mercado).
 *
 * - `ttlMs`: vida de cada entrada.
 * - `max`: entradas como máximo; al llenarse sale la más antigua.
 * - `sigueDatos`: la entrada deja de valer en cuanto se escribe en cualquier
 *   BD (`datosCambiados()`, que llama dbHelpers.dbRun). Para cálculos sobre los
 *   datos del usuario; los precios de mercado no lo usan.
 *
 * Las entradas tienen la forma { value, savedAt } para que quien la lee pueda
 * decir de cuándo es el dato.
 */

let generacion = 0;

/** Marca que los datos han cambiado: invalida las cachés con `sigueDatos`. */
function datosCambiados() {
    generacion++;
}

function crearCache({ ttlMs, max = 200, sigueDatos = false } = {}) {
    if (!(ttlMs > 0)) throw new Error('ttlMs es obligatorio');
    const entradas = new Map();

    const valida = e => !sigueDatos || e.gen === generacion;
    const fresca = e => valida(e) && Date.now() - e.savedAt <= ttlMs;

    function entrada(key, { aunCaducada = false } = {}) {
        const e = entradas.get(key);
        if (!e) return null;
        if (fresca(e) || (aunCaducada && valida(e))) return e;
        return null;
    }

    /**
     * @param gen generación de los datos con los que se calculó el valor; por
     *        defecto la actual. `memo` pasa la del inicio del cálculo para no
     *        guardar como vigente algo calculado antes de una escritura.
     */
    function guardar(key, value, gen = generacion) {
        const previa = entradas.get(key);
        // Un cálculo lento no pisa otro posterior a una escritura.
        if (previa && previa.gen > gen) return previa;
        entradas.delete(key);
        if (entradas.size >= max) entradas.delete(entradas.keys().next().value);
        const e = { value, savedAt: Date.now(), gen };
        entradas.set(key, e);
        return e;
    }

    const enVuelo = new Map();

    return {
        /** Valor vigente o undefined. */
        obtener(key) {
            const e = entrada(key);
            return e ? e.value : undefined;
        },
        /** Entrada { value, savedAt } vigente; con aunCaducada, también la caducada (respaldo). */
        entrada,
        guardar,
        /**
         * Valor vigente o el resultado de `calcular()`, que se guarda.
         * Peticiones simultáneas de la misma clave comparten el cálculo.
         */
        async memo(key, calcular) {
            const e = entrada(key);
            if (e) return e.value;
            const gen = generacion;
            // Quien llega después de una escritura no se suma a un cálculo anterior.
            const clave = sigueDatos ? `${gen}|${key}` : key;
            if (enVuelo.has(clave)) return enVuelo.get(clave);
            const promesa = (async () => {
                try {
                    const value = await calcular();
                    guardar(key, value, gen);
                    return value;
                } finally {
                    enVuelo.delete(clave);
                }
            })();
            enVuelo.set(clave, promesa);
            return promesa;
        },
        borrar(key) { entradas.delete(key); },
        vaciar() { entradas.clear(); },
        get size() { return entradas.size; }
    };
}

/**
 * Prefijo de clave con la BD activa: con sesiones web cada navegador puede
 * tener un usuario distinto y sus datos no deben cruzarse.
 */
function claveBd(...partes) {
    const db = require('../config/database'); // perezoso: database → logger → config
    const ruta = typeof db.__getDbPath === 'function' ? db.__getDbPath() : 'default';
    return [ruta, ...partes].join('|');
}

module.exports = { crearCache, datosCambiados, claveBd };
