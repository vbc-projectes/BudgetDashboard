/**
 * BUG-27: en la app de escritorio los datos viven en userData y los de la
 * ubicación antigua (directorio de trabajo / carpeta de instalación) se copian.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { prepararDatosEscritorio, NOTA } = require('../src/config/datosEscritorio');

let tmp;
beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dbe-escritorio-')); });
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

function crearUsuario(raiz, nombre, contenido = 'bd') {
    fs.mkdirSync(path.join(raiz, nombre, 'finanzas'), { recursive: true });
    fs.writeFileSync(path.join(raiz, nombre, 'finanzas', 'finanzas.db'), contenido);
}

test('sin datos antiguos: USERS_ROOT y DB_PATH en userData', () => {
    const env = {};
    const r = prepararDatosEscritorio(path.join(tmp, 'userData'), { ubicacionesAntiguas: [path.join(tmp, 'nada')], env });
    expect(env.USERS_ROOT).toBe(path.join(tmp, 'userData', 'usuarios'));
    expect(env.DB_PATH).toBe(path.join(tmp, 'userData', 'finanzas.db'));
    expect(r.migradoDesde).toBeNull();
});

test('copia la carpeta antigua una vez y deja una nota en el original', () => {
    const antigua = path.join(tmp, 'instalacion', 'usuarios');
    crearUsuario(antigua, 'Ana', 'datos de Ana');
    fs.writeFileSync(path.join(antigua, '.current_user.json'), '{"name":"Ana"}');
    const userData = path.join(tmp, 'userData');

    const r = prepararDatosEscritorio(userData, { ubicacionesAntiguas: [path.join(tmp, 'vacia'), antigua], env: {} });
    expect(r.migradoDesde).toBe(antigua);
    expect(fs.readFileSync(path.join(userData, 'usuarios', 'Ana', 'finanzas', 'finanzas.db'), 'utf8')).toBe('datos de Ana');
    expect(fs.existsSync(path.join(userData, 'usuarios', '.current_user.json'))).toBe(true);
    expect(fs.existsSync(path.join(antigua, 'Ana', 'finanzas', 'finanzas.db'))).toBe(true); // no se borra
    expect(fs.readFileSync(path.join(antigua, NOTA), 'utf8')).toContain(path.join(userData, 'usuarios'));

    // Segunda ejecución: ya hay datos en userData, no se vuelve a copiar encima.
    fs.writeFileSync(path.join(userData, 'usuarios', 'Ana', 'finanzas', 'finanzas.db'), 'datos nuevos');
    const r2 = prepararDatosEscritorio(userData, { ubicacionesAntiguas: [antigua], env: {} });
    expect(r2.migradoDesde).toBeNull();
    expect(fs.readFileSync(path.join(userData, 'usuarios', 'Ana', 'finanzas', 'finanzas.db'), 'utf8')).toBe('datos nuevos');
});

test('un USERS_ROOT configurado a mano se respeta', () => {
    const env = { USERS_ROOT: path.join(tmp, 'mios') };
    crearUsuario(path.join(tmp, 'antigua'), 'Ana');
    const r = prepararDatosEscritorio(path.join(tmp, 'userData'), { ubicacionesAntiguas: [path.join(tmp, 'antigua')], env });
    expect(r.usersRoot).toBe(path.join(tmp, 'mios'));
    expect(env.USERS_ROOT).toBe(path.join(tmp, 'mios'));
    expect(fs.existsSync(path.join(tmp, 'userData'))).toBe(false);
});
