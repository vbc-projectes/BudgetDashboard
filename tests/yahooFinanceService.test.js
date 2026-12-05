describe('yahooFinanceService', () => {
    const originalFetch = global.fetch;

    afterEach(() => {
        jest.useRealTimers();
        global.fetch = originalFetch;
        jest.resetModules();
        jest.clearAllMocks();
    });

    test('getAssetPrice returns EUR price when quote is EUR', async () => {
        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn().mockResolvedValue({ regularMarketPrice: 12.5, currency: 'EUR' })
            }))
        }));

        const { getAssetPrice } = require('../src/services/yahooFinanceService');
        const result = await getAssetPrice('TEST.MI');

        expect(result.currentPrice).toBe(12.5);
        expect(result.currency).toBe('EUR');
    });

    test('getAssetPrice converts USD to EUR using exchange rate', async () => {
        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn().mockResolvedValue({ regularMarketPrice: 10, currency: 'USD' })
            }))
        }));

        global.fetch = jest.fn().mockResolvedValue({
            json: () => Promise.resolve({ rates: { EUR: 0.5 } })
        });

        const { getAssetPrice } = require('../src/services/yahooFinanceService');
        const result = await getAssetPrice('TEST');

        expect(result.currentPrice).toBe(5);
        expect(result.currency).toBe('EUR');
    });

    test('getAssetPrice resolves broker alias ticker', async () => {
        // Bloquear fetch directo a Yahoo para que use el mock de yahoo-finance2
        global.fetch = jest.fn().mockResolvedValue({ ok: false });

        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn(async (symbol) => {
                    if (symbol === '3CP') {
                        return { regularMarketPrice: null, currency: null };
                    }
                    if (symbol === '3CP.F') {
                        return { regularMarketPrice: 3.6, currency: 'EUR' };
                    }
                    throw new Error('symbol not found');
                })
            }))
        }));

        const { getAssetPrice } = require('../src/services/yahooFinanceService');
        const result = await getAssetPrice('3CP');

        expect(result.currentPrice).toBe(3.6);
        expect(result.currency).toBe('EUR');
        expect(result.resolvedTicker).toBe('3CP.F');
    });

    test('getAssetPrice converts non-USD currency to EUR', async () => {
        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn().mockResolvedValue({ regularMarketPrice: 33, currency: 'HKD' })
            }))
        }));

        global.fetch = jest.fn().mockResolvedValue({
            json: () => Promise.resolve({ rates: { EUR: 0.12 } })
        });

        const { getAssetPrice } = require('../src/services/yahooFinanceService');
        const result = await getAssetPrice('1810.HK');

        expect(result.currentPrice).toBe(3.96);
        expect(result.currency).toBe('EUR');
    });

    test('getHistoricalData returns formatted data', async () => {
        // Bloquear fetch directo a Yahoo/Stooq para que use el mock de yahoo-finance2
        global.fetch = jest.fn().mockResolvedValue({ ok: false });

        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn().mockResolvedValue({ currency: 'EUR' }),
                historical: jest.fn().mockResolvedValue([
                    { date: new Date('2026-01-01'), close: 10 },
                    { date: new Date('2026-01-02'), close: 11 }
                ])
            }))
        }));

        const { getHistoricalData } = require('../src/services/yahooFinanceService');
        const result = await getHistoricalData('TEST', '1mo');

        expect(result.currency).toBe('EUR');
        expect(result.data.length).toBe(2);
        expect(result.data[0]).toHaveProperty('date');
        expect(result.data[0]).toHaveProperty('price');
    });

    test('getHistoricalData throws when no data', async () => {
        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn().mockResolvedValue({ currency: 'EUR' }),
                historical: jest.fn().mockResolvedValue([])
            }))
        }));

        global.fetch = jest.fn((url) => {
            if (String(url).includes('stooq.com/q/d/l/')) {
                return Promise.resolve({
                    ok: true,
                    text: () => Promise.resolve('Date,Open,High,Low,Close,Volume\n')
                });
            }
            return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
        });

        const { getHistoricalData } = require('../src/services/yahooFinanceService');
        await expect(getHistoricalData('TEST', '1mo')).rejects.toThrow('No se encontraron datos históricos');
    });

    test('getHistoricalData uses stooq fallback when Yahoo returns empty arrays', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-03-27T00:00:00.000Z'));

        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn().mockResolvedValue({ currency: 'USD' }),
                historical: jest.fn().mockResolvedValue([])
            }))
        }));

        global.fetch = jest.fn((url) => {
            if (String(url).includes('stooq.com/q/d/l/')) {
                return Promise.resolve({
                    ok: true,
                    text: () => Promise.resolve(
                        'Date,Open,High,Low,Close,Volume\n2026-03-25,1,1,1,200,1\n2026-03-26,1,1,1,210,1'
                    )
                });
            }
            if (String(url).includes('exchangerate-api.com')) {
                return Promise.resolve({
                    json: () => Promise.resolve({ rates: { EUR: 0.5 } })
                });
            }
            return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
        });

        const { getHistoricalData } = require('../src/services/yahooFinanceService');
        const result = await getHistoricalData('ABEA', '1mo');

        expect(result.ticker).toBe('ABEA');
        expect(result.currency).toBe('EUR');
        expect(result.data.length).toBe(2);
        expect(result.data[0].price).toBe(100);
    });

    test('getAssetPrice falls back to stale cache when provider fails', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn()
                    .mockResolvedValueOnce({ regularMarketPrice: 25, currency: 'EUR' })
                    .mockRejectedValue(new Error('provider down'))
            }))
        }));

        const { getAssetPrice } = require('../src/services/yahooFinanceService');

        const first = await getAssetPrice('CACHE.MI');
        expect(first.fromCache).toBe(false);
        expect(first.cacheStatus).toBe('live');

        // Fuerza expiración de caché fresco para provocar intento real y fallback al caché existente.
        jest.setSystemTime(new Date('2026-01-01T00:06:00.000Z'));

        const second = await getAssetPrice('CACHE.MI');
        expect(second.currentPrice).toBe(25);
        expect(second.fromCache).toBe(true);
        expect(second.cacheStatus).toBe('cache-fallback');
        expect(second.mensaje).toContain('caché');
    });

    test('getHistoricalData falls back to stale cache when provider fails', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn().mockResolvedValue({ currency: 'EUR' }),
                historical: jest.fn()
                    .mockResolvedValueOnce([
                        { date: new Date('2026-01-01'), close: 10 },
                        { date: new Date('2026-01-02'), close: 11 }
                    ])
                    .mockRejectedValue(new Error('provider down'))
            }))
        }));

        const { getHistoricalData } = require('../src/services/yahooFinanceService');

        const first = await getHistoricalData('CACHE.MI', '1mo');
        expect(first.fromCache).toBe(false);
        expect(first.cacheStatus).toBe('live');
        expect(first.data.length).toBe(2);

        // Fuerza expiración de caché fresco para provocar intento real y fallback al caché existente.
        jest.setSystemTime(new Date('2026-01-01T00:31:00.000Z'));

        const second = await getHistoricalData('CACHE.MI', '1mo');
        expect(second.fromCache).toBe(true);
        expect(second.cacheStatus).toBe('cache-fallback');
        expect(second.data.length).toBe(2);
        expect(second.mensaje).toContain('caché');
    });

    test('getAssetPrice uses stooq fallback when Yahoo returns redirect error', async () => {
        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn().mockRejectedValue(new Error('Unexpected redirect to https://finance.yahoo.com/quote/AAPL?guccounter=1'))
            }))
        }));

        global.fetch = jest.fn((url) => {
            if (String(url).includes('stooq.com/q/l/')) {
                return Promise.resolve({
                    ok: true,
                    text: () => Promise.resolve(
                        'Symbol,Date,Time,Open,High,Low,Close,Volume\nGOOG.US,2026-03-27,17:20:03,277.4,279.09,274.9,276.47,5764902'
                    )
                });
            }
            if (String(url).includes('exchangerate-api.com')) {
                return Promise.resolve({
                    json: () => Promise.resolve({ rates: { EUR: 0.8 } })
                });
            }
            return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
        });

        const { getAssetPrice } = require('../src/services/yahooFinanceService');
        const result = await getAssetPrice('ABEA');

        expect(result.resolvedTicker).toBe('ABEA');
        expect(result.currentPrice).toBe(221.18);
        expect(result.originalCurrency).toBe('USD');
    });

    test('getHistoricalData uses stooq fallback when Yahoo returns redirect error', async () => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-03-27T00:00:00.000Z'));

        jest.doMock('yahoo-finance2', () => ({
            default: jest.fn().mockImplementation(() => ({
                quote: jest.fn().mockRejectedValue(new Error('Unexpected redirect to https://finance.yahoo.com/quote/AAPL?guccounter=1')),
                historical: jest.fn().mockRejectedValue(new Error('Unexpected redirect to https://finance.yahoo.com/quote/AAPL?guccounter=1'))
            }))
        }));

        global.fetch = jest.fn((url) => {
            if (String(url).includes('stooq.com/q/d/l/')) {
                return Promise.resolve({
                    ok: true,
                    text: () => Promise.resolve(
                        'Date,Open,High,Low,Close,Volume\n2026-03-25,1,1,1,100,1\n2026-03-26,1,1,1,101,1'
                    )
                });
            }
            if (String(url).includes('exchangerate-api.com')) {
                return Promise.resolve({
                    json: () => Promise.resolve({ rates: { EUR: 0.5 } })
                });
            }
            return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
        });

        const { getHistoricalData } = require('../src/services/yahooFinanceService');
        const result = await getHistoricalData('ABEA', '1mo');

        expect(result.ticker).toBe('ABEA');
        expect(result.currency).toBe('EUR');
        expect(result.data.length).toBe(2);
        expect(result.data[0].price).toBe(50);
    });
});
