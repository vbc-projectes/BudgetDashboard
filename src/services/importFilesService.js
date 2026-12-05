/**
 * Archivos de extractos guardados por el usuario (pestaña Importación).
 *
 * Lo usan las rutas web y los canales IPC: la carpeta sale siempre del usuario
 * que se pasa (el de la sesión en web, el activo en Electron) y ningún nombre
 * que llega del cliente puede salir de ella.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { ensureUserFolders } = require('../config/userManager');
const { httpError } = require('../utils/validation');

const EXTENSIONES = ['.csv', '.xls', '.xlsx', '.txt'];
const MAX_BYTES = 10 * 1024 * 1024;

function uploadsDir(user) {
    if (!user) throw httpError(401, 'Usuario no seleccionado', 'AUTH_REQUIRED');
    const dir = ensureUserFolders(user).uploadsDir;
    fs.mkdirSync(dir, { recursive: true });
    return dir;
}

/** Nombre para un archivo nuevo: sin rutas ni caracteres raros y con extensión admitida. */
function nombreNuevo(nombre) {
    const base = path.basename(String(nombre || '').replace(/\\/g, '/'))
        .replace(/\s+/g, '_')
        .replace(/[^\p{L}\p{N}._-]/gu, '');
    if (!base || base.startsWith('.') || !EXTENSIONES.includes(path.extname(base).toLowerCase())) {
        throw httpError(400, 'Nombre de archivo no válido');
    }
    return base;
}

/** Ruta de un archivo ya guardado; 404 si no existe. */
function rutaExistente(user, id) {
    const nombre = path.basename(String(id || '').replace(/\\/g, '/'));
    if (!nombre || nombre === '.' || nombre === '..') throw httpError(400, 'Identificador no válido');
    const ruta = path.join(uploadsDir(user), nombre);
    if (!fs.existsSync(ruta)) throw httpError(404, 'Archivo no encontrado');
    return { nombre, ruta };
}

/** "1712345678901_extracto.csv" → { nombre: "extracto.csv", ms: 1712345678901 } */
function separarTimestamp(archivo) {
    const m = /^(\d{13})_(.+)$/.exec(archivo);
    return m ? { nombre: m[2], ms: Number(m[1]) } : { nombre: archivo, ms: null };
}

function listar(user) {
    const dir = uploadsDir(user);
    const archivos = fs.readdirSync(dir).map(archivo => {
        const stats = fs.statSync(path.join(dir, archivo));
        const { nombre, ms } = separarTimestamp(archivo);
        return {
            id: archivo,
            nombre,
            archivo,
            fechaGuardado: (ms !== null ? new Date(ms) : stats.mtime).toISOString(),
            tamaño: stats.size,
            tipo: path.extname(archivo).toLowerCase()
        };
    }).sort((a, b) => new Date(b.fechaGuardado) - new Date(a.fechaGuardado));
    return { success: true, archivos };
}

function contenido(user, id) {
    const { nombre, ruta } = rutaExistente(user, id);
    return {
        success: true,
        nombre: separarTimestamp(nombre).nombre,
        contenido: fs.readFileSync(ruta, 'base64')
    };
}

function eliminar(user, id) {
    fs.unlinkSync(rutaExistente(user, id).ruta);
    return { success: true };
}

/** @param {{filename: string, contenido: string}} datos contenido en base64 */
function guardar(user, datos) {
    const { filename, contenido: base64 } = datos || {};
    if (!filename || !base64 || typeof base64 !== 'string') {
        throw httpError(400, 'Filename y contenido son requeridos');
    }
    const buffer = Buffer.from(base64, 'base64');
    if (buffer.length > MAX_BYTES) throw httpError(413, 'Archivo demasiado grande');
    const archivo = `${Date.now()}_${nombreNuevo(filename)}`;
    fs.writeFileSync(path.join(uploadsDir(user), archivo), buffer);
    return { success: true, message: 'Archivo guardado correctamente', filename: archivo };
}

module.exports = { listar, contenido, eliminar, guardar, nombreNuevo, MAX_BYTES };
