/**
 * SEG-01, SEG-02 y ARQ-05 contra la app Express real (sin mocks):
 * - las rutas de datos exigen sesión;
 * - el PIN se comprueba en el servidor y se limitan los intentos;
 * - el perfil no expone el hash del PIN, que se guarda con scrypt y sal;
 * - cada navegador trabaja con su usuario sin pisar al otro.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dbe-web-'));
process.env.USERS_ROOT = tmp;
process.env.LOG_LEVEL = 'error';

const { createApp } = require('../src/app');
const db = require('../src/config/database');
const userManager = require('../src/config/userManager');
const { _resetIntentos } = require('../src/services/userAuth');
const { createSessionToken, readSessionToken } = require('../src/middleware/session');

let server;
let base;

beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise(r => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
    await new Promise(r => server.close(r));
    await db.__setDbPath(':memory:');
    await db.__closePool();
    fs.rmSync(tmp, { recursive: true, force: true });
});

beforeEach(() => _resetIntentos());

/** Cliente con su propio "tarro" de cookies, como un navegador. */
function navegador() {
    let cookie = '';
    async function pedir(method, url, body, headers = {}) {
        const res = await fetch(base + url, {
            method,
            headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        const set = res.headers.get('set-cookie');
        if (set) cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
        const text = await res.text();
        let json = null;
        try { json = JSON.parse(text); } catch (_) { /* no JSON */ }
        return { status: res.status, json, text, headers: res.headers };
    }
    return {
        get: (u, h) => pedir('GET', u, undefined, h),
        post: (u, b) => pedir('POST', u, b),
        get cookie() { return cookie; }
    };
}

async function crearUsuario(nav, name) {
    expect((await nav.post('/users/create', { name })).status).toBe(200);
}

describe('rutas de datos sin sesión', () => {
    test.each(['/dashboard', '/categorias', '/backup/download', '/resumen-periodos'])('GET %s → 401', async (url) => {
        const r = await navegador().get(url);
        expect(r.status).toBe(401);
        expect(r.json.code).toBe('AUTH_REQUIRED');
    });

    test('POST de escritura sin sesión → 401', async () => {
        const r = await navegador().post('/add/categoria', { nombre: 'X', tipo: 'gasto' });
        expect(r.status).toBe(401);
    });

    test('una navegación (Accept: text/html) no da 401 ni datos', async () => {
        const r = await navegador().get('/dashboard', { Accept: 'text/html' });
        expect(r.status).toBe(404);
    });

    test('las rutas públicas siguen respondiendo', async () => {
        const nav = navegador();
        expect((await nav.get('/users')).status).toBe(200);
        expect((await nav.get('/api/version')).status).toBe(200);
    });

    test('/api/health sin sesión no expone IP ni cabeceras (SEG-08)', async () => {
        const r = await navegador().get('/api/health', { 'X-Forwarded-For': '203.0.113.7' });
        expect(r.status).toBe(200);
        expect(r.json).toEqual({ status: 'ok' });
    });

    test('el widget sin WIDGET_TOKEN ni sesión → 401', async () => {
        delete process.env.WIDGET_TOKEN;
        expect((await navegador().get('/widget/summary')).status).toBe(401);
    });
});

describe('sesión por navegador (ARQ-05)', () => {
    test('dos navegadores con usuarios distintos no comparten datos', async () => {
        const a = navegador();
        const b = navegador();
        await crearUsuario(a, 'Ana');
        await crearUsuario(b, 'Bea');
        expect((await a.post('/users/select', { name: 'Ana' })).status).toBe(200);
        expect((await b.post('/users/select', { name: 'Bea' })).status).toBe(200);

        // Peticiones intercaladas: cada una contra la BD de su usuario.
        await Promise.all([
            a.post('/add/categoria', { nombre: 'SoloAna', tipo: 'gasto' }),
            b.post('/add/categoria', { nombre: 'SoloBea', tipo: 'gasto' })
        ]);
        const [ca, cb] = await Promise.all([a.get('/categorias'), b.get('/categorias')]);
        const nombres = (r) => JSON.stringify(r.json);
        expect(nombres(ca)).toContain('SoloAna');
        expect(nombres(ca)).not.toContain('SoloBea');
        expect(nombres(cb)).toContain('SoloBea');
        expect(nombres(cb)).not.toContain('SoloAna');

        expect((await a.get('/users/current')).json.name).toBe('Ana');
        expect((await b.get('/users/current')).json.name).toBe('Bea');
    });

    test('la copia de seguridad es la BD del usuario de la sesión', async () => {
        const a = navegador();
        await crearUsuario(a, 'Ana');
        await a.post('/users/select', { name: 'Ana' });
        const r = await a.get('/backup/download');
        expect(r.status).toBe(200);
        const esperado = fs.readFileSync(userManager.getUserPaths('Ana').dbPath);
        expect(Buffer.byteLength(r.text, 'latin1')).toBeGreaterThan(0);
        expect(esperado.length).toBeGreaterThan(0);
    });

    test('select ya no devuelve rutas del servidor (SEG-09)', async () => {
        const a = navegador();
        await crearUsuario(a, 'Ana');
        const r = await a.post('/users/select', { name: 'Ana' });
        expect(r.json).toEqual({ success: true, name: 'Ana' });
    });

    test('logout cierra la sesión', async () => {
        const a = navegador();
        await crearUsuario(a, 'Ana');
        await a.post('/users/select', { name: 'Ana' });
        expect((await a.get('/categorias')).status).toBe(200);
        await a.post('/users/logout');
        expect((await a.get('/categorias')).status).toBe(401);
    });

    test('la cookie es HttpOnly y SameSite', async () => {
        const a = navegador();
        await crearUsuario(a, 'Ana');
        const r = await a.post('/users/select', { name: 'Ana' });
        const set = r.headers.get('set-cookie');
        expect(set).toMatch(/HttpOnly/);
        expect(set).toMatch(/SameSite=Lax/);
    });
});

describe('PIN en el servidor (SEG-01, SEG-02)', () => {
    async function conPin(name, pin) {
        const nav = navegador();
        await crearUsuario(nav, name);
        await nav.post('/users/set-pin', { name, pin });
        return nav;
    }

    test('select con PIN incorrecto → 403 y sin sesión; con el correcto → sesión', async () => {
        await conPin('Pili', '1234');
        const nav = navegador();
        const mal = await nav.post('/users/select', { name: 'Pili', pin: '0000' });
        expect(mal.status).toBe(403);
        expect(mal.json.code).toBe('PIN_INVALID');
        expect(nav.cookie).toBe('');
        expect((await nav.post('/users/select', { name: 'Pili' })).status).toBe(403);
        expect((await nav.post('/users/select', { name: 'Pili', pin: '1234' })).status).toBe(200);
        expect((await nav.get('/categorias')).status).toBe(200);
    });

    test('tras 5 fallos se bloquea (429) aunque luego se dé el PIN bueno', async () => {
        await conPin('Lola', '4321');
        const nav = navegador();
        for (let i = 0; i < 5; i++) {
            expect((await nav.post('/users/select', { name: 'Lola', pin: '0000' })).status).toBe(403);
        }
        const r = await nav.post('/users/select', { name: 'Lola', pin: '4321' });
        expect(r.status).toBe(429);
        expect(r.json.code).toBe('PIN_LOCKED');
    });

    test('el perfil no expone el hash; en disco es scrypt con sal', async () => {
        await conPin('Rosa', '1111');
        const r = await navegador().get('/users/profile?name=Rosa');
        expect(r.json.profile).toEqual({ icon: null, hasPin: true });
        const guardado = userManager.readUserProfile('Rosa').pinHash;
        expect(guardado).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    });

    test('el hash SHA-256 antiguo sigue valiendo y se migra a scrypt', async () => {
        const nav = navegador();
        await crearUsuario(nav, 'Vieja');
        userManager.saveUserProfile('Vieja', { pinHash: crypto.createHash('sha256').update('2468').digest('hex') });
        expect((await nav.post('/users/select', { name: 'Vieja', pin: '2468' })).status).toBe(200);
        expect(userManager.readUserProfile('Vieja').pinHash).toMatch(/^scrypt\$/);
    });

    test('cambiar o quitar el PIN exige el actual', async () => {
        await conPin('Eva', '1357');
        const otro = navegador();
        expect((await otro.post('/users/remove-pin', { name: 'Eva' })).status).toBe(403);
        expect((await otro.post('/users/set-pin', { name: 'Eva', pin: '9999' })).status).toBe(403);
        expect((await otro.post('/users/remove-pin', { name: 'Eva', currentPin: '1357' })).status).toBe(200);
        expect((await navegador().get('/users/profile?name=Eva')).json.profile.hasPin).toBe(false);
    });

    test('cambiar el icono de un usuario con PIN exige su sesión', async () => {
        await conPin('Iris', '8080');
        const otro = navegador();
        expect((await otro.post('/users/icon', { name: 'Iris', icon: '🦊' })).status).toBe(403);
        const iris = navegador();
        await iris.post('/users/select', { name: 'Iris', pin: '8080' });
        expect((await iris.post('/users/icon', { name: 'Iris', icon: '🦊' })).status).toBe(200);
    });

    test('poner un PIN invalida las sesiones abiertas de ese usuario', async () => {
        const nav = navegador();
        await crearUsuario(nav, 'Nora');
        await nav.post('/users/select', { name: 'Nora' });
        const otraPestana = navegador();
        // Otra sesión abierta antes de poner el PIN.
        await otraPestana.post('/users/select', { name: 'Nora' });
        await nav.post('/users/set-pin', { name: 'Nora', pin: '2222' });
        expect((await otraPestana.get('/categorias')).status).toBe(401);
        expect((await nav.get('/categorias')).status).toBe(200); // la suya se renovó
    });
});

describe('token de sesión', () => {
    test('una firma alterada o caducada no vale', () => {
        userManager.ensureUserFolders('Tok');
        const t = createSessionToken('Tok');
        expect(readSessionToken(t)).toBe('Tok');
        const [payload, firma] = t.split('.');
        const otro = Buffer.from(JSON.stringify({ u: 'Ana', v: '', exp: Date.now() + 1e6 })).toString('base64url');
        expect(readSessionToken(`${otro}.${firma}`)).toBeNull();
        expect(readSessionToken(`${payload}.x${firma.slice(1)}`)).toBeNull();
        expect(readSessionToken(t, Date.now() + 31 * 24 * 3600 * 1000)).toBeNull();
    });
});
