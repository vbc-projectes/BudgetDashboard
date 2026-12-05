/**
 * Utilidades para cálculos financieros y manejo de fechas
 */

/**
 * Calcula el interés generado en un rango de fechas
 */
function calcularInteresGenerado(monto, aportacionMensual, interes, desde, hasta) {
    const [desdeY, desdeM] = desde.split('-').map(Number);
    const [hastaY, hastaM] = hasta.split('-').map(Number);
    
    // Si es un solo mes, solo calcula interés con la base, sin aportaciones
    if (desde === hasta) {
        return monto * (interes / 100) / 12;
    }
    
    const desdeDate = new Date(desdeY, desdeM - 1, 1);
    const hastaDate = new Date(hastaY, hastaM, 0);
    
    let saldo = monto;
    let totalInteres = 0;
    let current = new Date(desdeDate);
    
    // Primer mes: monto inicial genera interés
    totalInteres += saldo * (interes / 100) / 12;
    current.setMonth(current.getMonth() + 1);
    
    // Meses siguientes: aportación el día 1, luego genera interés
    while (current <= hastaDate) {
        saldo += aportacionMensual || 0;
        totalInteres += saldo * (interes / 100) / 12;
        current.setMonth(current.getMonth() + 1);
    }
    
    return totalInteres;
}

/**
 * Calcula intereses mensuales (mes a mes)
 */
function calcularInteresesMensuales(monto, aportacionMensual, interes, desde, hasta) {
    // Si hasta es null/undefined (cuenta aún activa), usar el mes actual como límite
    const hastaEfectivo = hasta || (() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    })();
    const [desdeY, desdeM] = desde.split('-').map(Number);
    const [hastaY, hastaM] = hastaEfectivo.split('-').map(Number);
    
    const mesesInteres = {};
    
    // Si es un solo mes, solo calcula interés con la base y días reales del mes
    if (desde === hastaEfectivo) {
        const [y, m] = desde.split('-').map(Number);
        const diasMes = new Date(y, m, 0).getDate();
        mesesInteres[desde] = monto * (interes / 100) * (diasMes / 365);
        return mesesInteres;
    }

    const desdeDate = new Date(desdeY, desdeM - 1, 1);
    const hastaDate = new Date(hastaY, hastaM, 0);

    let saldo = monto;
    let current = new Date(desdeDate);

    // Primer mes: monto inicial genera interés (días reales)
    const primerMes = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}`;
    let diasPrimerMes = new Date(current.getFullYear(), current.getMonth() + 1, 0).getDate();
    mesesInteres[primerMes] = saldo * (interes / 100) * (diasPrimerMes / 365);
    current.setMonth(current.getMonth() + 1);

    // Meses siguientes: aportación el día 1, luego genera interés (días reales)
    while (current <= hastaDate) {
        saldo += aportacionMensual || 0;
        const mesKey = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}`;
        let diasMes = new Date(current.getFullYear(), current.getMonth() + 1, 0).getDate();
        mesesInteres[mesKey] = saldo * (interes / 100) * (diasMes / 365);
        current.setMonth(current.getMonth() + 1);
    }

    return mesesInteres;
}

/**
 * Resta una cantidad de tiempo a una fecha
 */
function restarFecha(fecha, cantidad, unidad) {
    const nuevaFecha = new Date(fecha);
    if (unidad === 'years') nuevaFecha.setFullYear(nuevaFecha.getFullYear() - cantidad);
    else if (unidad === 'months') nuevaFecha.setMonth(nuevaFecha.getMonth() - cantidad);
    return nuevaFecha;
}

/**
 * Cuenta los meses desde el día 28 entre dos fechas
 */
function contarMesesDesde28(desdeStr, hastaStr, inicioRepeticion, finRepeticion) {
    const desde = new Date(desdeStr);
    const hasta = new Date(hastaStr);
    const inicio28 = new Date(inicioRepeticion + "-28");
    const fin28 = finRepeticion ? new Date(finRepeticion + "-28") : new Date(9999, 11, 31);

    let contador = 0;
    let current = new Date(inicio28.getFullYear(), inicio28.getMonth(), 28);

    while (current <= hasta && current <= fin28) {
        if (current >= desde) contador++;
        current.setMonth(current.getMonth() + 1);
    }
    return contador;
}

/**
 * Genera una descripción aleatoria
 */
function generarDescripcionRandom() {
    const ids = Math.random().toString(36).substring(2, 8).toUpperCase();
    const timestamp = Date.now().toString(36).toUpperCase();
    return `Cuenta-${ids}-${timestamp}`;
}

