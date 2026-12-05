/**
 * D2: tras repartir los canales IPC en módulos por dominio, preload.js y los
 * handlers registrados tienen que seguir casando uno a uno.
 */
jest.mock('electron');

const fs = require('fs');
const path = require('path');
const electron = require('electron');
const { registerIpcHandlers } = require('../src/ipc/ipcHandlers');

const preload = fs.readFileSync(path.join(__dirname, '../preload.js'), 'utf8');
const invocados = new Set([...preload.matchAll(/ipcRenderer\.invoke\(\s*'([^']+)'/g)].map(m => m[1]));

let registrados;
beforeAll(() => {
    const spy = jest.spyOn(electron.ipcMain, 'handle');
    registerIpcHandlers();
    registrados = spy.mock.calls.map(([canal]) => canal);
    spy.mockRestore();
});

test('cada canal que usa preload.js tiene handler', () => {
    const sinHandler = [...invocados].filter(c => !electron.__handlers.has(c));
    expect(sinHandler).toEqual([]);
});

test('no hay handlers que preload.js no exponga', () => {
    const huerfanos = [...electron.__handlers.keys()].filter(c => !invocados.has(c));
    expect(huerfanos).toEqual([]);
});

test('ningún canal se registra dos veces', () => {
    // ipcMain.handle real lanza si se repite; el mock lo sobrescribiría en silencio.
    const repetidos = registrados.filter((c, i) => registrados.indexOf(c) !== i);
    expect(repetidos).toEqual([]);
    expect(registrados.length).toBeGreaterThan(80);
});
