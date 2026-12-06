/**
 * Validaciones compartidas por las rutas Express y los handlers IPC.
 */
'use strict';

/**
 * Valida un movimiento de un lote de importación. Lanza un Error con el motivo.
 * Solo comprueba los campos presentes.
 */
function validateImportItem(item) {
    if (item.monto !== undefined && item.monto !== null) {
        const monto = parseFloat(item.monto);
        if (isNaN(monto) || monto <= 0) throw new Error(`monto inválido: ${item.monto}`);
    }
    if (item.fecha !== undefined && item.fecha !== null) {
        const s = String(item.fecha);
        if (!/^\d{4}-\d{2}(-\d{2})?$/.test(s)) throw new Error(`fecha inválida: ${item.fecha}`);
        const parts = s.split('-');
        const month = Number(parts[1]);
        if (month < 1 || month > 12) throw new Error(`mes fuera de rango: ${item.fecha}`);
        if (parts[2]) {
            const day = Number(parts[2]);
            if (day < 1 || day > 31) throw new Error(`día fuera de rango: ${item.fecha}`);
        }
    }
    if (item.descripcion !== undefined && item.descripcion !== null) {
        if (String(item.descripcion).length > 500) throw new Error('descripcion excede 500 caracteres');
    }
}

/** Error con estado HTTP; `code` (MAYÚSCULAS) lo devuelve el errorHandler al cliente. */
function httpError(status, message, code) {
    const err = new Error(message);
    err.status = status;
    if (code) err.code = code;
    return err;
}

function badRequest(message) {
    return httpError(400, message);
}

// SEG-03: el icono se pinta en el selector de perfil, así que solo se admite un
// emoji (secuencias ZWJ y variantes incluidas) o una clase "fa-*" heredada.
const USER_ICON_RE = /^(?:fa-[a-z0-9-]{1,40}|(?=.*(?:\p{Extended_Pictographic}|\p{Regional_Indicator}))(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f){1,16})$/u;

function normalizeUserIcon(icon) {
    const value = typeof icon === 'string' ? icon.trim() : '';
    if (!value) throw badRequest('Icono de usuario requerido');
    if (!USER_ICON_RE.test(value)) throw badRequest('Icono de usuario inválido');
    return value;
}

module.exports = { validateImportItem, normalizeUserIcon, badRequest, httpError };
