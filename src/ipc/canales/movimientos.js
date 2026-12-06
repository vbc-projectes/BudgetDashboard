'use strict';
/**
 * Gastos, ingresos e impuestos (previstos y reales), su importación por lotes,
 * los extractos bancarios guardados y las categorías.
 * Equivale a routes/{gastos,ingresos,impuestos}.js (routeFactory), importacion.js
 * y categorias.js.
 */
const PuntualService = require('../../services/PuntualService');
const MensualService = require('../../services/MensualService');
const CategoriaService = require('../../services/CategoriaService');
const { importBatch } = require('../../services/ImportService');
const importFiles = require('../../services/importFilesService');
const { getRecientes } = require('../../services/movimientosRecientesService');

const servicios = {
    'gasto-puntual': new PuntualService('gastos_puntuales'),
    'gasto-mensual': new MensualService('gastos_mensuales'),
    'ingreso-puntual': new PuntualService('ingresos_puntuales'),
    'ingreso-mensual': new MensualService('ingresos_mensuales'),
    'impuesto-puntual': new PuntualService('impuestos_puntuales'),
    'impuesto-mensual': new MensualService('impuestos_mensuales'),
    'gasto-real': new PuntualService('gastos_reales'),
    'ingreso-real': new PuntualService('ingresos_reales'),
};

const OK = () => ({ success: true });

module.exports = function registrar({ handle, getActiveUser }) {
    // add-<entidad>, update-<entidad>, delete-<entidad>
    for (const [entidad, servicio] of Object.entries(servicios)) {
        handle(`add-${entidad}`, async (event, data) => { await servicio.add(data); return OK(); });
        handle(`update-${entidad}`, async (event, data) => { await servicio.update(data); return OK(); });
        handle(`delete-${entidad}`, async (event, data) => { await servicio.delete(data.id); return OK(); });
    }

    // Últimos apuntados (versión móvil), mismo servicio que routes/movimientos.js
    handle('get-movimientos-recientes', async (event, params) => getRecientes(params));

    // Importación por lotes. Los reales descartan duplicados ya importados.
    handle('import-gastos-puntuales', async (event, data) => importBatch(servicios['gasto-puntual'], data?.datos));
    handle('import-ingresos-puntuales', async (event, data) => importBatch(servicios['ingreso-puntual'], data?.datos));
    handle('import-gastos-reales', async (event, data) =>
        importBatch(servicios['gasto-real'], data?.datos, { dedupTable: 'gastos_reales' }));
    handle('import-ingresos-reales', async (event, data) =>
        importBatch(servicios['ingreso-real'], data?.datos, { dedupTable: 'ingresos_reales' }));

    // Extractos guardados: misma lógica que /api/importacion/* (importFilesService).
    handle('import-list', async () => importFiles.listar(getActiveUser()));
    handle('import-content', async (event, id) => importFiles.contenido(getActiveUser(), id));
    handle('import-delete', async (event, id) => importFiles.eliminar(getActiveUser(), id));
    handle('import-save', async (event, data) => importFiles.guardar(getActiveUser(), data));

    // Mismo servicio que routes/categorias.js (ARQ-01).
    const categorias = new CategoriaService();
    handle('get-categorias', async () => categorias.getAgrupadas());
    handle('add-categoria', async (event, data) => categorias.add(data));
    handle('update-categoria', async (event, data) => categorias.update(data));
    handle('delete-categoria', async (event, data) => categorias.delete(data));
};
