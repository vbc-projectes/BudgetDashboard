/**
 * ARQ-14: caché común con caducidad e invalidación al escribir.
 */
const { crearCache, datosCambiados, claveBd } = require('../src/utils/ttlCache');
const db = require('../src/config/database');
const { dbRun, dbGet } = require('../src/utils/dbHelpers');

afterEach(() => jest.useRealTimers());

test('caduca a los ttlMs y conserva la entrada caducada como respaldo', () => {
    jest.useFakeTimers({ now: 1000 });
    const c = crearCache({ ttlMs: 100 });
    c.guardar('a', 1);
    expect(c.obtener('a')).toBe(1);
    jest.setSystemTime(1101);
    expect(c.obtener('a')).toBeUndefined();
    expect(c.entrada('a', { aunCaducada: true })).toEqual(expect.objectContaining({ value: 1, savedAt: 1000 }));
});

test('al llenarse sale la entrada más antigua', () => {
    const c = crearCache({ ttlMs: 1000, max: 2 });
    c.guardar('a', 1); c.guardar('b', 2); c.guardar('a', 3); c.guardar('c', 4);
    expect([c.obtener('a'), c.obtener('b'), c.obtener('c')]).toEqual([3, undefined, 4]);
    expect(c.size).toBe(2);
});

test('sigueDatos: una escritura invalida, también la entrada de respaldo', () => {
    const datos = crearCache({ ttlMs: 60000, sigueDatos: true });
    const precios = crearCache({ ttlMs: 60000 });
    datos.guardar('k', 'viejo');
    precios.guardar('k', 'precio');
    datosCambiados();
    expect(datos.obtener('k')).toBeUndefined();
    expect(datos.entrada('k', { aunCaducada: true })).toBeNull();
    expect(precios.obtener('k')).toBe('precio');
});

test('memo comparte el cálculo en vuelo y guarda null como valor', async () => {
    const c = crearCache({ ttlMs: 60000 });
    const calcular = jest.fn(async () => null);
    const [a, b] = await Promise.all([c.memo('k', calcular), c.memo('k', calcular)]);
    expect([a, b]).toEqual([null, null]);
    await c.memo('k', calcular);
    expect(calcular).toHaveBeenCalledTimes(1);
});

test('memo no guarda como vigente un cálculo que empezó antes de una escritura', async () => {
    const c = crearCache({ ttlMs: 60000, sigueDatos: true });
    let soltar;
    const lento = c.memo('k', () => new Promise(r => { soltar = r; }));
    datosCambiados();
    const despues = jest.fn(async () => 'nuevo');
    const tras = c.memo('k', despues); // no se suma al cálculo anterior
    soltar('viejo');
    expect(await lento).toBe('viejo');
    expect(await tras).toBe('nuevo');
    expect(c.obtener('k')).toBe('nuevo');
});

test('cálculo que falla: no se guarda y se puede reintentar', async () => {
    const c = crearCache({ ttlMs: 60000 });
    await expect(c.memo('k', async () => { throw new Error('x'); })).rejects.toThrow('x');
    await expect(c.memo('k', async () => 2)).resolves.toBe(2);
});

test('dbRun avisa de la escritura; BEGIN y ROLLBACK no', async () => {
    const c = crearCache({ ttlMs: 60000, sigueDatos: true });
    await dbRun(db, 'CREATE TABLE IF NOT EXISTS t_ttl (x INTEGER)');
    c.guardar('k', 1);
    await dbRun(db, 'BEGIN');
    await dbRun(db, 'ROLLBACK');
    await dbGet(db, 'SELECT 1');
    expect(c.obtener('k')).toBe(1);
    await dbRun(db, 'INSERT INTO t_ttl VALUES (1)');
    expect(c.obtener('k')).toBeUndefined();
});

test('claveBd antepone la BD activa', () => {
    expect(claveBd('x', 1)).toBe(`${db.__getDbPath()}|x|1`);
});
