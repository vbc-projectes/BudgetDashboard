'use strict';
/**
 * Carpeta de datos de la app de escritorio (BUG-27).
 *
 * Antes, `usuarios/` y `finanzas.db` se resolvían contra el directorio de
 * trabajo: en Windows era la carpeta de instalación (una actualización la
 * borraba y había que copiar `usuarios/` a mano) y en macOS suele ser `/`, donde
 * no se puede escribir. Ahora viven en `app.getPath('userData')`.
 *
 * La primera vez, si hay datos en la ubicación antigua, se copian (no se mueven:
 * el original queda como copia de seguridad, con una nota de dónde están ahora).
 *
 * Debe llamarse antes de cargar cualquier módulo que lea src/config/config.js.
 */
const fs = require('fs');
const path = require('path');

const NOTA = 'DATOS-MOVIDOS.txt';

/** ¿Hay datos de la app en `dir`? (algún usuario o el último usuario elegido) */
function tieneDatos(dir) {
    try {
        if (fs.existsSync(path.join(dir, '.current_user.json'))) return true;
        return fs.readdirSync(dir, { withFileTypes: true })
            .some(e => e.isDirectory() && fs.existsSync(path.join(dir, e.name, 'finanzas', 'finanzas.db')));
    } catch (_) {
        return false; // no existe o no se puede leer
    }
}

/**
 * Fija USERS_ROOT y DB_PATH bajo `userDataDir` y migra los datos antiguos.
 * @param {string} userDataDir  app.getPath('userData')
 * @param {object} [opciones]
 * @param {string[]} [opciones.ubicacionesAntiguas]  carpetas `usuarios/` de versiones anteriores
 * @param {object} [opciones.env]  entorno a modificar (process.env)
 * @returns {{ usersRoot: string, migradoDesde: string|null }}
 */
function prepararDatosEscritorio(userDataDir, { ubicacionesAntiguas = [], env = process.env } = {}) {
    // Configurado a mano: se respeta tal cual.
    if (env.USERS_ROOT) return { usersRoot: path.resolve(env.USERS_ROOT), migradoDesde: null };

    const usersRoot = path.join(userDataDir, 'usuarios');
    let migradoDesde = null;

    if (!tieneDatos(usersRoot)) {
        const origen = ubicacionesAntiguas
            .map(dir => path.resolve(dir))
            .find(dir => dir !== usersRoot && tieneDatos(dir));
        if (origen) {
            fs.mkdirSync(userDataDir, { recursive: true });
            fs.cpSync(origen, usersRoot, { recursive: true, errorOnExist: false, force: false });
            try {
                fs.writeFileSync(path.join(origen, NOTA),
                    `Los datos de DashboardEconomic se copiaron a:\n${usersRoot}\n\n` +
                    'Esta carpeta ya no se usa; se conserva como copia de seguridad.\n', 'utf8');
            } catch (_) { /* carpeta de solo lectura: la copia ya está hecha */ }
            migradoDesde = origen;
        }
    }

    env.USERS_ROOT = usersRoot;
    if (!env.DB_PATH) env.DB_PATH = path.join(userDataDir, 'finanzas.db');
    return { usersRoot, migradoDesde };
}

module.exports = { prepararDatosEscritorio, tieneDatos, NOTA };
