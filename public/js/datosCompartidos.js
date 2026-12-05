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
}(window));
