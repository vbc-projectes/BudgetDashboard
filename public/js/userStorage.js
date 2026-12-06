/**
 * localStorage por usuario (CAL-11).
 *
 * Cada usuario tiene su propia BD: sus ajustes y los ids de sus registros (p. ej.
 * de sub-huchas) no valen para otro usuario del mismo navegador. Las claves se
 * guardan como `u:<usuario>:<clave>`. El usuario es la global `activeUser`
 * (users-window.js) en el momento de la llamada.
 */
const UserStorage = (() => {
    const usuario = () => (typeof activeUser === 'string' && activeUser.trim()) ? activeUser.trim() : 'global';
    const clave = k => `u:${usuario()}:${k}`;

    function get(k) {
        try { return localStorage.getItem(clave(k)); } catch (_) { return null; }
    }

    function set(k, valor) {
        try { localStorage.setItem(clave(k), String(valor)); } catch (_) { /* modo privado o cuota llena */ }
    }

    /** Un valor guardado sin usuario (versiones anteriores) pasa al usuario actual, una sola vez. */
    function adoptarLegado(k) {
        try {
            const viejo = localStorage.getItem(k);
            if (viejo === null) return;
            if (localStorage.getItem(clave(k)) === null) localStorage.setItem(clave(k), viejo);
            localStorage.removeItem(k);
        } catch (_) { /* modo privado */ }
    }

    return { clave, get, set, adoptarLegado };
})();

/** % de retención de dividendos del usuario (copia local del ajuste del servidor). */
function getRetencionDividendosPct() {
    return parseFloat(UserStorage.get('retencionDividendos')) || 0;
}
