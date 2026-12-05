/**
 * Código de la pestaña Inversiones (ARQ-10: repartido en varios ficheros).
 * Las partes comparten declaraciones de nivel superior (_inv, _getPrice...),
 * así que en JSDOM se evalúan juntas, como scripts de la misma página.
 */
const fs = require('fs');
const path = require('path');

const PARTES = ['inversiones.js', 'inversiones.charts.js', 'inversiones.import.js', 'inversiones.cr.js'];

module.exports = function codigoInversiones() {
    return PARTES
        .map(f => fs.readFileSync(path.join(__dirname, '../../public/Pestañas/inversiones', f), 'utf8'))
        .join('\n;\n');
};
