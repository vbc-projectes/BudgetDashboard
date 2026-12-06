/**
 * Versión móvil: altas que esperan a que vuelva la red.
 *
 * enviar() hace el POST; si no hay red, guarda la petición en el dispositivo
 * (localStorage del usuario, UserStorage) y devuelve 'en-cola'. vaciar() las
 * manda en orden cuando vuelve la conexión.
 *
 * Un rechazo del servidor (400: datos no válidos) no se reintenta: se quita de
 * la cola y se devuelve para avisar. Sin sesión (401) o con el servidor caído
 * (5xx) se deja para más tarde.
 */
(function (global) {
    const CLAVE = 'movil.cola.v1';

    function leer() {
        try { return JSON.parse(UserStorage.get(CLAVE)) || []; } catch (_) { return []; }
    }

    function guardar(lista) {
        UserStorage.set(CLAVE, JSON.stringify(lista));
    }

    const nuevoId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

    const post = (url, cuerpo) => fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo)
    });

    async function errorDe(respuesta) {
        const datos = await respuesta.json().catch(() => ({}));
        return new Error(datos.error || `HTTP ${respuesta.status}`);
    }

    /**
     * POST url con cuerpo; sin red, lo deja en la cola.
     * @returns {Promise<'enviado'|'en-cola'>}
     * @throws el error del servidor si rechaza el alta
     */
    async function enviar(url, cuerpo) {
        let respuesta = null;
        if (global.navigator.onLine !== false) {
            try { respuesta = await post(url, cuerpo); } catch (_) { respuesta = null; }
        }
        if (!respuesta) {
            guardar([...leer(), { id: nuevoId(), url, cuerpo, creado: Date.now() }]);
            return 'en-cola';
        }
        if (!respuesta.ok) throw await errorDe(respuesta);
        return 'enviado';
    }

    /** Altas guardadas sin enviar: [{ id, url, cuerpo, creado }], de la más antigua a la más nueva. */
    function pendientes() {
        return leer();
    }

    /** Quita una alta pendiente (el usuario la ha borrado antes de enviarla). */
    function quitar(id) {
        guardar(leer().filter(p => p.id !== id));
    }

    let enCurso = null;

    /**
     * Envía las pendientes en orden. Para al primer fallo de red, sin sesión o
     * con error del servidor.
     * @returns {Promise<{ enviados: number, rechazados: Array<{ pendiente, error }>, quedan: number }>}
     */
    function vaciar() {
        if (!enCurso) enCurso = vaciarAhora().finally(() => { enCurso = null; });
        return enCurso;
    }

    async function vaciarAhora() {
        let enviados = 0;
        const rechazados = [];
        for (const pendiente of leer()) {
            let respuesta;
            try { respuesta = await post(pendiente.url, pendiente.cuerpo); } catch (_) { break; }
            if (respuesta.status === 401 || respuesta.status >= 500) break;
            if (respuesta.ok) enviados += 1;
            else rechazados.push({ pendiente, error: await errorDe(respuesta) });
            quitar(pendiente.id);
        }
        return { enviados, rechazados, quedan: leer().length };
    }

    global.ColaMovil = { enviar, pendientes, quitar, vaciar };
}(window));
