#!/usr/bin/env node
/**
 * Copia a public/libs las librerías de terceros que carga el frontend
 * (SEG-06: antes venían de cdn.jsdelivr.net y cdnjs.cloudflare.com).
 * Las versiones son las fijadas en devDependencies de package.json.
 *
 *   node scripts/vendor-libs.js
 *
 * Los ficheros copiados se versionan en git: ni la app de escritorio ni la
 * imagen Docker necesitan este paso, ni red para funcionar.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const nm = p => path.join(raiz, 'node_modules', p);
const libs = path.join(raiz, 'public', 'libs');

const COPIAS = [
    ['chart.js/dist/chart.umd.min.js', 'chart.umd.min.js'],
    ['chartjs-plugin-annotation/dist/chartjs-plugin-annotation.min.js', 'chartjs-plugin-annotation.min.js'],
    ['chartjs-plugin-datalabels/dist/chartjs-plugin-datalabels.min.js', 'chartjs-plugin-datalabels.min.js'],
    ['@fortawesome/fontawesome-free/css/all.min.css', 'fontawesome/css/all.min.css'],
    // Solo woff2: Chromium (Electron y navegadores actuales) no pide el .ttf de respaldo
    ...['fa-brands-400', 'fa-regular-400', 'fa-solid-900', 'fa-v4compatibility']
        .map(f => [`@fortawesome/fontawesome-free/webfonts/${f}.woff2`, `fontawesome/webfonts/${f}.woff2`]),
];

for (const [origen, destino] of COPIAS) {
    const de = nm(origen);
    if (!fs.existsSync(de)) {
        console.error(`Falta ${origen}: ejecuta npm install`);
        process.exit(1);
    }
    const a = path.join(libs, destino);
    fs.mkdirSync(path.dirname(a), { recursive: true });
    fs.copyFileSync(de, a);
    console.log(`${origen} → public/libs/${destino}`);
}
