/**
 * src/routes/importacion.js
 * Importación bancaria (web/Docker): archivos de extractos guardados y carga
 * por lotes. La lógica de archivos está en importFilesService (compartida con IPC).
 */
'use strict';

const express = require('express');
const PuntualService = require('../services/PuntualService');
const importFiles = require('../services/importFilesService');
const { importBatch } = require('../services/ImportService');

const router = express.Router();

// ── Services (shared instances for import) ──────────────────────────
const gastosRealesService = new PuntualService('gastos_reales');
const ingresosRealesService = new PuntualService('ingresos_reales');

// ── Archivos guardados (carpeta del usuario de la sesión) ─────────────
router.get('/api/importacion/listar', (req, res, next) => {
    try { res.json(importFiles.listar(req.user)); } catch (err) { next(err); }
});

router.get('/api/importacion/contenido/:id', (req, res, next) => {
    try { res.json(importFiles.contenido(req.user, req.params.id)); } catch (err) { next(err); }
});

router.delete('/api/importacion/eliminar/:id', (req, res, next) => {
    try { res.json(importFiles.eliminar(req.user, req.params.id)); } catch (err) { next(err); }
});

// JSON { filename, contenido (base64) }, igual que el canal IPC import-save.
router.post('/api/importacion/guardar', (req, res, next) => {
    try { res.json(importFiles.guardar(req.user, req.body)); } catch (err) { next(err); }
});

// ── Batch data import endpoints ───────────────────────────────────────
router.post('/import/gasto_real', async (req, res, next) => {
    try { res.json(await importBatch(gastosRealesService, req.body?.datos, { dedupTable: 'gastos_reales' })); } catch (err) { next(err); }
});

router.post('/import/ingreso_real', async (req, res, next) => {
    try { res.json(await importBatch(ingresosRealesService, req.body?.datos, { dedupTable: 'ingresos_reales' })); } catch (err) { next(err); }
});

module.exports = router;
