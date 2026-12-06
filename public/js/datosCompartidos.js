/**
 * Datos de solo lectura compartidos entre pestañas (REN-01/02/08).
 *
 * CacheJson.crear(url) → { obtener(), invalidar() }
 * - Las peticiones simultáneas comparten una sola respuesta (antes, al abrir
 *   Gastos se pedía /dashboard —todas las tablas— tres veces).
 * - Se invalida con cualquier escritura (evento dbe:data-changed, que emite
 *   apiConfig.js), al cambiar de usuario (dbe:user-changed) y al caducar.
 * - Un fallo no se queda en la caché.
 * - Cada llamada recibe su propia copia: puede modificarla sin tocar la caché.
 */
(function (global) {
    const registradas = [];

    function crear(url, { vigenciaMs = 30000 } = {}) {
        let entrada = null; // { promesa, ts }

        function invalidar() {
            entrada = null;
        }

        async function obtener() {
            if (!entrada || Date.now() - entrada.ts > vigenciaMs) {
                const promesa = fetch(url).then((res) => {
                    if (!res.ok) throw new Error(`${url}: ${res.status}`);
                    return res.json();
                });
                entrada = { promesa, ts: Date.now() };
                promesa.catch(() => { if (entrada?.promesa === promesa) entrada = null; });
            }
            return JSON.parse(JSON.stringify(await entrada.promesa));
        }

        const cache = { obtener, invalidar };
        registradas.push(cache);
        return cache;
    }

    function invalidarTodo() {
        registradas.forEach(c => c.invalidar());
    }

    global.addEventListener('dbe:data-changed', invalidarTodo);
    global.addEventListener('dbe:user-changed', invalidarTodo);

    global.CacheJson = { crear, invalidarTodo };

    /** /dashboard: todas las tablas del usuario activo. */
    global.DashboardStore = crear('/dashboard');

    /** Posiciones abiertas de bolsa (Inicio las pedía dos veces). */
    global.PosicionesStore = crear('/bolsa/posiciones');

    /**
     * Precio actual en EUR de un ticker (/asset-price), uno para Inicio, Hucha e
     * Inversiones (DUP-15: cada uno tenía su caché). Vale 5 minutos y no caduca
     * al escribir: no es un dato del usuario. Sin precio, null.
     */
    global.PreciosStore = (function () {
        const VIGENCIA_MS = 5 * 60 * 1000;
        const entradas = new Map(); // TICKER → { promesa, ts }
        const normalizar = t => String(t || '').trim().toUpperCase();

        async function obtener(ticker) {
            const k = normalizar(ticker);
            if (!k) return null;
            let e = entradas.get(k);
            if (!e || Date.now() - e.ts > VIGENCIA_MS) {
                const promesa = fetch(`/asset-price/${encodeURIComponent(k)}`).then(async (res) => {
                    if (!res.ok) throw new Error(`/asset-price/${k}: ${res.status}`);
                    const precio = Number((await res.json())?.currentPrice);
                    return Number.isFinite(precio) && precio > 0 ? precio : null;
                });
                e = { promesa, ts: Date.now() };
                entradas.set(k, e);
                // Un fallo no se queda: la siguiente consulta lo reintenta.
                const actual = e;
                promesa.catch(() => { if (entradas.get(k) === actual) entradas.delete(k); });
            }
            try {
                return await e.promesa;
            } catch (err) {
                console.warn(`[precios] ${k} no disponible`, err);
                return null;
            }
        }

        /** Olvida el precio de un ticker, o todos sin argumento. */
        function invalidar(ticker) {
            if (ticker) entradas.delete(normalizar(ticker));
            else entradas.clear();
        }

        global.addEventListener('dbe:user-changed', () => invalidar());
        return { obtener, invalidar };
    }());
}(window));
