/**
 * Versión móvil (public/movil/) o completa.
 *
 * En un móvil (pantalla táctil cuyo lado corto mide menos de 600 px) la web
 * abre la versión móvil, salvo que en ese dispositivo se haya elegido la
 * completa. Electron no salta nunca.
 *
 * index.html carga este script el primero, con data-saltar, para no pintar la
 * app antes de saltar. La versión móvil y Ajustes lo cargan sin el atributo
 * para cambiar de versión.
 */
(function (global) {
    const CLAVE = 'dbe.version';

    /** ¿Pantalla de móvil? Táctil y con el lado corto de menos de 600 px. */
    function esMovil(w = global) {
        const tactil = typeof w.matchMedia === 'function' && w.matchMedia('(pointer: coarse)').matches;
        return tactil && Math.min(w.screen.width, w.screen.height) < 600;
    }

    function preferencia() {
        try { return global.localStorage.getItem(CLAVE); } catch (_) { return null; }
    }

    /** Recuerda en este dispositivo la versión elegida: 'movil' o 'completa'. */
    function preferir(version) {
        try { global.localStorage.setItem(CLAVE, version); } catch (_) { /* modo privado */ }
    }

    function debeIrAMovil(w = global) {
        return !w.electronAPI && preferencia() !== 'completa' && esMovil(w);
    }

    global.VersionMovil = { esMovil, preferir, debeIrAMovil };

    const script = global.document && global.document.currentScript;
    if (script && script.hasAttribute('data-saltar') && debeIrAMovil()) {
        global.location.replace('movil/' + global.location.search);
    }
}(window));
