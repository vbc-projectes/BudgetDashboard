'use strict';
/**
 * Rutas de Express que Electron no necesita, con el motivo. Las usan
 * tests/apiParidad.test.js (toda ruta de Express está en la tabla de
 * public/js/apiConfig.js o aquí) y scripts/generar-api-doc.js (docs/API.md).
 * La clave es "MÉTODO ruta", con los parámetros escritos como ":".
 */
module.exports = {
    'POST /users/logout': 'la sesión por cookie solo existe en web',
    'GET /users/has-pin': 'sin uso en el frontend (el perfil ya trae hasPin)',
    'GET /widget/summary': 'widget externo con token propio',
    'GET /api/health': 'salud del servidor detrás del proxy',
    'GET /push/vapid-public-key': 'notificaciones push del navegador (PWA)',
    'POST /push/subscribe': 'notificaciones push del navegador (PWA)',
    'POST /push/unsubscribe': 'notificaciones push del navegador (PWA)',
    'POST /push/test': 'notificaciones push del navegador (PWA)',
    'GET /push/status': 'notificaciones push del navegador (PWA)',
    'POST /import/impuesto_puntual': 'sin uso en el frontend; solo para clientes de la API web',
    'POST /bolsa/dividendos': 'sin uso en el frontend (los dividendos se sincronizan)',
    'PUT /bolsa/dividendos/:': 'sin uso en el frontend',
    'DELETE /bolsa/dividendos/:': 'sin uso en el frontend',
};
