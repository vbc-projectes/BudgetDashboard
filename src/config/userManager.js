const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('./config');
const { normalizeUserIcon } = require('../utils/validation');

const USERS_ROOT = path.isAbsolute(config.USERS_ROOT)
    ? config.USERS_ROOT
    : path.join(process.cwd(), config.USERS_ROOT);
const CURRENT_USER_FILE = path.join(USERS_ROOT, '.current_user.json');
const PROFILE_FILE_NAME = 'profile.json';

function ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

function ensureUsersRoot() {
    ensureDir(USERS_ROOT);
}

function normalizeUserName(name) {
    if (typeof name !== 'string') {
        throw new Error('Nombre de usuario requerido');
    }
    const trimmed = name.trim();
    if (!trimmed) {
        throw new Error('Nombre de usuario requerido');
    }
    // Whitelist: letters (incl. accented), digits, spaces, hyphens, underscores — max 50 chars
    if (!/^[\w\u00C0-\u024F_ -]{1,50}$/.test(trimmed)) {
        throw new Error('Nombre de usuario invalido: solo letras, números, espacios, guiones y guiones bajos');
    }
    return trimmed;
}

function listUsers() {
    ensureUsersRoot();
    return fs.readdirSync(USERS_ROOT, { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .filter(name => !name.startsWith('.'))
        .sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

function getUserPaths(userName) {
    const safeName = normalizeUserName(userName);
    const userRoot = path.join(USERS_ROOT, safeName);
    return {
        userRoot,
        finanzasDir: path.join(userRoot, 'finanzas'),
        dbPath: path.join(userRoot, 'finanzas', 'finanzas.db'),
        uploadsDir: path.join(userRoot, 'uploads', 'importaciones'),
        profilePath: path.join(userRoot, PROFILE_FILE_NAME)
    };
}

function ensureUserFolders(userName) {
    const paths = getUserPaths(userName);
    ensureDir(paths.userRoot);
    ensureDir(paths.finanzasDir);
    ensureDir(paths.uploadsDir);
    return paths;
}

function readLastUser() {
    try {
        if (!fs.existsSync(CURRENT_USER_FILE)) return null;
        const data = JSON.parse(fs.readFileSync(CURRENT_USER_FILE, 'utf8'));
        return data && typeof data.name === 'string' ? data.name : null;
    } catch (err) {
        return null;
    }
}

function saveLastUser(name) {
    ensureUsersRoot();
    fs.writeFileSync(CURRENT_USER_FILE, JSON.stringify({ name }, null, 2), 'utf8');
}

function readUserProfile(name) {
    const paths = getUserPaths(name);
    try {
        if (!fs.existsSync(paths.profilePath)) return {};
        const data = JSON.parse(fs.readFileSync(paths.profilePath, 'utf8'));
        return data && typeof data === 'object' ? data : {};
    } catch (err) {
        return {};
    }
}

function saveUserProfile(name, profile) {
    const paths = getUserPaths(name);
    ensureDir(paths.userRoot);
    fs.writeFileSync(paths.profilePath, JSON.stringify(profile || {}, null, 2), 'utf8');
    return profile || {};
}

function setUserIcon(name, icon) {
    const profile = readUserProfile(name);
    profile.icon = normalizeUserIcon(icon);
    return saveUserProfile(name, profile);
}

// ── PIN ──────────────────────────────────────────────────────────────
// SEG-02: scrypt con sal por usuario. El formato antiguo (SHA-256 sin sal, 64
// hex) se sigue aceptando y se reescribe con scrypt en el primer acierto.
const SCRYPT_PREFIX = 'scrypt$';
const LEGACY_SHA256 = /^[0-9a-f]{64}$/;

function _hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
    const hash = crypto.scryptSync(String(pin), salt, 32).toString('hex');
    return `${SCRYPT_PREFIX}${salt}$${hash}`;
}

function _safeEqualHex(a, b) {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function _pinMatches(stored, pin) {
    if (typeof stored !== 'string') return false;
    if (stored.startsWith(SCRYPT_PREFIX)) {
        const [salt, hash] = stored.slice(SCRYPT_PREFIX.length).split('$');
        if (!salt || !hash) return false;
        const candidate = crypto.scryptSync(String(pin), salt, 32).toString('hex');
        return _safeEqualHex(candidate, hash);
    }
    if (LEGACY_SHA256.test(stored)) {
        return _safeEqualHex(crypto.createHash('sha256').update(String(pin)).digest('hex'), stored);
    }
    return false;
}

function hasUserPin(name) {
    return !!readUserProfile(name).pinHash;
}

/** Huella del PIN actual: cambia al poner, cambiar o quitar el PIN (invalida sesiones). */
function pinFingerprint(name) {
    const stored = readUserProfile(name).pinHash || '';
    return crypto.createHash('sha256').update(stored).digest('hex').slice(0, 16);
}

/** Lo único del perfil que sale del servidor: nunca el hash del PIN. */
function publicProfile(name) {
    const profile = readUserProfile(name);
    return { icon: profile.icon || null, hasPin: !!profile.pinHash };
}

function setUserPin(name, pin) {
    if (!/^\d{4}$/.test(String(pin))) {
        const err = new Error('El PIN debe ser de 4 dígitos numéricos');
        err.status = 400;
        throw err;
    }
    const profile = readUserProfile(name);
    profile.pinHash = _hashPin(pin);
    return saveUserProfile(name, profile);
}

function removeUserPin(name) {
    const profile = readUserProfile(name);
    delete profile.pinHash;
    return saveUserProfile(name, profile);
}

/** true si el usuario no tiene PIN o si el PIN es correcto. */
function verifyUserPin(name, pin) {
    const profile = readUserProfile(name);
    if (!profile.pinHash) return true;
    const ok = _pinMatches(profile.pinHash, pin);
    if (ok && !profile.pinHash.startsWith(SCRYPT_PREFIX)) {
        profile.pinHash = _hashPin(pin);
        saveUserProfile(name, profile);
    }
    return ok;
}

module.exports = {
    USERS_ROOT,
    normalizeUserName,
    listUsers,
    getUserPaths,
    ensureUserFolders,
    readLastUser,
    saveLastUser,
    readUserProfile,
    saveUserProfile,
    publicProfile,
    setUserIcon,
    hasUserPin,
    pinFingerprint,
    setUserPin,
    removeUserPin,
    verifyUserPin
};
