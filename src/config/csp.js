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
 * - script-src sin 'unsafe-inline': no hay <script> en línea ni onclick="".
 * - style-src sin 'unsafe-inline': no hay atributos style ni <style> en
 *   línea. Los valores que solo se conocen al pintar (ancho de una barra,
 *   color de una sub-hucha) los aplica js/ui/componentes.js con CSSOM, que
 *   la CSP permite. tests/estilos.test.js vigila que no vuelvan.
 */
'use strict';

const DIRECTIVAS = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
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
