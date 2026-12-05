/**
 * src/routes/settings.js — adaptador HTTP de SettingsService.
 */
'use strict';

const express = require('express');
const SettingsService = require('../services/SettingsService');
const responder = require('./responder');

const router = express.Router();
const settings = new SettingsService();

router.get('/settings/:key', responder(req => settings.get(req.params.key)));
router.post('/settings/:key', responder(req => settings.set(req.params.key, (req.body || {}).value)));

module.exports = router;
