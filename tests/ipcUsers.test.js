/**
 * SEG-01/SEG-02 en Electron: los canales IPC de usuario aplican las mismas
 * reglas de PIN que la web y nunca devuelven el hash.
 */
jest.mock('electron');

const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dbe-ipcu-'));
process.env.USERS_ROOT = tmp;

const { registerIpcHandlers } = require('../src/ipc/ipcHandlers');
const db = require('../src/config/database');
const { readUserProfile } = require('../src/config/userManager');
const { _resetIntentos } = require('../src/services/userAuth');
const { __handlers } = require('electron');

const call = (name, payload) => __handlers.get(name)(null, payload);

beforeAll(() => registerIpcHandlers());
beforeEach(() => _resetIntentos());
afterAll(async () => {
    await db.__setDbPath(':memory:');
    fs.rmSync(tmp, { recursive: true, force: true });
});

test('set-current-user comprueba el PIN y no devuelve rutas', async () => {
    await call('create-user', { name: 'Ipc' });
    await call('set-user-pin', { name: 'Ipc', pin: '1234' });
    await expect(call('set-current-user', { name: 'Ipc', pin: '9999' })).rejects.toMatchObject({ code: 'PIN_INVALID' });
    await expect(call('set-current-user', { name: 'Ipc' })).rejects.toMatchObject({ code: 'PIN_INVALID' });
    await expect(call('set-current-user', { name: 'Ipc', pin: '1234' })).resolves.toEqual({ success: true, name: 'Ipc' });
});

test('get-user-profile no expone el hash del PIN', async () => {
    const r = await call('get-user-profile', { name: 'Ipc' });
    expect(r.profile).toEqual({ icon: null, hasPin: true });
    expect(readUserProfile('Ipc').pinHash).toMatch(/^scrypt\$/);
});

test('quitar o cambiar el PIN exige el actual', async () => {
    await expect(call('remove-user-pin', { name: 'Ipc' })).rejects.toMatchObject({ status: 403 });
    await expect(call('set-user-pin', { name: 'Ipc', pin: '0000' })).rejects.toMatchObject({ status: 403 });
    await expect(call('remove-user-pin', { name: 'Ipc', currentPin: '1234' })).resolves.toEqual({ success: true });
    expect((await call('get-user-profile', { name: 'Ipc' })).profile.hasPin).toBe(false);
});

test('verify-user-pin aplica el límite de intentos', async () => {
    await call('set-user-pin', { name: 'Ipc', pin: '4321' });
    for (let i = 0; i < 5; i++) {
        expect(await call('verify-user-pin', { name: 'Ipc', pin: '0000' })).toEqual({ success: false });
    }
    await expect(call('verify-user-pin', { name: 'Ipc', pin: '4321' })).rejects.toMatchObject({ code: 'PIN_LOCKED' });
});
