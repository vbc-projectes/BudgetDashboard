'use strict';
/**
 * Altas, cambios y bajas de la cuenta remunerada y de sus tablas hijas
 * (aportaciones variables, ajustes manuales de saldo e historial de tipos).
 *
 * ARQ-01: el SQL estaba copiado en routes/cuentaRemunerada.js e ipcHandlers.js,
 * y el canal IPC no validaba las tablas hijas. La simulación del saldo sigue en
 * CuentaRemuneradaService; aquí solo se invalida su caché tras cada escritura.
 */
const db = require('../config/database');
const { dbRun, dbGet, dbAll } = require('../utils/dbHelpers');
const { badRequest } = require('../utils/validation');
const { calcularInteresGenerado, generarDescripcionRandom } = require('../utils/calculations');
const CuentaRemuneradaService = require('./CuentaRemuneradaService');

const OK = Object.freeze({ success: true });

/** Tablas hijas: misma forma (listar por cuenta, añadir, borrar por id). */
const SUBRECURSOS = {
    aportaciones: {
        tabla: 'cuenta_remunerada_aportaciones', fk: 'cuenta_id', orden: 'desde',
        campos: ['desde', 'cantidad'], requeridos: ['desde', 'cantidad'],
        mensaje: 'desde y cantidad son requeridos'
    },
    ajustes: {
        tabla: 'cuenta_remunerada_ajustes', fk: 'cuenta_id', orden: 'fecha',
        campos: ['fecha', 'saldo', 'descripcion'], requeridos: ['fecha', 'saldo'],
        mensaje: 'fecha y saldo son requeridos'
    },
    tiposInteres: {
        tabla: 'historial_tipos_interes', fk: 'cuenta_remunerada_id', orden: 'desde',
        campos: ['desde', 'interes'], requeridos: ['desde', 'interes'],
        mensaje: 'desde e interes son requeridos'
    }
};

const falta = v => v === undefined || v === null || v === '';
// La columna hasta es NOT NULL: una cuenta sin fin se guarda como '9999-12' (BUG-43).
const SIN_FIN = '9999-12';

function subrecurso(nombre) {
    const def = SUBRECURSOS[nombre];
    if (!def) throw new Error(`Subrecurso desconocido: ${nombre}`);
    return def;
}

class CuentaRemuneradaCrudService {
    getAll() {
        return dbAll(db, 'SELECT * FROM cuenta_remunerada ORDER BY created_at DESC');
    }

