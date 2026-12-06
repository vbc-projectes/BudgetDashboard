/**
 * src/routes/push.js
 * Suscripción/desuscripción de notificaciones push para el usuario activo.
 * El envío real (el cron diario) vive en src/services/pushNotificationScheduler.js.
 */
'use strict';

const express = require('express');
const db = require('../config/database');
const { vapidKeys } = require('../config/vapid');
const { enviarPrueba } = require('../services/pushService');
const suscripciones = require('../services/pushSubscriptions');
const responder = require('./responder');

const router = express.Router();

router.get('/push/vapid-public-key', (req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
});

router.post('/push/subscribe', responder(async req => {
    await suscripciones.guardar(db, req.body?.subscription);
    return { success: true };
}));

router.post('/push/unsubscribe', responder(async req => {
    await suscripciones.borrar(db, req.body?.endpoint);
    return { success: true };
}));

router.post('/push/test', responder(() => enviarPrueba(db)));

router.get('/push/status', responder(async req => ({ subscribed: await suscripciones.existe(db, req.query?.endpoint) })));

module.exports = router;
