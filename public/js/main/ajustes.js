/**
 * Pestaña Ajustes (ARQ-11, antes en finance-home.js): idioma, tema y
 * retención de dividendos. La versión y las notificaciones están en pwa-ui.js.
 */

/**
 * Sincroniza la copia local (por usuario) de retencionDividendos con el valor guardado en el backend
 * (tabla app_settings del usuario activo). Se llama al arrancar la app, al cambiar
 * de usuario y al abrir la pestaña Ajustes, para que el valor mostrado/usado en
 * cálculos no dependa únicamente de lo que quedó en el localStorage del navegador.
 */
async function hydrateRetencionDividendos(inputEl = null) {
    try {
        const res = await fetch('/settings/retencionDividendos');
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.value !== null && data.value !== undefined) {
            UserStorage.set('retencionDividendos', data.value);
            const el = inputEl || document.getElementById('retencionDividendosInput');
            if (el) el.value = parseFloat(data.value);
        }
    } catch (err) {
        console.warn('[ajustes] retención de dividendos no disponible; se usa la local', err);
    }
}

function initAjustes() {
    setUserLabel(activeUser);

    // En un móvil con la versión completa elegida: volver a la móvil
    const versionMovil = document.getElementById('ajustesVersionMovil');
    if (versionMovil && VersionMovil.esMovil() && typeof window.electronAPI === 'undefined') {
        versionMovil.hidden = false;
        document.getElementById('btnIrAMovil').addEventListener('click', () => {
            VersionMovil.preferir('movil');
            location.href = 'movil/';
        });
    }

    const languageSelect = document.getElementById('languageSelect');
    if (languageSelect && !languageSelect.dataset.listenerAdded) {
        languageSelect.value = gestorIdiomas?.getIdioma() || 'es';
        languageSelect.addEventListener('change', (e) => {
            if (typeof gestorIdiomas !== 'undefined') {
                gestorIdiomas.cambiarIdioma(e.target.value);
                const tabActiva = document.querySelector('.tablink.active');
                if (tabActiva) {
                    loadTab(tabActiva.dataset.tab);
                }
            }
        });
        languageSelect.dataset.listenerAdded = 'true';
    }

    const retencionInput = document.getElementById('retencionDividendosInput');
    if (retencionInput && !retencionInput.dataset.listenerAdded) {
        // Fuente de verdad: backend (tabla app_settings, por usuario). localStorage
        // se mantiene como caché espejo para los sitios que la leen de forma
        // síncrona (periodos-resumen.js, hucha.core.js, inversiones.js).
        retencionInput.value = getRetencionDividendosPct();
        hydrateRetencionDividendos(retencionInput);
        retencionInput.addEventListener('change', async (e) => {
            const val = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0));
            e.target.value = val;
            UserStorage.set('retencionDividendos', val);
            try {
                await fetch('/settings/retencionDividendos', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ value: val })
                });
            } catch (err) {
                console.warn('[ajustes] retención de dividendos no guardada en el servidor', err);
                notifyError(traducir('mensajes.errorGuardando', 'Error guardando datos'));
            }
        });
        retencionInput.dataset.listenerAdded = 'true';
    }

    const themeSelect = document.getElementById('themeSelect');
    if (themeSelect && !themeSelect.dataset.listenerAdded) {
        // BUG-30: el tema aplicado (y su valor por defecto) lo decide GestorTemas.
        const temaGuardado = gestorTemas.obtenerTemaActual();
        themeSelect.value = temaGuardado;
        themeSelect.addEventListener('change', (e) => {
            const nuevoTema = e.target.value;
            if (typeof gestorTemas !== 'undefined') {
                gestorTemas.cambiarTema(nuevoTema);
            }
            const tabActiva = document.querySelector('.tablink.active');
            if (tabActiva) {
                loadTab(tabActiva.dataset.tab);
            }
        });
        themeSelect.dataset.listenerAdded = 'true';
    }

    initPushNotificacionesUI();
    initVersionUI();
}
