(function initTabUiCommonUtils(global) {
    if (global.TabUiCommonUtils) return;

    function getText(key, fallback) {
        return typeof global.traducir === 'function' ? global.traducir(key, fallback || key) : (fallback || key);
    }

    function formatCurrencyNoConvert(monto) {
        return global.formatCurrency(monto, { convert: false });
    }

    function parseLocaleAmount(str) {
        if (!str) return 0;
        let cleaned = String(str).replace(/[^\d.,-]/g, '');
        const lastComma = cleaned.lastIndexOf(',');
        const lastDot = cleaned.lastIndexOf('.');
        if (lastComma > lastDot) {
            cleaned = cleaned.replace(/\./g, '').replace(',', '.');
        } else {
            cleaned = cleaned.replace(/,/g, '');
        }
        return parseFloat(cleaned) || 0;
    }

    /**
     * Sub-pestañas de una pestaña: botones `.subtab-btn[data-target]` que muestran
     * el panel `.subtab` con ese id y ocultan los demás. Activa el primer botón.
     */
    function initSubtabs(rootSelector) {
        const botones = document.querySelectorAll(`${rootSelector} .subtab-btn`);
        const paneles = document.querySelectorAll(`${rootSelector} .subtab`);
        botones.forEach(btn => {
            btn.addEventListener('click', () => {
                botones.forEach(b => b.classList.remove('active'));
                paneles.forEach(p => { p.style.display = 'none'; });
                btn.classList.add('active');
                document.getElementById(btn.dataset.target).style.display = 'block';
            });
        });
        if (botones.length > 0) botones[0].classList.add('active');
    }

    // Un único listener de idioma para todos los interruptores "mostrar antiguos";
    // cada pestaña registra (y sustituye al volver a cargarse) su función de refresco.
    const refrescosIdioma = new Map();
    let escuchandoIdioma = false;

    /**
     * Interruptor "Mostrar/Ocultar antiguos" compartido por varias tablas.
     * @param {Object} cfg
     * @param {string}   cfg.flag      nombre de la variable global (window[flag]) que leen los managers
     * @param {string[]} cfg.checkIds  ids de los checkbox
     * @param {string[]} cfg.labelIds  ids de las etiquetas
     * @param {{loadData: Function}} cfg.manager  se recarga al cambiar
     * @param {string}   cfg.i18nPrefix  sección de traducciones con mostrarAntiguos/ocultarAntiguos
     */
    function initOldToggle({ flag, checkIds, labelIds, manager, i18nPrefix }) {
        global[flag] = false;
        const checks = checkIds.map(id => document.getElementById(id)).filter(Boolean);
        const labels = labelIds.map(id => document.getElementById(id)).filter(Boolean);
        if (!checks.length) return;

        const refrescar = () => {
            const mostrar = getText(`${i18nPrefix}.mostrarAntiguos`, 'Mostrar antiguos');
            const ocultar = getText(`${i18nPrefix}.ocultarAntiguos`, 'Ocultar antiguos');
            checks.forEach(chk => { chk.checked = global[flag]; });
            labels.forEach(lbl => { lbl.textContent = global[flag] ? ocultar : mostrar; });
        };
        checks.forEach(chk => {
            chk.addEventListener('change', () => {
                global[flag] = chk.checked;
                refrescar();
                manager.loadData();
            });
        });
        refrescar();

        refrescosIdioma.set(flag, refrescar);
        if (!escuchandoIdioma) {
            escuchandoIdioma = true;
            document.addEventListener('idiomaActualizado', () => refrescosIdioma.forEach(fn => fn()));
        }
    }

    /** Mes en formato YYYY-MM (01-12). */
    function esMesYYYYMM(valor) {
        return /^\d{4}-(0[1-9]|1[0-2])$/.test(valor);
    }

    /**
     * POST JSON que lanza un Error (con el mensaje del servidor si lo hay) cuando
     * la respuesta no es 2xx. Devuelve el cuerpo JSON (o null).
     */
    async function postJson(url, body) {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
            throw new Error(data?.error || data?.message || `HTTP ${res.status}`);
        }
        return data;
    }

    /**
     * Parte común de los formularios de alta: envía las peticiones, vacía los
     * campos, recarga las tablas y el resumen, y avisa al usuario.
     * @param {Object} cfg
     * @param {Array<{url: string, body: Object}>} cfg.peticiones  POST JSON (en paralelo)
     * @param {string[]} [cfg.limpiar]   ids de campos a vaciar
     * @param {Array<{loadData: Function}>} [cfg.recargar]  managers a recargar
     * @param {string} cfg.exito          texto de la notificación
     * @param {Function} [cfg.despues]   pasos extra tras recargar
     * @returns {Promise<boolean>} false si el servidor rechazó alguna petición
     *          (se avisa y el formulario se deja como estaba para corregirlo)
     */
    async function guardarAlta({ peticiones, limpiar = [], recargar = [], exito, despues }) {
        try {
            await Promise.all(peticiones.map(({ url, body }) => postJson(url, body)));
        } catch (err) {
            const prefijo = getText('mensajes.errorGuardar', 'No se pudo guardar');
            if (typeof global.showAlert === 'function') global.showAlert(`${prefijo}: ${err.message}`, 'Error');
            recargar.forEach(m => m.loadData()); // en un lote parcial, mostrar lo que sí entró
            return false;
        }
        limpiar.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        recargar.forEach(m => m.loadData());
        if (typeof despues === 'function') despues();
        if (typeof global.cargarResumenPeriodos === 'function') global.cargarResumenPeriodos();
        if (typeof global.notifySuccess === 'function') global.notifySuccess(exito);
        return true;
    }

    /**
     * Aplica `fn` a cada elemento con un máximo de `limite` llamadas en curso a la
     * vez y devuelve los resultados en el mismo orden (p. ej. un precio por ticker
     * sin saturar el servidor cuando Yahoo va lento).
     */
    async function mapConLimite(items, limite, fn) {
        const resultados = new Array(items.length);
        let siguiente = 0;
        async function trabajador() {
            while (siguiente < items.length) {
                const i = siguiente++;
                resultados[i] = await fn(items[i], i);
            }
        }
        await Promise.all(Array.from({ length: Math.min(limite, items.length) }, trabajador));
        return resultados;
    }

    const scriptsCargados = new Map(); // src → Promise

    /**
     * Carga un <script> bajo demanda, una sola vez (REN-05: librerías grandes
     * que solo usa una pestaña). Si falla, se puede volver a intentar.
     */
    function cargarScript(src) {
        if (!scriptsCargados.has(src)) {
            scriptsCargados.set(src, new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = src;
                s.onload = () => resolve();
                s.onerror = () => {
                    scriptsCargados.delete(src);
                    s.remove();
                    reject(new Error(`No se pudo cargar ${src}`));
                };
                document.head.appendChild(s);
            }));
        }
        return scriptsCargados.get(src);
    }

    global.TabUiCommonUtils = {
        getText,
        cargarScript,
        mapConLimite,
        esMesYYYYMM,
        guardarAlta,
        postJson,
        initSubtabs,
        initOldToggle,
        formatCurrencyNoConvert,
        parseLocaleAmount
    };
}(window));
