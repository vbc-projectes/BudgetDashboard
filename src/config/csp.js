/**
 * Content-Security-Policy de la app (SEG-06, SEG-07).
 *
 * La web la envía como cabecera (src/middleware/index.js). Electron carga
 * public/index.html con loadFile, sin cabeceras, así que la misma política va
 * en un <meta http-equiv> del propio index.html; tests/csp.test.js comprueba
 * que las dos coinciden.
 *
 * - Sin CDN: Chart.js, sus plugins y Font Awesome se sirven desde public/libs
 *   (scripts/vendor-libs.js).
 * - script-src aún con 'unsafe-inline': quedan tres onclick="" (SEG-07).
 * - style-src mantiene 'unsafe-inline' por los style="" que aún generan
 *   varios módulos; se quita cuando pasen a clases (fase de UI).
 */
'use strict';

const DIRECTIVAS = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data:",
    "manifest-src 'self'",
    "worker-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
];

const CSP = DIRECTIVAS.join('; ');

module.exports = { CSP, DIRECTIVAS };
