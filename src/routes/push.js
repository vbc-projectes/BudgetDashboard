/**
 * src/routes/push.js
 * Suscripción/desuscripción de notificaciones push para el usuario activo.
 * El envío real (el cron diario) vive en src/services/pushNotificationScheduler.js.
 */
'use strict';

const express = require('express');
const db = require('../config/database');
const { dbRun, dbGet, dbAll } = require('../utils/dbHelpers');
const { vapidKeys, webpush } = require('../config/vapid');
const logger = require('../utils/logger');

const router = express.Router();

router.get('/push/vapid-public-key', (req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
});

router.post('/push/subscribe', async (req, res, next) => {
    try {
        const sub = req.body?.subscription;
        if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
            return res.status(400).json({ error: 'Suscripción inválida' });
        }
        await dbRun(db, `
            INSERT INTO push_subscriptions (endpoint, p256dh, auth) VALUES (?, ?, ?)
            ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth
        `, [sub.endpoint, sub.keys.p256dh, sub.keys.auth]);
        res.json({ success: true });
    } catch (err) { next(err); }
});

router.post('/push/unsubscribe', async (req, res, next) => {
    try {
        const endpoint = req.body?.endpoint;
        if (!endpoint) return res.status(400).json({ error: 'endpoint requerido' });
        await dbRun(db, 'DELETE FROM push_subscriptions WHERE endpoint = ?', [endpoint]);
        res.json({ success: true });
    } catch (err) { next(err); }
});

/**
 * Envía una notificación de prueba a todos los dispositivos suscritos de este
 * usuario. Sin esto, la única forma de saber si el circuito funciona era
 * esperar a las 08:00 y encima tener un pago ese día: si no llegaba nada, no
 * había manera de distinguir "no hay pagos" de "está roto".
 */
router.post('/push/test', async (req, res, next) => {
    try {
        const subs = await dbAll(db, 'SELECT * FROM push_subscriptions');
        if (!subs || subs.length === 0) {
            return res.json({ enviadas: 0, fallidas: 0, total: 0, motivo: 'sin-suscripciones' });
        }

        const payload = JSON.stringify({
            title: 'Notificación de prueba',
            body: 'Si ves esto, las notificaciones de pagos están funcionando.',
            url: '/'
        });

        let enviadas = 0;
        let fallidas = 0;
        const errores = [];

        for (const sub of subs) {
            try {
                await webpush.sendNotification(
                    { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                    payload
                );
                enviadas++;
            } catch (err) {
                fallidas++;
                errores.push(`${err.statusCode || '?'}: ${err.body || err.message}`);
                logger.error(`Push de prueba falló (${err.statusCode}): ${err.message}`);
                if (err.statusCode === 404 || err.statusCode === 410) {
                    await dbRun(db, 'DELETE FROM push_subscriptions WHERE endpoint = ?', [sub.endpoint]).catch(() => {});
                }
            }
        }

        res.json({ enviadas, fallidas, total: subs.length, errores });
    } catch (err) { next(err); }
});

router.get('/push/status', async (req, res, next) => {
    try {
        const endpoint = req.query?.endpoint;
        if (!endpoint) return res.json({ subscribed: false });
        const row = await dbGet(db, 'SELECT 1 FROM push_subscriptions WHERE endpoint = ?', [endpoint]);
        res.json({ subscribed: !!row });
    } catch (err) { next(err); }
});

module.exports = router;
