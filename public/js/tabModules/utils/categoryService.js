(function initTabCategoryService(global) {
    if (global.TabCategoryService) return;

    async function fetchJson(url) {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Request failed: ${url} (${response.status})`);
        }
        return response.json();
    }

    function buildPeriodoUrl(desde, hasta) {
        const params = new URLSearchParams({ desde, hasta });
        return `/categorias-periodo?${params.toString()}`;
    }

    // REN-08: /categorias no depende del rango de fechas y el dashboard la pedía
    // en cada cambio de fecha. Se cachea; se invalida al tocar categorías
    // (categorias.js), al cambiar de usuario y, por si acaso, a los 30 s.
    const CACHE_MS = 30000;
    let cache = null; // { promesa, ts }

    function invalidar() {
        cache = null;
    }

    async function fetchCategorias() {
        if (!cache || Date.now() - cache.ts > CACHE_MS) {
            const promesa = fetchJson('/categorias');
            cache = { promesa, ts: Date.now() };
            promesa.catch(() => { if (cache?.promesa === promesa) cache = null; });
        }
        // Copia: quien la reciba puede modificarla sin tocar la caché.
        return JSON.parse(JSON.stringify(await cache.promesa));
    }

    global.addEventListener('dbe:user-changed', invalidar);

    async function fetchCategoriasConFallbackPeriodo(desde, hasta) {
        try {
            return await fetchCategorias();
        } catch (error) {
            if (!desde || !hasta) throw error;
            return fetchJson(buildPeriodoUrl(desde, hasta));
        }
    }

    global.TabCategoryService = {
        fetchCategorias,
        invalidar,
        fetchCategoriasConFallbackPeriodo
    };
}(window));
