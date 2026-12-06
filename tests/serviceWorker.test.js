/**
 * REN-10/REN-11: service worker y carga de estilos.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const vm = require('vm');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const { version } = require('../package.json');

/** Ejecuta sw.js con un `self` simulado y devuelve sus manejadores y la caché. */
function cargarSw({ red }) {
    const handlers = {};
    const cache = new Map();
    const precacheadas = [];
    const abrir = async () => ({
        put: async (req, res) => { cache.set(typeof req === 'string' ? req : req.url, res); },
        add: async (url) => { precacheadas.push(url); }
    });
    const self = {
        location: { origin: 'https://app.test' },
        addEventListener: (tipo, fn) => { handlers[tipo] = fn; },
        clients: {},
        registration: {}
    };
    const caches = {
        open: abrir,
        match: async (req) => cache.get(typeof req === 'string' ? req : req.url),
        keys: async () => []
    };
    vm.runInNewContext(leer('public/sw.js'), { self, caches, fetch: red, URL, Promise, console });
    return { handlers, cache, self, precacheadas };
}

/** Lanza un evento fetch y devuelve la respuesta que da el SW (o undefined si no responde). */
async function pedir(handlers, url, mode = 'cors') {
    let respuesta;
    handlers.fetch({ request: { method: 'GET', url, mode }, respondWith: p => { respuesta = p; } });
    return respuesta && await respuesta;
}

const resp = (ok, cuerpo) => ({ ok, cuerpo, clone() { return this; } });
const tick = () => new Promise(r => setImmediate(r));

describe('service worker', () => {
    test('una navegación con error no sustituye al index.html cacheado', async () => {
        const { handlers, cache } = cargarSw({ red: async () => resp(false, 'error 500') });
        cache.set('/index.html', resp(true, 'shell bueno'));
        await pedir(handlers, 'https://app.test/', 'navigate');
        await tick();
        expect(cache.get('/index.html').cuerpo).toBe('shell bueno');
    });

    test('otra página (el libro de estilo) no se guarda como index.html', async () => {
        const { handlers, cache } = cargarSw({ red: async () => resp(true, 'libro') });
        cache.set('/index.html', resp(true, 'shell bueno'));
        expect(await pedir(handlers, 'https://app.test/libro/', 'navigate')).toBeUndefined();
        await tick();
        expect(cache.get('/index.html').cuerpo).toBe('shell bueno');
    });

    test('el JS propio va primero a la red (no mezcla versiones) y la caché es el respaldo sin conexión', async () => {
        let online = true;
        const { handlers, cache } = cargarSw({ red: async () => { if (!online) throw new Error('offline'); return resp(true, 'nuevo'); } });
        cache.set('https://app.test/main.js', resp(true, 'viejo'));

        expect((await pedir(handlers, 'https://app.test/main.js')).cuerpo).toBe('nuevo');
        await tick();
        online = false;
        expect((await pedir(handlers, 'https://app.test/main.js')).cuerpo).toBe('nuevo');
    });

    test('precachea las cuatro hojas de estilo', () => {
        const sw = leer('public/sw.js');
        for (const n of ['01-base', '02-dashboard', '03-modals-import', '04-layout-refinements']) {
            expect(sw).toContain(`'/styles/${n}.css'`);
        }
    });

    test('al pulsar la notificación, la ventana abierta va a la URL indicada', async () => {
        const { handlers, self } = cargarSw({ red: async () => resp(true, '') });
        const ventana = { url: 'https://app.test/', focus: async () => ventana, navigate: jest.fn(async () => ventana) };
        self.clients.matchAll = async () => [ventana];
        let espera;
        handlers.notificationclick({
            notification: { close() {}, data: { url: '/#gastos' } },
            waitUntil: p => { espera = p; }
        });
        await espera;
        expect(ventana.navigate).toHaveBeenCalledWith('https://app.test/#gastos');
    });
});

describe('versión móvil (public/movil/)', () => {
    /** Instala el SW y devuelve las URL que guarda en caché. */
    async function instalar() {
        const { handlers, precacheadas, self } = cargarSw({ red: async () => resp(true, '') });
        self.skipWaiting = async () => {};
        let espera;
        handlers.install({ waitUntil: p => { espera = p; } });
        await espera;
        return precacheadas;
    }

    test('precachea cada script y hoja de movil/index.html, para abrirla sin red', async () => {
        const html = leer('public/movil/index.html');
        const recursos = [...html.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)]
            .map(m => new URL(m[1], 'https://app.test/movil/index.html').pathname);
        expect(recursos.length).toBeGreaterThan(20);
        const precacheadas = await instalar();
        expect(precacheadas).toContain('/movil/index.html');
        expect(recursos.filter(r => !precacheadas.includes(r))).toEqual([]);
    });

    test('sin red, /movil/ abre su propia copia y no la de la app', async () => {
        const { handlers, cache } = cargarSw({ red: async () => { throw new Error('offline'); } });
        cache.set('/index.html', resp(true, 'app'));
        cache.set('/movil/index.html', resp(true, 'movil'));
        expect((await pedir(handlers, 'https://app.test/movil/', 'navigate')).cuerpo).toBe('movil');
        expect((await pedir(handlers, 'https://app.test/', 'navigate')).cuerpo).toBe('app');
    });

    test('con red, la página móvil se guarda en su copia', async () => {
        const { handlers, cache } = cargarSw({ red: async () => resp(true, 'movil nueva') });
        cache.set('/index.html', resp(true, 'app'));
        await pedir(handlers, 'https://app.test/movil/', 'navigate');
        await tick();
        expect(cache.get('/movil/index.html').cuerpo).toBe('movil nueva');
        expect(cache.get('/index.html').cuerpo).toBe('app');
    });
});

describe('servidor', () => {
    let server;
    beforeAll(async () => {
        server = require('../src/app').createApp().listen(0);
        await new Promise(r => server.once('listening', r));
    });
    afterAll(() => new Promise(r => server.close(r)));

    test('/sw.js lleva la versión de package.json y no se cachea en HTTP', async () => {
        const { status, headers, body } = await new Promise((resolve, reject) => {
            http.get(`http://127.0.0.1:${server.address().port}/sw.js`, (res) => {
                let body = '';
                res.on('data', d => { body += d; });
                res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
            }).on('error', reject);
        });
        expect(status).toBe(200);
        expect(headers['content-type']).toMatch(/javascript/);
        expect(headers['cache-control']).toBe('no-cache');
        expect(body).toContain(`const CACHE_VERSION = '${version}';`);
        expect(body).not.toContain('__APP_VERSION__');
    });
});

test('index.html enlaza cada hoja de styles/ sin @import intermedio, y el service worker las guarda todas', () => {
    const html = leer('public/index.html');
    expect(html).not.toContain('href="style.css"');
    const enlazadas = [...html.matchAll(/<link rel="stylesheet" href="styles\/([\w-]+\.css)">/g)].map(m => m[1]);
    const enDisco = fs.readdirSync(path.join(__dirname, '..', 'public', 'styles')).filter(f => f.endsWith('.css')).sort();
    // En orden: los tokens (00) primero, y ninguna hoja huérfana
    expect(enlazadas).toEqual(enDisco);
    const sw = leer('public/sw.js');
    for (const hoja of enDisco) expect(sw).toContain(`'/styles/${hoja}'`);
});
