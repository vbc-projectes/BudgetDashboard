'use strict';
/**
 * Categorías de gastos, ingresos e impuestos.
 *
 * ARQ-01: el SQL y la validación estaban copiados en routes/categorias.js y en
 * ipcHandlers.js (con mensajes distintos). Las dos capas son ahora adaptadores.
 * Los métodos devuelven el objeto que se envía tal cual al cliente.
 */
const db = require('../config/database');
const { dbRun, dbAll } = require('../utils/dbHelpers');
const { badRequest } = require('../utils/validation');

const TIPOS = ['gasto', 'ingreso', 'impuestos'];
// tipo en la BD → clave de la respuesta
const CLAVES = { gasto: 'gastos', ingreso: 'ingresos', impuestos: 'impuestos' };

class CategoriaService {
    /** { gastos, ingresos, impuestos }, cada lista ordenada por nombre. */
    async getAgrupadas() {
        const filas = await dbAll(db, 'SELECT * FROM categorias ORDER BY nombre');
        const resultado = { gastos: [], ingresos: [], impuestos: [] };
        for (const fila of filas) {
            const clave = CLAVES[fila.tipo];
            if (clave) resultado[clave].push(fila);
        }
        return resultado;
    }

    async add({ nombre, tipo } = {}) {
        if (!nombre || !tipo) throw badRequest('Nombre y tipo son requeridos');
        if (!TIPOS.includes(tipo)) throw badRequest('Tipo de categoría inválido');
        try {
            await dbRun(db, 'INSERT INTO categorias (nombre, tipo) VALUES (?, ?)', [String(nombre).trim(), tipo]);
        } catch (err) {
            if (String(err.message).includes('UNIQUE')) throw badRequest('La categoría ya existe para este tipo');
            throw err;
        }
        return { success: true, message: 'Categoría agregada' };
    }

    async update({ id, nombre } = {}) {
        if (!id || !nombre) throw badRequest('ID y nombre son requeridos');
        await dbRun(db, 'UPDATE categorias SET nombre = ? WHERE id = ?', [String(nombre).trim(), id]);
        return { success: true, message: 'Categoría actualizada' };
    }

    async delete({ id } = {}) {
        if (!id) throw badRequest('ID es requerido');
        await dbRun(db, 'DELETE FROM categorias WHERE id = ?', [id]);
        return { success: true, message: 'Categoría eliminada' };
    }
}

module.exports = CategoriaService;
