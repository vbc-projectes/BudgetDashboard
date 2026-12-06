/**
 * ARQ-02 / TST-06: paridad entre los dos runtimes.
 *
 * La tabla de rutas de public/js/apiConfig.js (window.API.rutas) es el contrato
 * del frontend. Este test comprueba que:
 *  1. cada ruta de la tabla existe en Express con el mismo método y forma;
 *  2. cada ruta de la tabla llama a una función que preload.js expone;
 *  3. cada ruta de Express está en la tabla o en SOLO_WEB, con su motivo.
 * Así una ruta nueva en un runtime y no en el otro rompe la suite.
 */
jest.mock('electron');

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const electron = require('electron');

/** Rutas de Express que Electron no necesita, con el motivo. */
const SOLO_WEB = {
    'POST /users/logout': 'la sesión por cookie solo existe en web',
    'GET /users/has-pin': 'sin uso en el frontend (el perfil ya trae hasPin)',
    'GET /widget/summary': 'widget externo con token propio',
    'GET /api/health': 'salud del servidor detrás del proxy',
    'GET /push/vapid-public-key': 'notificaciones push del navegador (PWA)',
    'POST /push/subscribe': 'notificaciones push del navegador (PWA)',
    'POST /push/unsubscribe': 'notificaciones push del navegador (PWA)',
    'POST /push/test': 'notificaciones push del navegador (PWA)',
    'GET /push/status': 'notificaciones push del navegador (PWA)',
    'POST /import/impuesto_puntual': 'sin uso en el frontend; solo para clientes de la API web',
    'POST /bolsa/dividendos': 'sin uso en el frontend (los dividendos se sincronizan)',
    'PUT /bolsa/dividendos/:': 'sin uso en el frontend',
    'DELETE /bolsa/dividendos/:': 'sin uso en el frontend',
};

const forma = p => p.replace(/:[A-Za-z_]+/g, ':');

function rutasExpress() {
    const out = new Set();
    (function walk(stack) {
        for (const l of stack) {
            if (l.route) Object.keys(l.route.methods).forEach(m => out.add(`${m.toUpperCase()} ${forma(l.route.path)}`));
            else if (l.handle?.stack) walk(l.handle.stack);
        }
    })(require('../src/routes').stack);
    return out;
}

let window, expuestas, llamadas;
beforeAll(() => {
    let api;
    electron.contextBridge = { exposeInMainWorld: (_k, a) => { api = a; } };
    electron.ipcRenderer = { invoke: jest.fn(), on: jest.fn(), removeListener: jest.fn() };
    jest.isolateModules(() => require('../preload.js'));
    expuestas = new Set(Object.keys(api));

    // electronAPI que solo anota qué función se llama
    llamadas = [];
    window = new JSDOM('<!doctype html>', { runScripts: 'outside-only' }).window;
    window.console.debug = () => {};
    window.electronAPI = new Proxy({}, { get: (_t, k) => (...args) => { llamadas.push([k, args]); return Promise.resolve({}); } });
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/apiConfig.js'), 'utf8'));
});

const tabla = () => window.API.rutas.map(r => ({ ...r, clave: `${r.method} ${forma(r.path)}` }));

test('cada ruta de apiConfig existe en Express', () => {
    const express = rutasExpress();
    expect(tabla().filter(r => !express.has(r.clave)).map(r => r.clave)).toEqual([]);
});

test('cada ruta de Express está en apiConfig o en SOLO_WEB', () => {
    const enTabla = new Set(tabla().map(r => r.clave));
    const faltan = [...rutasExpress()].filter(k => !enTabla.has(k) && !SOLO_WEB[k]);
    expect(faltan).toEqual([]);
    // y SOLO_WEB no guarda rutas que ya no existen o que ya están en la tabla
    const express = rutasExpress();
    expect(Object.keys(SOLO_WEB).filter(k => !express.has(k) || enTabla.has(k))).toEqual([]);
});

test('cada ruta de apiConfig llama a una función de preload.js', async () => {
    const sinPreload = [];
    for (const r of tabla()) {
        llamadas.length = 0;
        const url = r.path.replace(/:[A-Za-z_]+/g, '7') + '?desde=2026-01&hasta=2026-02';
        const res = await window.fetch(url, { method: r.method, body: r.method === 'GET' ? undefined : '{}' });
        expect([r.clave, res.ok]).toEqual([r.clave, true]);
        expect([r.clave, llamadas.length]).toEqual([r.clave, 1]);
        if (!expuestas.has(llamadas[0][0])) sinPreload.push(`${r.clave} → ${llamadas[0][0]}`);
    }
    expect(sinPreload).toEqual([]);
});

test('una ruta desconocida no llega a IPC', async () => {
    llamadas.length = 0;
    const res = await window.fetch('/no/existe');
    expect(res.ok).toBe(false);
    expect(llamadas).toEqual([]);
});

test('ARQ-03: el frontend no llama a electronAPI salvo en apiConfig y los controles de ventana', () => {
    const raiz = path.join(__dirname, '../public');
    const ficheros = [];
    (function recorrer(d) {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const p = path.join(d, e.name);
            if (e.isDirectory()) { if (e.name !== 'libs') recorrer(p); } else if (e.name.endsWith('.js')) ficheros.push(p);
        }
    })(raiz);
    const directas = [];
    for (const f of ficheros) {
        if (f.endsWith('apiConfig.js')) continue;
        const usos = fs.readFileSync(f, 'utf8').match(/electronAPI\??\.\w+/g) || [];
        usos.filter(u => !/\.(platform|window\w+)$/.test(u)).forEach(u => directas.push(`${path.relative(raiz, f)}: ${u}`));
    }
    expect(directas).toEqual([]);
});