    async add(data = {}) {
        const { descripcion, monto, aportacion_mensual, interes, retencion, categoria_id, desde, hasta, linked_to_bolsa } = data;
        if (monto === undefined || categoria_id === undefined || !desde) {
            throw badRequest('Monto, categoría y desde son requeridos');
        }
        const descripcionFinal = (descripcion || '').trim() || generarDescripcionRandom();
        const interesGenerado = calcularInteresGenerado(monto, aportacion_mensual || 0, interes || 0, desde, hasta);
        const linkedVal = linked_to_bolsa ? 1 : 0;
        // Solo una cuenta puede estar vinculada a la cartera de bolsa.
        if (linkedVal === 1) await dbRun(db, 'UPDATE cuenta_remunerada SET linked_to_bolsa = 0');
        await dbRun(db,
            `INSERT INTO cuenta_remunerada (descripcion, monto, aportacion_mensual, interes, retencion, interes_generado, categoria_id, desde, hasta, linked_to_bolsa)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [descripcionFinal, monto, aportacion_mensual || null, interes || null, retencion || 0, interesGenerado, categoria_id, desde, hasta || SIN_FIN, linkedVal]
        );
        CuentaRemuneradaService.invalidateCache();
        return { ...OK };
    }

    async update(data = {}) {
        const { id, desde, hasta, monto, aportacion_mensual, interes, retencion, categoria_id, categoria, descripcion, linked_to_bolsa } = data;
        if (!id) throw badRequest('ID es requerido');

        let catId = categoria_id;
        if (!catId && categoria) {
            const cat = await dbGet(db, "SELECT id FROM categorias WHERE nombre = ? AND tipo = 'ingreso'", [categoria]);
            if (!cat) throw badRequest('Categoría no encontrada');
            catId = cat.id;
        }
        if (!catId) throw badRequest('Categoría es requerida');

        let descripcionFinal = (descripcion || '').trim();
        if (!descripcionFinal) {
            const existing = await dbGet(db, 'SELECT descripcion FROM cuenta_remunerada WHERE id = ?', [id]);
            descripcionFinal = existing?.descripcion || generarDescripcionRandom();
        }
        const interesGenerado = calcularInteresGenerado(monto, aportacion_mensual, interes, desde, hasta);

        // linked_to_bolsa solo se toca si viene en los datos.
        const linkedVal = linked_to_bolsa !== undefined ? (linked_to_bolsa ? 1 : 0) : undefined;
        if (linkedVal === 1) await dbRun(db, 'UPDATE cuenta_remunerada SET linked_to_bolsa = 0 WHERE id != ?', [id]);
        const linkedSet = linkedVal !== undefined ? ', linked_to_bolsa=?' : '';
        const linkedParam = linkedVal !== undefined ? [linkedVal] : [];

        await dbRun(db,
            `UPDATE cuenta_remunerada SET descripcion=?, desde=?, hasta=?, monto=?, aportacion_mensual=?, interes=?, retencion=?, interes_generado=?, categoria_id=?${linkedSet} WHERE id=?`,
            [descripcionFinal, desde, hasta || SIN_FIN, monto, aportacion_mensual || null, interes || null, parseFloat(retencion) || 0, interesGenerado, catId, ...linkedParam, id]
        );
        CuentaRemuneradaService.invalidateCache();
        return { ...OK };
    }

    async delete({ id } = {}) {
        if (!id) throw badRequest('ID es requerido');
        await dbRun(db, 'DELETE FROM cuenta_remunerada WHERE id = ?', [id]);
        CuentaRemuneradaService.invalidateCache();
        return { ...OK };
    }

    async setLink({ id, linked } = {}) {
        if (!id) throw badRequest('ID requerido');
        await CuentaRemuneradaService.setLinkedToBolsa(id, linked);
        return { ...OK };
    }

    /** Saldo a una fecha (por defecto hoy) con los parámetros tal como llegan del cliente. */
    getSaldoHoy({ retencionDivPct, fecha } = {}) {
        const ret = Math.max(0, Math.min(100, parseFloat(retencionDivPct) || 0));
        const hasta = /^\d{4}-\d{2}-\d{2}$/.test(fecha || '') ? fecha : null;
        return new CuentaRemuneradaService().getSaldoHoy(ret, hasta);
    }

    getInformeFiscal() {
        return new CuentaRemuneradaService().getInformeFiscal();
    }

    // ── Tablas hijas: 'aportaciones' | 'ajustes' | 'tiposInteres' ────────────

    listar(nombre, cuentaId) {
        const { tabla, fk, orden } = subrecurso(nombre);
        return dbAll(db, `SELECT * FROM ${tabla} WHERE ${fk} = ? ORDER BY ${orden} ASC`, [cuentaId]);
    }

    async anadir(nombre, cuentaId, datos = {}) {
        const { tabla, fk, campos, requeridos, mensaje } = subrecurso(nombre);
        if (!cuentaId) throw badRequest('ID es requerido');
        if (requeridos.some(c => falta(datos[c]))) throw badRequest(mensaje);
        const valores = campos.map(c => (falta(datos[c]) ? null : datos[c]));
        await dbRun(db,
            `INSERT INTO ${tabla} (${fk}, ${campos.join(', ')}) VALUES (?, ${campos.map(() => '?').join(', ')})`,
            [cuentaId, ...valores]
        );
        CuentaRemuneradaService.invalidateCache();
        return { ...OK };
    }

    async borrar(nombre, id) {
        const { tabla } = subrecurso(nombre);
        if (!id) throw badRequest('ID es requerido');
        await dbRun(db, `DELETE FROM ${tabla} WHERE id = ?`, [id]);
        CuentaRemuneradaService.invalidateCache();
        return { ...OK };
    }
}

CuentaRemuneradaCrudService.SUBRECURSOS = Object.keys(SUBRECURSOS);

module.exports = CuentaRemuneradaCrudService;
