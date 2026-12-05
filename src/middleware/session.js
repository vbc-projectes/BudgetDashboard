/**
 * Sesión del modo web (SEG-01, ARQ-05).
 *
 * Cookie `dbe_session` HttpOnly, SameSite=Lax y firmada con HMAC-SHA256:
 *   base64url({ u: usuario, v: huella del PIN, exp }) . firma
 * - Sin estado en el servidor: cada navegador lleva su propio usuario.
 * - La huella del PIN invalida la sesión si el PIN se pone, cambia o quita.
 * - `requireUser` exige sesión en las rutas de datos y ejecuta la petición
 *   con la BD de ese usuario (database.__runWithDb).
 */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('../config/config');
const db = require('../config/database');
const { runMigrations } = require('../database/migrationRunner');
const { USERS_ROOT, getUserPaths, ensureUserFolders, pinFingerprint, normalizeUserName } = require('../config/userManager');

const COOKIE = 'dbe_session';
const MAX_AGE_S = 30 * 24 * 60 * 60;

let secret = null;
function getSecret() {
    if (secret) return secret;
    if (config.SESSION_SECRET) {
        secret = Buffer.from(config.SESSION_SECRET, 'utf8');
        return secret;
    }
    const file = path.join(USERS_ROOT, '.session-secret');
    try {
        secret = Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'hex');
    } catch (_) { /* se crea abajo */ }
    if (!secret || secret.length < 32) {
        secret = crypto.randomBytes(32);
        fs.mkdirSync(USERS_ROOT, { recursive: true });
        fs.writeFileSync(file, secret.toString('hex'), { encoding: 'utf8', mode: 0o600 });
    }
    return secret;
}

const b64 = (buf) => Buffer.from(buf).toString('base64url');
const firmar = (datos) => b64(crypto.createHmac('sha256', getSecret()).update(datos).digest());

function createSessionToken(name, ahora = Date.now()) {
    const payload = b64(JSON.stringify({ u: name, v: pinFingerprint(name), exp: ahora + MAX_AGE_S * 1000 }));
    return `${payload}.${firmar(payload)}`;
}

/** Usuario de un token válido, o null. */
function readSessionToken(token, ahora = Date.now()) {
    if (typeof token !== 'string') return null;
    const [payload, firma] = token.split('.');
    if (!payload || !firma) return null;
    const esperada = Buffer.from(firmar(payload));
    const recibida = Buffer.from(firma);
    if (esperada.length !== recibida.length || !crypto.timingSafeEqual(esperada, recibida)) return null;
    let datos;
    try { datos = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch (_) { return null; }
    if (!datos || typeof datos.exp !== 'number' || datos.exp < ahora) return null;
    let name;
    try { name = normalizeUserName(datos.u); } catch (_) { return null; }
    if (!fs.existsSync(getUserPaths(name).userRoot)) return null;
    if (datos.v !== pinFingerprint(name)) return null;
    return name;
}

function parseCookies(header) {
    const out = {};
    for (const parte of String(header || '').split(';')) {
        const i = parte.indexOf('=');
        if (i > 0) out[parte.slice(0, i).trim()] = decodeURIComponent(parte.slice(i + 1).trim());
    }
    return out;
}

function cookieAttrs(req, maxAge) {
    const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function setSessionCookie(req, res, name) {
    res.setHeader('Set-Cookie', `${COOKIE}=${createSessionToken(name)}; ${cookieAttrs(req, MAX_AGE_S)}`);
}

function clearSessionCookie(req, res) {
    res.setHeader('Set-Cookie', `${COOKIE}=; ${cookieAttrs(req, 0)}`);
}

/** Rellena req.user con el usuario de la cookie (o null). */
function sessionMiddleware(req, res, next) {
    req.user = readSessionToken(parseCookies(req.headers.cookie)[COOKIE]);
    next();
}

// Conexión por usuario, migrada una sola vez por proceso.
const preparadas = new Map(); // dbPath -> Promise<conn>
function bindUserDb(name) {
    const { dbPath } = ensureUserFolders(name);
    if (!preparadas.has(dbPath)) {
        const conn = db.__openDb(dbPath);
        const lista = db.__runWithDb(conn, () => runMigrations()).then(() => conn);
        lista.catch(() => preparadas.delete(dbPath));
        preparadas.set(dbPath, lista);
    }
    return preparadas.get(dbPath);
}

/**
 * Para las rutas de datos: sin sesión, 401 a las llamadas de la API; una
 * navegación del navegador (prefiere HTML) sale del router y acaba en el
 * fallback de la SPA, sin tocar datos.
 */
function requireUser(req, res, next) {
    if (!req.user) {
        if (req.accepts(['json', 'html']) === 'html') return next('router');
        return res.status(401).json({ error: 'Sesión requerida', code: 'AUTH_REQUIRED' });
    }
    bindUserDb(req.user)
        .then(conn => db.__runWithDb(conn, () => next()))
        .catch(next);
}

module.exports = {
    COOKIE,
    createSessionToken,
    readSessionToken,
    parseCookies,
    setSessionCookie,
    clearSessionCookie,
    sessionMiddleware,
    requireUser,
    bindUserDb
};
