/**
 * ARQ-01 (D1): SettingsService, usado por la ruta web y por el canal IPC.
 */
const { runMigrations } = require('../src/database/migrationRunner');
const SettingsService = require('../src/services/SettingsService');

const service = new SettingsService();

beforeAll(() => runMigrations());

test('clave inexistente → value null', async () => {
    await expect(service.get('no-existe')).resolves.toEqual({ key: 'no-existe', value: null });
});

test('set guarda como texto y sobrescribe', async () => {
    await expect(service.set('meta', 1500)).resolves.toEqual({ success: true });
    expect(await service.get('meta')).toEqual({ key: 'meta', value: '1500' });
    await service.set('meta', '');
    expect((await service.get('meta')).value).toBe('');
});

test('sin value → 400', async () => {
    await expect(service.set('meta', undefined)).rejects.toMatchObject({ status: 400, message: 'value es requerido' });
});
