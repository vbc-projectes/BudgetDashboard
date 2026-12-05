/**
 * REN-08: /categorias se cachea (el dashboard la pedía en cada cambio de fecha)
 * y se invalida al tocar categorías o al cambiar de usuario.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

function cargar(respuestas) {
    const { window } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only' });
    let n = 0;
    window.fetch = jest.fn(async () => {
        const r = respuestas[Math.min(n++, respuestas.length - 1)];
        if (r instanceof Error) throw r;
        return { ok: true, json: async () => r };
    });
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/datosCompartidos.js'), 'utf8'));
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/tabModules/utils/categoryService.js'), 'utf8'));
    return window;
}

test('dos lecturas seguidas, una sola petición; cada una recibe su copia', async () => {
    const window = cargar([{ gastos: [{ id: 1, nombre: 'Super' }] }]);
    const a = await window.TabCategoryService.fetchCategorias();
    a.gastos.push({ id: 99 });
    const b = await window.TabCategoryService.fetchCategorias();
    expect(window.fetch).toHaveBeenCalledTimes(1);
    expect(b.gastos).toHaveLength(1);
});

test('invalidar y cambiar de usuario obligan a pedirla de nuevo', async () => {
    const window = cargar([{ gastos: [] }, { gastos: [{ id: 2 }] }, { gastos: [{ id: 3 }] }]);
    await window.TabCategoryService.fetchCategorias();
    window.TabCategoryService.invalidar();
    expect((await window.TabCategoryService.fetchCategorias()).gastos[0].id).toBe(2);
    window.dispatchEvent(new window.Event('dbe:user-changed'));
    expect((await window.TabCategoryService.fetchCategorias()).gastos[0].id).toBe(3);
    expect(window.fetch).toHaveBeenCalledTimes(3);
});

test('cualquier escritura (dbe:data-changed) invalida la caché', async () => {
    const window = cargar([{ gastos: [] }, { gastos: [{ id: 5 }] }]);
    await window.TabCategoryService.fetchCategorias();
    window.dispatchEvent(new window.CustomEvent('dbe:data-changed', { detail: { url: '/add/categoria', method: 'POST' } }));
    expect((await window.TabCategoryService.fetchCategorias()).gastos[0].id).toBe(5);
});

test('un fallo no se queda en la caché', async () => {
    const window = cargar([new Error('sin red'), { gastos: [] }]);
    await expect(window.TabCategoryService.fetchCategorias()).rejects.toThrow('sin red');
    await expect(window.TabCategoryService.fetchCategorias()).resolves.toEqual({ gastos: [] });
});
