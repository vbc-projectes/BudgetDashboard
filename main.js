const { app: electronApp, BrowserWindow, Menu } = require('electron');
const path = require('path');
const { prepararDatosEscritorio } = require('./src/config/datosEscritorio');

// BUG-27: la app instalada guarda los datos en userData (escribible y estable
// entre actualizaciones), no en el directorio de trabajo. Antes de cargar
// cualquier módulo que lea la configuración. En desarrollo (npm start) se sigue
// usando usuarios/ del repositorio, como en modo web.
if (electronApp.isPackaged) {
    const { usersRoot, migradoDesde } = prepararDatosEscritorio(electronApp.getPath('userData'), {
        ubicacionesAntiguas: [
            path.join(process.cwd(), 'usuarios'),
            path.join(path.dirname(process.execPath), 'usuarios')
        ]
    });
    console.log(`📁 Datos en ${usersRoot}${migradoDesde ? ` (copiados desde ${migradoDesde})` : ''}`);
}

const { registerIpcHandlers } = require('./src/ipc/ipcHandlers');

let mainWindow;

async function startApp() {
    try {
        console.log('🚀 Iniciando aplicación...');

        // Registrar handlers IPC
        registerIpcHandlers();

        // Crear ventana principal
        // Icono de la ventana / barra de tareas (CAL-12: la carpeta assets/ no existía).
        // El de los instaladores lo genera electron-builder desde el mismo PNG (build.icon).
        const iconPath = path.join(__dirname, 'public', 'icons', 'icon-512.png');

        mainWindow = new BrowserWindow({
            width: 1200,
            height: 800,
            icon: iconPath,
            titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
            titleBarOverlay: false,
            autoHideMenuBar: electronApp.isPackaged,
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                preload: path.join(__dirname, 'preload.js'),
                devTools: !electronApp.isPackaged
            }
        });

        // En build ocultamos la barra superior (File, View, etc.).
        if (electronApp.isPackaged) {
            Menu.setApplicationMenu(null);
            mainWindow.setMenuBarVisibility(false);
        }

        // Cargar el archivo HTML directamente
        mainWindow.loadFile(path.join(__dirname, 'public', 'index.html'));

        mainWindow.on('maximize', () => {
            if (mainWindow?.webContents && !mainWindow.webContents.isDestroyed()) {
                mainWindow.webContents.send('window-maximized-changed', true);
            }
        });

        mainWindow.on('unmaximize', () => {
            if (mainWindow?.webContents && !mainWindow.webContents.isDestroyed()) {
                mainWindow.webContents.send('window-maximized-changed', false);
            }
        });

        mainWindow.on('closed', () => {
            mainWindow = null;
        });

        console.log('✅ Aplicación iniciada correctamente');

    } catch (err) {
        console.error('❌ Error iniciando la app:', err);
        electronApp.quit();
    }
}

// Eventos de Electron
electronApp.on('ready', startApp);

electronApp.on('window-all-closed', () => {
    if (process.platform !== 'darwin') electronApp.quit();
});

electronApp.on('activate', () => {
    if (!mainWindow) startApp();
});
