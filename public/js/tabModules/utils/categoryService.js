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
    // en cada cambio de fecha. Caché compartida (datosCompartidos.js): se
    // invalida con cualquier escritura y al cambiar de usuario.
    const cacheCategorias = global.CacheJson.crear('/categorias');
    const fetchCategorias = () => cacheCategorias.obtener();
    const invalidar = () => cacheCategorias.invalidar();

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
