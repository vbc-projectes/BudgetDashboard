/**
 * Formato de importes (ARQ-11, antes en finance-home.js).
 * Todos los importes se guardan en EUR.
 */
// Todos los importes se guardan en EUR. BUG-15: el selector EUR/USD ponía "$"
// sin convertir; se quita (y con él la petición de tipos de cambio a un tercero,
// SEG-14). `options` se ignora: se mantiene por compatibilidad con las llamadas.
const formatoEur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

function formatCurrency(amount, _options) {
    const value = parseFloat(amount || 0);
    return formatoEur.format(Number.isFinite(value) ? value : 0);
}

window.formatCurrency = formatCurrency;
