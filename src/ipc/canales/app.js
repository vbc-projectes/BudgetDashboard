'use strict';
/**
 * Canales propios de Electron: versión, controles de ventana y copia de la BD.
 */
const fs = require('fs');
const { BrowserWindow, dialog } = require('electron');
const db = require('../../config/database');
const { fechaLocal } = require('../../utils/dates');

module.exports = function registrar({ handle }) {
    // Igual que GET /api/version (BUG-10).
    handle('get-app-version', async () => ({ version: require('../../../package.json').version }));

    const ventana = event => BrowserWindow.fromWebContents(event.sender);

    handle('window-minimize', async (event) => {
        const win = ventana(event);
        if (!win) return { success: false };
        win.minimize();
        return { success: true };
    });

    handle('window-maximize-toggle', async (event) => {
        const win = ventana(event);
        if (!win) return { success: false, isMaximized: false };
        if (win.isMaximized()) win.unmaximize();
        else win.maximize();
        return { success: true, isMaximized: win.isMaximized() };
    });

    handle('window-close', async (event) => {
        const win = ventana(event);
        if (!win) return { success: false };
        win.close();
        return { success: true };
    });

    handle('window-is-maximized', async (event) => {
        const win = ventana(event);
        return { isMaximized: !!win && win.isMaximized() };
    });

    handle('backup-download', async (event) => {
        const dbPath = db.__getDbPath();
        if (!dbPath || dbPath === ':memory:') throw new Error('Backup no disponible para DB en memoria');
        const { canceled, filePath: destPath } = await dialog.showSaveDialog(ventana(event), {
            title: 'Guardar copia de seguridad',
            defaultPath: `finanzas_backup_${fechaLocal()}.db`,
            filters: [{ name: 'SQLite Database', extensions: ['db'] }]
        });
        if (canceled || !destPath) return { success: false, canceled: true };
        fs.copyFileSync(dbPath, destPath);
        return { success: true, path: destPath };
    });
};
