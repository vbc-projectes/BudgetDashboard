/**
 * IPC (Electron): registra los canales de cada dominio en src/ipc/canales/.
 * Cada módulo es un adaptador fino de los mismos servicios que usa la web
 * (src/routes/); tests/ipcCanales.test.js comprueba que casan con preload.js.
 */
'use strict';

const { ipcMain } = require('electron');
const logger = require('../utils/logger');
const { getActiveUser, setActiveUser } = require('./usuarioActivo');

const MODULOS = ['app', 'usuarios', 'movimientos', 'ahorro', 'bolsa', 'dashboard'];

function registerIpcHandlers() {
    // Registra el canal y deja en el log cada error con su nombre. Electron
    // reenvía igualmente el rechazo al renderer.
    const handle = (channel, fn) => ipcMain.handle(channel, async (...args) => {
        try {
            return await fn(...args);
        } catch (err) {
            logger.error(`IPC [${channel}]:`, err.message ?? err);
            throw err;
        }
    });

    const contexto = { handle, getActiveUser, setActiveUser };
    for (const nombre of MODULOS) require(`./canales/${nombre}`)(contexto);

    logger.info('IPC handlers registered');
}

module.exports = { registerIpcHandlers };
