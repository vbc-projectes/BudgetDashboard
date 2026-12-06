/**
 * Código de la pestaña Inversiones (ARQ-10: repartido en varios ficheros).
 * Las partes comparten declaraciones de nivel superior (_inv, _getPrice...),
 * así que en JSDOM se evalúan juntas, como scripts de la misma página.
 * Delante va js/ui/componentes.js (window.UI), que la página carga antes.
 */
const fs = require('fs');
const path = require('path');

const PUBLIC = path.join(__dirname, '../../public');
const PARTES = ['inversiones.js', 'inversiones.charts.js', 'inversiones.import.js', 'inversiones.cr.js'];

module.exports = function codigoInversiones() {
    return [
        path.join(PUBLIC, 'js/ui/componentes.js'),
        ...PARTES.map(f => path.join(PUBLIC, 'Pestañas/inversiones', f))
    ].map(f => fs.readFileSync(f, 'utf8')).join('\n;\n');
};
