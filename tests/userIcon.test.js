/**
 * SEG-03: el icono de perfil acababa en innerHTML sin escapar (XSS almacenado
 * en la pantalla de selección de usuario).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { JSDOM } = require('jsdom');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dbe-icon-'));
process.env.USERS_ROOT = tmp;
const { setUserIcon, readUserProfile } = require('../src/config/userManager');
const { normalizeUserIcon } = require('../src/utils/validation');
const { errorHandler } = require('../src/middleware');

afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const XSS = '<img src=x onerror="alert(1)">';

describe('servidor: normalizeUserIcon / setUserIcon', () => {
    test.each(['🐱', '🧑‍🚀', '👍🏽', 'fa-user-astronaut'])('acepta %s', (icon) => {
        expect(normalizeUserIcon(` ${icon} `)).toBe(icon);
    });

    test.each([XSS, 'fa-user" onmouseover="x', 'hola', '', '🐱<b>'])('rechaza %j con 400', (icon) => {
        expect(() => normalizeUserIcon(icon)).toThrow(expect.objectContaining({ status: 400 }));
    });

    test('no guarda un icono inválido', () => {
        setUserIcon('ana', '🦊');
        expect(() => setUserIcon('ana', XSS)).toThrow();
        expect(readUserProfile('ana').icon).toBe('🦊');
    });

    test('errorHandler respeta err.status', () => {
        const res = { headersSent: false, status: jest.fn().mockReturnThis(), json: jest.fn() };
        let err;
        try { normalizeUserIcon(XSS); } catch (e) { err = e; }
        errorHandler(err, { method: 'POST', path: '/users/icon' }, res, jest.fn());
        expect(res.status).toHaveBeenCalledWith(400);
    });
});

describe('cliente: _renderAvatarInner', () => {
    function cargar() {
        const dom = new JSDOM('<!DOCTYPE html><body></body>', { runScripts: 'outside-only', url: 'http://localhost/' });
        const w = dom.window;
        w.eval(fs.readFileSync(path.join(__dirname, '../public/js/tabModules/utils/textUtils.js'), 'utf8'));
        w.eval(fs.readFileSync(path.join(__dirname, '../public/js/main/users-window.js'), 'utf8'));
        return w;
    }

    test('un icono ya guardado con HTML se muestra como texto', () => {
        const w = cargar();
        const div = w.document.createElement('div');
        div.innerHTML = w._renderAvatarInner(XSS, '1rem');
        expect(div.querySelector('img')).toBeNull();
        expect(div.textContent).toBe(XSS);
    });

    test('una clase fa-* con comillas no rompe el atributo', () => {
        const w = cargar();
        const div = w.document.createElement('div');
        div.innerHTML = w._renderAvatarInner('fa-x" onmouseover="alert(1)', '1rem');
        expect(div.querySelector('[onmouseover]')).toBeNull();
    });

    test('emoji e icono fa legítimos siguen funcionando', () => {
        const w = cargar();
        const div = w.document.createElement('div');
        div.innerHTML = w._renderAvatarInner('🐱', '1rem');
        expect(div.textContent).toBe('🐱');
        div.innerHTML = w._renderAvatarInner('fa-user', '1rem');
        expect(div.querySelector('i.fas.fa-user')).not.toBeNull();
    });
});
