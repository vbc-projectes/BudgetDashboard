/**
 * Ajustes de la app web (ARQ-11, antes en finance-home.js): versión del
 * servidor frente a la del service worker y notificaciones push.
 */

/**
 * Indicador de versión. Muestra dos cosas a propósito: la que sirve el
 * servidor y la que este dispositivo tiene realmente activa en su service
 * worker. Si no coinciden, la PWA está corriendo una copia cacheada vieja —
 * el fallo que más cuesta diagnosticar a distancia.
 */
async function initVersionUI() {
    const seccion = document.getElementById('ajustes-version-section');
    const appEl = document.getElementById('versionApp');
    const dispEl = document.getElementById('versionDispositivo');
    const dispLabel = document.getElementById('versionDispositivoLabel');
    const estadoEl = document.getElementById('versionEstado');
    const btn = document.getElementById('btnBuscarActualizacion');
    if (!seccion || !appEl) return;

    function estado(msg) {
        if (estadoEl) estadoEl.textContent = msg || '';
    }

    let versionServidor = null;
    try {
        const res = await fetch('/api/version');
        if (res.ok) versionServidor = (await res.json()).version;
    } catch (err) {
        console.warn('[ajustes] versión del servidor no disponible', err);
    }
    appEl.textContent = versionServidor || 'desconocida';

    // En Electron no hay service worker: la app siempre es la instalada.
    if (typeof window.electronAPI !== 'undefined' || !('serviceWorker' in navigator)) {
        estado('Aplicación de escritorio: se actualiza al instalar una nueva versión.');
        return;
    }

    async function versionDelServiceWorker() {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg || !navigator.serviceWorker.controller) return null;
        return new Promise((resolve) => {
            const canal = new MessageChannel();
            const t = setTimeout(() => resolve(null), 1500);
            canal.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data?.cacheVersion || null); };
            navigator.serviceWorker.controller.postMessage({ type: 'GET_VERSION' }, [canal.port2]);
        });
    }

    async function pintarVersionDispositivo() {
        const v = await versionDelServiceWorker();
        if (dispLabel) dispLabel.hidden = false;
        if (dispEl) {
            dispEl.hidden = false;
            dispEl.textContent = v ? `caché ${v}` : 'sin service worker activo';
        }
        return v;
    }

    await pintarVersionDispositivo();
    if (btn) btn.hidden = false;

    if (btn && !btn.dataset.listenerAdded) {
        btn.dataset.listenerAdded = 'true';
        btn.addEventListener('click', async () => {
            btn.disabled = true;
            estado('Buscando…');
            try {
                const reg = await navigator.serviceWorker.getRegistration();
                if (!reg) {
                    estado('No hay service worker registrado. Recarga la página.');
                    return;
                }

                // update() vuelve a pedir sw.js al servidor saltándose la caché
                // HTTP; si el fichero cambió, instala el nuevo.
                await reg.update();

                const entrante = reg.installing || reg.waiting;
                if (!entrante) {
                    estado('Ya tienes la última versión.');
                    await pintarVersionDispositivo();
                    return;
                }

                estado('Actualización encontrada, instalando…');
                await new Promise((resolve) => {
                    if (entrante.state === 'activated') return resolve();
                    entrante.addEventListener('statechange', () => {
                        if (entrante.state === 'activated' || entrante.state === 'redundant') resolve();
                    });
                });
                estado('Actualizada. Recargando…');
                setTimeout(() => window.location.reload(), 600);
            } catch (err) {
                estado('No se pudo comprobar: ' + err.message);
            } finally {
                btn.disabled = false;
            }
        });
    }
}

/**
 * Notificaciones push de pagos próximos (solo modo web/PWA — en Electron no
 * hay service worker ni PushManager). En iOS solo funciona si la app está
 * instalada en la pantalla de inicio (iOS 16.4+); si no, se explica por qué
 * el interruptor no está disponible en vez de ocultarlo sin más.
 */
function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

