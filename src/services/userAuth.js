/**
 * Comprobación de PIN en el servidor, compartida por la web y el IPC (SEG-01/02).
 *
 * - Un usuario sin PIN es de acceso libre (como hasta ahora).
 * - Tras 5 fallos seguidos, cada fallo bloquea los intentos de ese usuario
 *   30 s, 60 s, 120 s… hasta 15 min. Un acierto reinicia el contador.
 */
'use strict';

const { hasUserPin, verifyUserPin } = require('../config/userManager');

const FALLOS_LIBRES = 5;
const BLOQUEO_BASE_MS = 30 * 1000;
const BLOQUEO_MAX_MS = 15 * 60 * 1000;
const fallos = new Map(); // usuario -> { count, until }

function httpError(status, message, code) {
    const err = new Error(message);
    err.status = status;
    err.code = code;
    return err;
}

/** Lanza 403 (PIN_INVALID) o 429 (PIN_LOCKED) si el PIN no es válido. */
function checkPin(name, pin) {
    if (!hasUserPin(name)) return;
    const ahora = Date.now();
    const estado = fallos.get(name);
    if (estado && estado.until > ahora) {
        const s = Math.ceil((estado.until - ahora) / 1000);
        throw httpError(429, `Demasiados intentos. Espera ${s} s`, 'PIN_LOCKED');
    }
    if (verifyUserPin(name, pin == null ? '' : String(pin))) {
        fallos.delete(name);
        return;
    }
    const count = (estado?.count || 0) + 1;
    const exceso = count - FALLOS_LIBRES;
    const until = exceso >= 0 ? ahora + Math.min(BLOQUEO_MAX_MS, BLOQUEO_BASE_MS * 2 ** exceso) : 0;
    fallos.set(name, { count, until });
    throw httpError(403, 'PIN incorrecto', 'PIN_INVALID');
}

/**
 * Permiso para tocar el perfil de `name` (icono): basta con estar dentro como
 * ese usuario; si no, hace falta su PIN (o que no tenga).
 */
function assertProfileAccess(name, { sessionUser = null, pin } = {}) {
    if (sessionUser && sessionUser === name) return;
    if (pin == null && hasUserPin(name)) {
        throw httpError(403, 'Entra con este usuario para cambiar su perfil', 'AUTH_REQUIRED');
    }
    checkPin(name, pin);
}

function _resetIntentos() {
    fallos.clear();
}

module.exports = { checkPin, assertProfileAccess, httpError, _resetIntentos };
