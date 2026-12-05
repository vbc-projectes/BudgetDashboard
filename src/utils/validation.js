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

module.exports = { validateImportItem };
