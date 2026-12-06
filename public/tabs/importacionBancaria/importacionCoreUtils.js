(function initImportacionCoreUtils(global) {
    if (global.ImportacionCoreUtils) return;

    // DUP-14: el lector de importes es uno solo (js/shared/importes.js)
    const parseImporte = (valor) => global.Importes.parsear(valor);

    function inferirTipo(normalizarTextoFn, valorTipo, importe) {
        const normalizarTexto = typeof normalizarTextoFn === 'function'
            ? normalizarTextoFn
            : (v) => (v || '').toString().toLowerCase().trim();
        const texto = normalizarTexto(valorTipo);
        if (texto) {
            if (/\b(ingreso|abono|haber|credito|credit|deposito|entrada|in)\b/.test(texto)) {
                return 'ingreso';
            }
            if (/\b(gasto|cargo|debe|debito|debit|retirada|salida|out)\b/.test(texto)) {
                return 'gasto';
            }
        }
        return Number(importe) >= 0 ? 'ingreso' : 'gasto';
    }

    function obtenerFingerprintColumnas(normalizarTextoFn, columnas) {
        const normalizarTexto = typeof normalizarTextoFn === 'function'
            ? normalizarTextoFn
            : (v) => (v || '').toString().toLowerCase().trim();
        return (Array.isArray(columnas) ? columnas : []).map((c) => normalizarTexto(c)).sort().join('|');
    }

    global.ImportacionCoreUtils = {
        parseImporte,
        inferirTipo,
        obtenerFingerprintColumnas
    };
}(window));
