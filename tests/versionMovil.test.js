/**
 * Versión móvil: cuándo salta la web a public/movil/ (js/versionMovil.js) y
 * la cola de altas sin red (public/movil/movil.cola.js).
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

describe('VersionMovil', () => {
    /** Ejecuta versionMovil.js en una ventana simulada. */
    function cargar({ tactil = true, ancho = 390, alto = 844, preferencia = null, electron = false, saltar = false, search = '' } = {}) {
        const guardado = new Map(preferencia ? [['dbe.version', preferencia]] : []);
        const ventana = {
            matchMedia: q => ({ matches: q === '(pointer: coarse)' && tactil }),
            screen: { width: ancho, height: alto },
            localStorage: { getItem: k => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, v) },
            document: { currentScript: { hasAttribute: a => a === 'data-saltar' && saltar } },
            location: { search, replace: jest.fn() }
        };
        if (electron) ventana.electronAPI = {};
        vm.runInNewContext(leer('public/js/versionMovil.js'), { window: ventana });
        return ventana;
    }

    test('un móvil táctil va a la versión móvil; una tableta, un portátil táctil o un PC no', () => {
        expect(cargar().VersionMovil.debeIrAMovil()).toBe(true);
        expect(cargar({ ancho: 844, alto: 390 }).VersionMovil.debeIrAMovil()).toBe(true); // apaisado
        expect(cargar({ ancho: 820, alto: 1180 }).VersionMovil.debeIrAMovil()).toBe(false);
        expect(cargar({ tactil: false, ancho: 500 }).VersionMovil.debeIrAMovil()).toBe(false);
    });

    test('elegir la versión completa en el dispositivo evita el salto; Electron no salta nunca', () => {
        expect(cargar({ preferencia: 'completa' }).VersionMovil.debeIrAMovil()).toBe(false);
        expect(cargar({ preferencia: 'movil' }).VersionMovil.debeIrAMovil()).toBe(true);
        expect(cargar({ electron: true }).VersionMovil.debeIrAMovil()).toBe(false);

        const ventana = cargar();
        ventana.VersionMovil.preferir('completa');
        expect(ventana.VersionMovil.debeIrAMovil()).toBe(false);
    });

    test('solo index.html (data-saltar) redirige, y conserva la consulta (?alta=gasto)', () => {
        expect(cargar({ saltar: true, search: '?alta=gasto' }).location.replace).toHaveBeenCalledWith('movil/?alta=gasto');
        expect(cargar({ saltar: false }).location.replace).not.toHaveBeenCalled();
        expect(cargar({ saltar: true, preferencia: 'completa' }).location.replace).not.toHaveBeenCalled();
        expect(cargar({ saltar: true, tactil: false }).location.replace).not.toHaveBeenCalled();
    });
});

describe('ColaMovil', () => {
    const json = (status, cuerpo = {}) => ({ ok: status < 400, status, json: async () => cuerpo });

    /** Ventana con UserStorage y la cola; `respuestas` decide cada POST por su URL. */
    function ventana(respuestas) {
        const { window } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'http://localhost/movil/' });
        window.fetch = jest.fn(async (url, opciones) => respuestas(url, JSON.parse(opciones.body)));
        // Un solo eval: activeUser y UserStorage son let/const de nivel superior.
        window.eval(['let activeUser = "ana";', leer('public/js/userStorage.js'), leer('public/movil/movil.cola.js'),
            'window.cambiarUsuario = n => { activeUser = n; };'].join('\n;\n'));
        return window;
    }
    const sinRed = () => { throw new TypeError('Failed to fetch'); };

    test('con red envía el alta; un rechazo del servidor llega como error con su mensaje', async () => {
        const w = ventana(url => (url.includes('mal') ? json(400, { error: 'monto inválido' }) : json(200, { id: 1 })));
        expect(await w.ColaMovil.enviar('/add/gasto_real', { monto: 5 })).toBe('enviado');
        await expect(w.ColaMovil.enviar('/add/mal', { monto: -1 })).rejects.toThrow('monto inválido');
        expect(w.ColaMovil.pendientes()).toEqual([]);
    });

    test('sin red guarda el alta en el dispositivo, solo para ese usuario', async () => {
        const w = ventana(sinRed);
        expect(await w.ColaMovil.enviar('/add/gasto_puntual', { monto: 12.5 })).toBe('en-cola');
        Object.defineProperty(w.navigator, 'onLine', { get: () => false });
        expect(await w.ColaMovil.enviar('/add/ingreso_real', { monto: 40 })).toBe('en-cola');
        expect(w.fetch).toHaveBeenCalledTimes(1); // sabiendo que no hay red, ni lo intenta

        const pendientes = w.ColaMovil.pendientes();
        expect(pendientes.map(p => [p.url, p.cuerpo.monto])).toEqual([['/add/gasto_puntual', 12.5], ['/add/ingreso_real', 40]]);
        expect(new Set(pendientes.map(p => p.id)).size).toBe(2);

        w.cambiarUsuario('bea');
        expect(w.ColaMovil.pendientes()).toEqual([]);
    });

    test('vaciar envía en orden, descarta lo que el servidor rechaza y para si no hay sesión o servidor', async () => {
        let modo = 'sin-red';
        const w = ventana((url, cuerpo) => {
            if (modo === 'sin-red') sinRed();
            if (modo === '401') return json(401);
            if (modo === '503') return json(503);
            return cuerpo.monto < 0 ? json(400, { error: 'monto inválido' }) : json(200);
        });
        for (const monto of [1, -2, 3]) await w.ColaMovil.enviar('/add/gasto_puntual', { monto });

        expect(await w.ColaMovil.vaciar()).toEqual({ enviados: 0, rechazados: [], quedan: 3 });
        modo = '401';
        expect((await w.ColaMovil.vaciar()).quedan).toBe(3);
        modo = '503';
        expect((await w.ColaMovil.vaciar()).quedan).toBe(3);

        modo = 'ok';
        w.fetch.mockClear();
        const resultado = await w.ColaMovil.vaciar();
        expect(w.fetch.mock.calls.map(([, o]) => JSON.parse(o.body).monto)).toEqual([1, -2, 3]);
        expect(resultado.enviados).toBe(2);
        expect(resultado.quedan).toBe(0);
        expect(resultado.rechazados.map(r => [r.pendiente.cuerpo.monto, r.error.message])).toEqual([[-2, 'monto inválido']]);
    });

    test('dos vaciar a la vez no envían dos veces; quitar borra una pendiente antes de enviarla', async () => {
        let red = false;
        const w = ventana(() => (red ? json(200) : sinRed()));
        await w.ColaMovil.enviar('/add/gasto_puntual', { monto: 1 });
        await w.ColaMovil.enviar('/add/gasto_puntual', { monto: 2 });
        w.ColaMovil.quitar(w.ColaMovil.pendientes()[0].id);
        expect(w.ColaMovil.pendientes().map(p => p.cuerpo.monto)).toEqual([2]);

        red = true;
        w.fetch.mockClear();
        const [a, b] = await Promise.all([w.ColaMovil.vaciar(), w.ColaMovil.vaciar()]);
        expect(a).toBe(b);
        expect(w.fetch).toHaveBeenCalledTimes(1);
        expect(w.ColaMovil.pendientes()).toEqual([]);
    });
});
