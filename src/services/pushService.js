/**
 * Envío de notificaciones Web Push a una lista de suscripciones.
 * Compartido por la ruta de prueba (/push/test) y el programador diario.
 */
'use strict';

const { webpush } = require('../config/vapid');
const logger = require('../utils/logger');
const suscripciones = require('./pushSubscriptions');

/**
 * @param {Array<{endpoint, p256dh, auth}>} subscriptions
 * @param {string} payload  JSON ya serializado
 * @param {Object} [opts]
 * @param {(endpoint: string) => Promise<void>} [opts.onGone]  se llama cuando el navegador
 *        ha invalidado la suscripción (404/410: desinstalada, permiso revocado...)
 * @returns {Promise<{enviadas: number, fallidas: number, errores: string[]}>}
 */
async function sendToSubscriptions(subscriptions, payload, { onGone } = {}) {
    let enviadas = 0;
    let fallidas = 0;
    const errores = [];
    for (const sub of subscriptions) {
        try {
            await webpush.sendNotification(
                { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                payload
            );
            enviadas++;
        } catch (err) {
            fallidas++;
            errores.push(`${err.statusCode || '?'}: ${err.body || err.message}`);
            if (err.statusCode === 404 || err.statusCode === 410) {
                if (onGone) await onGone(sub.endpoint).catch(e => logger.warn('push: no se pudo borrar la suscripción caducada:', e.message));
            } else {
                logger.error(`Push falló (${err.statusCode || '?'}): ${err.message}`);
            }
        }
    }
    return { enviadas, fallidas, errores };
}

/**
 * Notificación de prueba a todos los dispositivos suscritos (POST /push/test).
 * Sin ella, la única forma de saber si el circuito funciona era esperar a las
 * 08:00 y además tener un pago ese día.
 * @param conn conexión de la BD del usuario
 */
async function enviarPrueba(conn) {
    const subs = await suscripciones.listar(conn);
    if (subs.length === 0) return { enviadas: 0, fallidas: 0, total: 0, motivo: 'sin-suscripciones' };
    const payload = JSON.stringify({
        title: 'Notificación de prueba',
        body: 'Si ves esto, las notificaciones de pagos están funcionando.',
        url: '/'
    });
    const { enviadas, fallidas, errores } = await sendToSubscriptions(subs, payload, {
        onGone: endpoint => suscripciones.borrar(conn, endpoint)
    });
    return { enviadas, fallidas, total: subs.length, errores };
}

module.exports = { sendToSubscriptions, enviarPrueba };