async function initPushNotificacionesUI() {
    const section = document.getElementById('ajustes-notificaciones-section');
    const toggle = document.getElementById('togglePushNotificaciones');
    const estadoEl = document.getElementById('ajustes-notificaciones-estado');
    const btnProbar = document.getElementById('btnProbarNotificacion');
    if (!section || !toggle || !estadoEl) return;
    if (typeof window.electronAPI !== 'undefined') return; // No aplica en la app de escritorio
    if (toggle.dataset.listenerAdded) return;

    function showEstado(msg) {
        estadoEl.textContent = msg || '';
        estadoEl.style.display = msg ? 'block' : 'none';
    }

    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    section.style.display = 'block';

    if (!supported) {
        const switchLabel = toggle.closest('label');
        if (switchLabel) switchLabel.style.display = 'none';
        const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent);
        showEstado(isIOS
            ? 'En iPhone/iPad, primero añade esta app a la pantalla de inicio (compartir → "Añadir a pantalla de inicio") para poder activar las notificaciones.'
            : 'Tu navegador no admite notificaciones push.');
        return;
    }

    toggle.dataset.listenerAdded = 'true';

    function mostrarBotonPrueba(visible) {
        if (btnProbar) btnProbar.hidden = !visible;
    }

    try {
        const reg = await navigator.serviceWorker.ready;
        const existingSub = await reg.pushManager.getSubscription();
        toggle.checked = !!existingSub;
        mostrarBotonPrueba(!!existingSub);
    } catch (err) {
        console.warn('[ajustes] estado de las notificaciones push no disponible', err);
    }

    if (btnProbar && !btnProbar.dataset.listenerAdded) {
        btnProbar.dataset.listenerAdded = 'true';
        btnProbar.addEventListener('click', async () => {
            btnProbar.disabled = true;
            showEstado('Enviando…');
            try {
                const res = await fetch('/push/test', { method: 'POST' });
                const data = await res.json();
                if (data.motivo === 'sin-suscripciones') {
                    showEstado('Este dispositivo no está registrado en el servidor. Desactiva y vuelve a activar el interruptor.');
                } else if (data.enviadas > 0) {
                    showEstado(`Enviada a ${data.enviadas} dispositivo(s). Si no te llega en unos segundos, revisa los permisos de notificación del sistema.`);
                } else {
                    showEstado(`No se pudo enviar: ${(data.errores || []).join(' | ') || 'error desconocido'}`);
                }
            } catch (err) {
                showEstado('No se pudo contactar con el servidor: ' + err.message);
            } finally {
                btnProbar.disabled = false;
            }
        });
    }

    toggle.addEventListener('change', async () => {
        toggle.disabled = true;
        try {
            const reg = await navigator.serviceWorker.ready;

            if (toggle.checked) {
                const permission = await Notification.requestPermission();
                if (permission !== 'granted') {
                    toggle.checked = false;
                    showEstado('Permiso de notificaciones denegado.');
                    return;
                }
                const keyRes = await fetch('/push/vapid-public-key');
                const { publicKey } = await keyRes.json();
                const sub = await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(publicKey)
                });
                await window.TabUiCommonUtils.postJson('/push/subscribe', { subscription: sub.toJSON() });
                mostrarBotonPrueba(true);
                showEstado('Notificaciones activadas: cada día a las 8:00 (y los lunes, también las de la semana). Pulsa «Enviar notificación de prueba» para comprobarlo ahora.');
            } else {
                const sub = await reg.pushManager.getSubscription();
                if (sub) {
                    await window.TabUiCommonUtils.postJson('/push/unsubscribe', { endpoint: sub.endpoint });
                    await sub.unsubscribe();
                }
                mostrarBotonPrueba(false);
                showEstado('Notificaciones desactivadas.');
            }
        } catch (err) {
            console.error('Error gestionando notificaciones push:', err);
            toggle.checked = !toggle.checked;
            showEstado('No se pudo cambiar el estado de las notificaciones.');
        } finally {
            toggle.disabled = false;
        }
    });
}