/**
 * Genera un array de meses entre dos fechas
 * @param {Date|string} desde - Fecha inicial
 * @param {Date|string} hasta - Fecha final
 * @param {Object} initialValue - Valor inicial para cada mes (default: { total: 0 })
 * @returns {Array} Array de objetos con { mes: 'YYYY-MM', ...initialValue }
 */
function generarArrayMeses(desde, hasta, initialValue = { total: 0 }) {
    const desdeDate = typeof desde === 'string' ? new Date(desde) : desde;
    const hastaDate = typeof hasta === 'string' ? new Date(hasta) : hasta;
    
    const meses = [];
    let current = new Date(desdeDate.getFullYear(), desdeDate.getMonth(), 1);
    const end = new Date(hastaDate.getFullYear(), hastaDate.getMonth(), 1);
    
    while (current <= end) {
        const mesStr = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}`;
        meses.push({ mes: mesStr, ...initialValue });
        current.setMonth(current.getMonth() + 1);
    }
    
    return meses;
}

// Memoiza el parseo de fechas: fechaBase/fechaObjetivo se repiten muchas veces
// (una vez por cada combinación fila×mes en los bucles de agregación del dashboard),
// así que cachear evita re-parsear y re-asignar Date para el mismo string una y otra vez.
const _ipcDateCache = new Map();
function parseIpcDate(value) {
    if (!value) return null;
    if (value instanceof Date) return value;
    let d = _ipcDateCache.get(value);
    if (d === undefined) {
        if (/^\d{4}-\d{2}$/.test(value)) {
            const [y, m] = value.split('-').map(Number);
            d = new Date(y, m - 1, 1);
        } else {
            d = new Date(value);
        }
        _ipcDateCache.set(value, d);
    }
    return d;
}

function contarAniosCompletos(desdeDate, hastaDate) {
    if (!desdeDate || !hastaDate || Number.isNaN(desdeDate.getTime()) || Number.isNaN(hastaDate.getTime())) {
        return 0;
    }
    if (hastaDate < desdeDate) return 0;
    let years = hastaDate.getFullYear() - desdeDate.getFullYear();
    // Equivalente a construir el aniversario (desdeDate + years) y compararlo con
    // hastaDate, pero sin asignar un Date nuevo en cada llamada.
    const desdeMonth = desdeDate.getMonth(), desdeDay = desdeDate.getDate();
    const hastaMonth = hastaDate.getMonth(), hastaDay = hastaDate.getDate();
    if (hastaMonth < desdeMonth || (hastaMonth === desdeMonth && hastaDay < desdeDay)) {
        years -= 1;
    }
    return Math.max(0, years);
}

function calcularMontoIpc(monto, ipcPorcentaje, fechaBase, fechaObjetivo) {
    const ipc = parseFloat(ipcPorcentaje);
    if (!ipc || ipc <= 0) return monto;
    const baseDate = parseIpcDate(fechaBase);
    const targetDate = parseIpcDate(fechaObjetivo);
    const years = contarAniosCompletos(baseDate, targetDate);
    if (years <= 0) return monto;
    return monto * Math.pow(1 + (ipc / 100), years);
}

/**
 * Calcula si un registro mensual está activo en un mes específico
 * @param {string} mes - Mes en formato YYYY-MM
 * @param {Date} hastaDate - Fecha límite del período
 * @param {string} registroDesde - Inicio del registro mensual (YYYY-MM)
 * @param {string} registroHasta - Fin del registro mensual (YYYY-MM) o null
 * @param {number} frecuenciaMeses - Frecuencia de pago en meses (1=mensual, 3=trimestral, 6=semestral, 12=anual)
 * @returns {boolean}
 */
// mes/registroDesde/registroHasta se repiten muchísimas veces en los bucles
// fila×mes de agregarMensualesPorMes — cachear el parseo de "YYYY-MM-28" evita
// reasignar los mismos Date una y otra vez.
const _dia28Cache = new Map();
function _parseDia28(yyyyMm) {
    let d = _dia28Cache.get(yyyyMm);
    if (d === undefined) {
        d = new Date(yyyyMm + "-28");
        _dia28Cache.set(yyyyMm, d);
    }
    return d;
}
const _SIN_FECHA_FIN = new Date(9999, 11, 31);

/**
 * ¿Toca pagar en `mes` un recurrente que empieza en `registroDesde` y se paga cada
 * `frecuenciaMeses` meses? Solo mira la frecuencia, no los límites desde/hasta.
 * @param {string} registroDesde YYYY-MM
 * @param {string} mes YYYY-MM
 * @param {number} [frecuenciaMeses=1]
 */
function esMesDePago(registroDesde, mes, frecuenciaMeses = 1) {
    const fm = frecuenciaMeses > 1 ? frecuenciaMeses : 1;
    if (fm === 1) return true;
    const [dy, dm] = registroDesde.split('-').map(Number);
    const [ty, tm] = mes.split('-').map(Number);
    return ((ty - dy) * 12 + (tm - dm)) % fm === 0;
}

/** YYYY-MM a partir de año y mes (1-12). */
function ym(anio, mes) {
    return `${anio}-${String(mes).padStart(2, '0')}`;
}

function esMensualActivo(mes, hastaDate, registroDesde, registroHasta, frecuenciaMeses = 1) {
    const mes28 = _parseDia28(mes);
    const inicio28 = _parseDia28(registroDesde);
    const fin28 = registroHasta ? _parseDia28(registroHasta) : _SIN_FECHA_FIN;

    if (mes28 < inicio28 || mes28 > fin28 || mes28 > hastaDate) return false;
    return esMesDePago(registroDesde, mes, frecuenciaMeses);
}

/**
 * Calcula impuestos desde el campo bruto (bruto - monto)
 * @param {Array} registros - Array de registros con campos bruto y monto
 * @returns {number} Total de impuestos
 */
function calcularImpuestosDesdeRruto(registros) {
    return registros.reduce((total, r) => {
        if (r.bruto && r.bruto !== r.monto) {
            return total + (r.bruto - r.monto);
        }
        return total;
    }, 0);
}

/**
 * Calcula impuestos de ingresos puntuales por mes
 * @param {Array} ingresos - Ingresos puntuales con bruto
 * @param {Object} mesesObj - Objeto donde agregar los impuestos por mes
 * @param {string} campo - Campo donde guardar el resultado (default: 'impuestos')
 */
function agregarImpuestosPuntualesPorMes(ingresos, mesesObj, campo = 'impuestos') {
    const porMes = new Map(mesesObj.map(m => [m.mes, m]));
    ingresos.forEach(i => {
        if (i.bruto && i.bruto !== i.monto) {
            const mes = i.fecha.slice(0, 7);
            const mesData = porMes.get(mes);
            if (mesData) {
                mesData[campo] = (mesData[campo] || 0) + (i.bruto - i.monto);
            }
        }
    });
}

/**
 * Calcula impuestos de ingresos mensuales por mes
 * @param {Array} ingresos - Ingresos mensuales con bruto
 * @param {Array} meses - Array de meses
 * @param {Date} hastaDate - Fecha límite
 * @param {string} campo - Campo donde guardar el resultado (default: 'impuestos')
 */
function agregarImpuestosMensualesPorMes(ingresos, meses, hastaDate, campo = 'impuestos') {
    ingresos.forEach(i => {
        if (i.bruto && i.bruto !== i.monto) {
            meses.forEach(m => {
                if (esMensualActivo(m.mes, hastaDate, i.desde, i.hasta)) {
                    m[campo] = (m[campo] || 0) + (i.bruto - i.monto);
                }
            });
        }
    });
}

/**
 * Agrega transacciones puntuales a un array de meses
 * @param {Array} transacciones - Array de transacciones con fecha y monto
 * @param {Array} meses - Array de meses donde agregar
 * @param {string} campo - Campo donde sumar (default: 'total')
 */
function agregarPuntualesPorMes(transacciones, meses, campo = 'total') {
    const porMes = new Map(meses.map(m => [m.mes, m]));
    transacciones.forEach(t => {
        const mes = t.fecha.slice(0, 7);
        const mesData = porMes.get(mes);
        if (mesData) {
            mesData[campo] = (mesData[campo] || 0) + t.monto;
        }
    });
}

/**
 * Agrega transacciones mensuales a un array de meses
 * @param {Array} transacciones - Array de transacciones con desde, hasta y monto
 * @param {Array} meses - Array de meses donde agregar
 * @param {Date} hastaDate - Fecha límite del período
 * @param {string} campo - Campo donde sumar (default: 'total')
 */
function agregarMensualesPorMes(transacciones, meses, hastaDate, campo = 'total') {
    transacciones.forEach(t => {
        meses.forEach(m => {
            if (esMensualActivo(m.mes, hastaDate, t.desde, t.hasta, t.frecuencia_meses || 1)) {
                m[campo] = (m[campo] || 0) + t.monto;
            }
        });
    });
}

module.exports = {
    calcularInteresGenerado,
    calcularInteresesMensuales,
    restarFecha,
    contarMesesDesde28,
    generarDescripcionRandom,
    generarArrayMeses,
    calcularMontoIpc,
    contarAniosCompletos,
    parseIpcDate,
    esMensualActivo,
    esMesDePago,
    ym,
    calcularImpuestosDesdeRruto,
    agregarImpuestosPuntualesPorMes,
    agregarImpuestosMensualesPorMes,
    agregarPuntualesPorMes,
    agregarMensualesPorMes
};
