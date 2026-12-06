'use strict';
/**
 * Genera docs/API.md desde el contrato de la API (DOC-03):
 *  - la tabla RUTAS de public/js/apiConfig.js (rutas que usa el frontend, con
 *    su función de preload.js) y sus comentarios de sección;
 *  - los canales IPC de preload.js;
 *  - las rutas solo web de src/routes/soloWeb.js.
 * Lee el texto de los ficheros: no carga Electron ni el navegador.
 *
 * Uso: npm run docs:api. tests/apiDoc.test.js falla si docs/API.md no está al día.
 */
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const leer = rel => fs.readFileSync(path.join(RAIZ, rel), 'utf8').replace(/\r\n/g, '\n');

/** { funciónDePreload: canalIPC } */
function canalesPreload() {
    const canales = {};
    for (const m of leer('preload.js').matchAll(/(\w+)\s*:\s*\([^)]*\)\s*=>\s*ipcRenderer\.invoke\(\s*'([\w-]+)'/g)) {
        canales[m[1]] = m[2];
    }
    return canales;
}

/** Parámetros de consulta que lee una fila: query.get('x') y rango(query) */
function parametrosConsulta(texto) {
    const nombres = [...texto.matchAll(/query\.get\('(\w+)'\)/g)].map(m => m[1]);
    if (/rango\(query\)/.test(texto)) nombres.unshift('desde', 'hasta');
    return [...new Set(nombres)];
}

/** Filas de RUTAS en orden: { seccion, metodo, ruta, funcion, consulta, cuerpo } */
function rutasFrontend() {
    const fuente = leer('public/js/apiConfig.js');
    const inicio = fuente.indexOf('const RUTAS = [');
    const fin = fuente.indexOf('\n];', inicio);
    if (inicio < 0 || fin < 0) throw new Error('No encuentro la tabla RUTAS en apiConfig.js');

    const filas = [];
    let seccion = '';
    for (const linea of fuente.slice(inicio, fin).split('\n').slice(1)) {
        const t = linea.trim();
        const comentario = t.match(/^\/\/\s*(.+)$/);
        if (comentario) { seccion = comentario[1].split(':')[0].trim(); continue; }

        const crud = t.match(/^\.\.\.crud\('(\w+)',\s*'(\w+)'\)/);
        if (crud) {
            const [, ruta, nombre] = crud;
            for (const accion of ['add', 'update', 'delete']) {
                filas.push({ seccion, metodo: 'POST', ruta: `/${accion}/${ruta}`, funcion: `${accion}${nombre}`, consulta: [], cuerpo: true });
            }
            continue;
        }

        const fila = t.match(/^\['(\w+)',\s*'([^']+)',\s*(.*)\],?$/);
        if (!fila) continue;
        const [, metodo, ruta, llamada] = fila;
        const funcion = (llamada.match(/api\.(\w+)\(/) || [])[1];
        if (!funcion) throw new Error(`Fila sin función de preload: ${t}`);
        filas.push({ seccion, metodo, ruta, funcion, consulta: parametrosConsulta(llamada), cuerpo: /\bbody\b/.test(llamada) });
    }
    return filas;
}

function generar() {
    const canales = canalesPreload();
    const filas = rutasFrontend();
    const soloWeb = require('../src/routes/soloWeb');

    const out = [
        '# API',
        '',
        '<!-- Generado por scripts/generar-api-doc.js (npm run docs:api). No editar a mano. -->',
        '',
        'Rutas de la API que usa el frontend. En web son peticiones HTTP a Express;',
        'en Electron, `public/js/apiConfig.js` las convierte en una llamada a la',
        'función de `preload.js` y esta, en el canal IPC indicado. Las dos vías',
        'llegan al mismo servicio de `src/services/`.',
        '',
        '- **Consulta**: parámetros de la URL (`?desde=…&hasta=…`). `desde` y `hasta` van en `YYYY-MM-DD`.',
        '- **Cuerpo**: la petición lleva un JSON.',
        '- Un error llega como `{ error }` con estado 400 (datos no válidos) o 500.',
        '- En web, todas salvo `/users/*`, `/api/version`, `/api/health` y el widget (con su token) exigen sesión (cookie firmada).',
        '',
        `Total: ${filas.length} rutas compartidas y ${Object.keys(soloWeb).length} solo web.`,
        ''
    ];

    const secciones = [];
    for (const f of filas) {
        let s = secciones.find(x => x.nombre === f.seccion);
        if (!s) secciones.push(s = { nombre: f.seccion, filas: [] });
        s.filas.push(f);
    }
    for (const s of secciones) {
        out.push(`## ${s.nombre}`, '', '| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |', '|---|---|---|---|---|---|');
        for (const f of s.filas) {
            const canal = canales[f.funcion];
            if (!canal) throw new Error(`${f.metodo} ${f.ruta}: preload.js no expone ${f.funcion}`);
            const consulta = f.consulta.map(c => `\`${c}\``).join(', ') || '—';
            out.push(`| ${f.metodo} | \`${f.ruta}\` | ${consulta} | ${f.cuerpo ? 'JSON' : '—'} | \`${f.funcion}\` | \`${canal}\` |`);
        }
        out.push('');
    }

    out.push('## Solo web', '', 'Rutas de Express sin equivalente en Electron.', '', '| Método | Ruta | Motivo |', '|---|---|---|');
    for (const [clave, motivo] of Object.entries(soloWeb)) {
        const [metodo, ruta] = clave.split(' ');
        out.push(`| ${metodo} | \`${ruta.replace(/:(?=\/|$)/g, ':id')}\` | ${motivo} |`);
    }
    out.push('');
    return out.join('\n');
}

module.exports = { generar, rutasFrontend, canalesPreload };

if (require.main === module) {
    fs.writeFileSync(path.join(RAIZ, 'docs/API.md'), generar());
    console.log('docs/API.md generado');
}
