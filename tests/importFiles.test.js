/**
 * Archivos de extractos guardados (importFilesService) a través de la app web:
 * - SEG-15: cada sesión usa la carpeta de su usuario (no la del último elegido);
 * - SEG-16: ningún nombre o id del cliente sale de la carpeta del usuario.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dbe-imp-'));
process.env.USERS_ROOT = tmp;
process.env.LOG_LEVEL = 'error';

const { createApp } = require('../src/app');
const db = require('../src/config/database');
const { getUserPaths } = require('../src/config/userManager');
const { nombreNuevo } = require('../src/services/importFilesService');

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

function navegador() {
    let cookie = '';
    async function pedir(method, url, body) {
        const res = await fetch(base + url, {
            method,
            headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        const set = res.headers.get('set-cookie');
        if (set) cookie = set.split(';')[0];
        return { status: res.status, json: await res.json().catch(() => null) };
    }
    return {
        get: u => pedir('GET', u),
        post: (u, b) => pedir('POST', u, b),
        del: u => pedir('DELETE', u)
    };
}

async function entrar(name) {
    const nav = navegador();
    await nav.post('/users/create', { name });
    expect((await nav.post('/users/select', { name })).status).toBe(200);
    return nav;
}

const b64 = s => Buffer.from(s, 'utf8').toString('base64');

describe('archivos de importación por sesión (SEG-15)', () => {
    test('cada navegador guarda y ve solo los archivos de su usuario', async () => {
        const ana = await entrar('Ana');
        const bea = await entrar('Bea'); // Bea es ahora la "última usuaria"

        const r = await ana.post('/api/importacion/guardar', { filename: 'extracto ana.csv', contenido: b64('fecha;importe\n') });
        expect(r.status).toBe(200);

        const listaAna = (await ana.get('/api/importacion/listar')).json.archivos;
        const listaBea = (await bea.get('/api/importacion/listar')).json.archivos;
        expect(listaAna.map(a => a.nombre)).toEqual(['extracto_ana.csv']);
        expect(listaBea).toEqual([]);

        const id = encodeURIComponent(listaAna[0].id);
        expect((await bea.get(`/api/importacion/contenido/${id}`)).status).toBe(404);
        const contenido = (await ana.get(`/api/importacion/contenido/${id}`)).json;
        expect(Buffer.from(contenido.contenido, 'base64').toString()).toBe('fecha;importe\n');
        expect(contenido.nombre).toBe('extracto_ana.csv');
    });

    test('sin sesión → 401', async () => {
        expect((await navegador().get('/api/importacion/listar')).status).toBe(401);
    });
});

describe('nombres e ids del cliente (SEG-16)', () => {
    test('un nombre con ruta se guarda dentro de la carpeta del usuario', async () => {
        const nav = await entrar('Cris');
        const fuera = path.join(tmp, 'pwn.csv');
        const r = await nav.post('/api/importacion/guardar', { filename: '../../../pwn.csv', contenido: b64('x') });
        expect(r.status).toBe(200);
        expect(fs.existsSync(fuera)).toBe(false);
        expect(fs.readdirSync(getUserPaths('Cris').uploadsDir)).toEqual([r.json.filename]);
    });

    test('un id con ruta no borra ni lee fuera de la carpeta', async () => {
        const nav = await entrar('Dani');
        const victima = path.join(tmp, 'victima.csv');
        fs.writeFileSync(victima, 'no tocar');
        const id = encodeURIComponent('../../victima.csv');
        expect((await nav.del(`/api/importacion/eliminar/${id}`)).status).toBe(404);
        expect((await nav.get(`/api/importacion/contenido/${id}`)).status).toBe(404);
        expect(fs.existsSync(victima)).toBe(true);
    });

    test.each([
        ['extracto.exe'],
        ['..'],
        ['.csv'],
        ['']
    ])('nombre %j rechazado', (nombre) => {
        expect(() => nombreNuevo(nombre)).toThrow(expect.objectContaining({ status: 400 }));
    });

    test('nombres válidos se normalizan', () => {
        expect(nombreNuevo('C:\\Users\\x\\Mi extracto.CSV')).toBe('Mi_extracto.CSV');
        expect(nombreNuevo('año 2026 (1).xlsx')).toBe('año_2026_1.xlsx');
    });
});
