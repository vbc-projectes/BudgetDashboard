/**
 * src/routes/settings.js — adaptador HTTP de SettingsService.
 */
'use strict';

const express = require('express');
const SettingsService = require('../services/SettingsService');

const router = express.Router();
const settings = new SettingsService();

router.get('/settings/:key', async (req, res, next) => {
    try { res.json(await settings.get(req.params.key)); } catch (err) { next(err); }
});

router.post('/settings/:key', async (req, res, next) => {
    try { res.json(await settings.set(req.params.key, (req.body || {}).value)); } catch (err) { next(err); }
});

module.exports = router;
