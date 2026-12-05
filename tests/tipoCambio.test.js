/**
 * CAL-05: tipos de cambio con caché por par, timeout y respaldo del último valor.
 */
process.env.LOG_LEVEL = 'silent';

const originalFetch = global.fetch;
let service;

beforeEach(() => {
    jest.resetModules();
    jest.doMock('yahoo-finance2', () => ({ default: class {} }));
    service = require('../src/services/yahooFinanceService');
});

afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
});

const responde = rates => ({ ok: true, json: async () => ({ rates }) });

test('cachea cada par por separado (no solo USD→EUR)', async () => {
    global.fetch = jest.fn(async (url) => (url.endsWith('/GBP') ? responde({ EUR: 1.2 }) : responde({ EUR: 0.9 })));

    expect(await service.obtenerTasaCambio('GBP', 'EUR')).toBe(1.2);
    expect(await service.obtenerTasaCambio('USD', 'EUR')).toBe(0.9);
    expect(await service.obtenerTasaCambio('GBP', 'EUR')).toBe(1.2);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch.mock.calls[0][1].signal).toBeDefined(); // con timeout
});

test('si la descarga falla usa el último valor conocido del par', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    global.fetch = jest.fn(async () => responde({ EUR: 1.2 }));
    expect(await service.obtenerTasaCambio('GBP', 'EUR')).toBe(1.2);

    jest.advanceTimersByTime(2 * 60 * 60 * 1000); // caducado
    global.fetch = jest.fn(async () => { throw new Error('sin red'); });
    expect(await service.obtenerTasaCambio('GBP', 'EUR')).toBe(1.2);
});

test('sin ningún valor: null salvo USD→EUR, que usa el respaldo', async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }));
    expect(await service.obtenerTasaCambio('JPY', 'EUR')).toBeNull();
    expect(await service.obtenerTasaCambio('USD', 'EUR')).toBe(0.92);
    expect(await service.obtenerTasaCambio('EUR', 'EUR')).toBe(1);
});
