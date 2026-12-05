/**
 * Factory for creating CRUD routes
 * Eliminates duplication in gastos.js, ingresos.js, impuestos.js routes
 */

const express = require('express');
const { importBatch } = require('../services/ImportService');

/**
 * Create standard CRUD routes for a given entity type
 * @param {string} entityName - Entity name (e.g., 'gasto', 'ingreso')
 * @param {PuntualService} puntualService - Service instance for punctual operations
 * @param {MensualService} mensualService - Service instance for monthly operations
 * @returns {express.Router} Configured router
 */
function createEntityRoutes(entityName, puntualService, mensualService) {
    const router = express.Router();

    /**
     * Add puntual (one-time) entity
     */
    router.post(`/add/${entityName}_puntual`, async (req, res) => {
        try {
            await puntualService.add(req.body);
            res.json({ success: true });
        } catch (err) {
            res.status(400).json({ error: err.message });
        }
    });

    /**
     * Delete puntual entity
     */
    router.post(`/delete/${entityName}_puntual`, async (req, res) => {
        try {
            await puntualService.delete(req.body.id);
            res.json({ success: true });
        } catch (err) {
            res.status(400).json({ error: err.message });
        }
    });

    /**
     * Update puntual entity
     */
    router.post(`/update/${entityName}_puntual`, async (req, res) => {
        try {
            await puntualService.update(req.body);
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: err.message || 'Error al actualizar' });
        }
    });

    /**
     * Add mensual (monthly) entity
     */
    router.post(`/add/${entityName}_mensual`, async (req, res) => {
        try {
            const { desde, hasta } = req.body || {};
            if (desde && hasta && String(desde) > String(hasta)) {
                return res.status(400).json({ error: 'desde no puede ser posterior a hasta' });
            }
            await mensualService.add(req.body);
            res.json({ success: true });
        } catch (err) {
            res.status(400).json({ error: err.message });
        }
    });

    /**
     * Delete mensual entity
     */
    router.post(`/delete/${entityName}_mensual`, async (req, res) => {
        try {
            await mensualService.delete(req.body.id);
            res.json({ success: true });
        } catch (err) {
            res.status(400).json({ error: err.message });
        }
    });

    /**
     * Update mensual entity
     */
    router.post(`/update/${entityName}_mensual`, async (req, res) => {
        try {
            await mensualService.update(req.body);
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: err.message || 'Error al actualizar' });
        }
    });

    /**
     * Import multiple puntual entities (for bank import)
     * Runs inside a single DB transaction — all succeed or all roll back.
     */
    router.post(`/import/${entityName}_puntual`, async (req, res) => {
        const { datos } = req.body || {};
        if (!Array.isArray(datos) || datos.length === 0) {
            return res.status(400).json({ error: 'No hay datos para importar' });
        }

        const result = await importBatch(puntualService, datos);
        if (!result.success) return res.status(400).json(result);
        res.json(result);
    });

    return router;
}

/**
 * Create CRUD routes for a "reales" entity (puntual-only, no mensual variant)
 * Used for gastos_reales and ingresos_reales (bank-imported records)
 * @param {string} entityName - e.g. 'gasto_real'
 * @param {PuntualService} puntualService
 * @returns {express.Router}
 */
function createRealEntityRoutes(entityName, puntualService) {
    const router = express.Router();

    router.post(`/add/${entityName}`, async (req, res) => {
        try {
            await puntualService.add(req.body);
            res.json({ success: true });
        } catch (err) {
            res.status(400).json({ error: err.message });
        }
    });

    router.post(`/delete/${entityName}`, async (req, res) => {
        try {
            await puntualService.delete(req.body.id);
            res.json({ success: true });
        } catch (err) {
            res.status(400).json({ error: err.message });
        }
    });

    router.post(`/update/${entityName}`, async (req, res) => {
        try {
            await puntualService.update(req.body);
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: err.message || 'Error al actualizar' });
        }
    });

    return router;
}

module.exports = { createEntityRoutes, createRealEntityRoutes };
