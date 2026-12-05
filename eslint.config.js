'use strict';
/**
 * ESLint (flat config).
 *
 * Backend (src/, entradas, scripts): CommonJS + globals de Node.
 * Frontend (public/): scripts clásicos que comparten el ámbito global
 * (sin bundler ni módulos). `no-unused-vars` solo revisa variables locales: una
 * función de nivel superior de un fichero se usa desde otro script o desde un
 * onclick="". `no-undef` sí está activo (CAL-14): los globales válidos son los
 * que declara algún script de public/ (se leen al cargar esta config) más los
 * de las librerías.
 */
const fs = require('fs');
const path = require('path');
const js = require('@eslint/js');
const globals = require('globals');

/** Nombres declarados en el nivel superior (o en window/global) por los scripts de public/. */
function globalesDelFrontend() {
    const nombres = {};
    const patrones = [
        /^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm,
        /^(?:const|let|class)\s+([A-Za-z_$][\w$]*)/gm,
        /^\s*var\s+([A-Za-z_$][\w$]*)/gm,
        /\b(?:window|global|self|root)\.([A-Za-z_$][\w$]*)\s*=[^=]/g
    ];
    const recorrer = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const ruta = path.join(dir, e.name);
            if (e.isDirectory()) { if (e.name !== 'libs') recorrer(ruta); continue; }
            if (!e.name.endsWith('.js')) continue;
            const texto = fs.readFileSync(ruta, 'utf8');
            for (const re of patrones) for (const m of texto.matchAll(re)) nombres[m[1]] = 'writable';
        }
    };
    recorrer(path.join(__dirname, 'public'));
    return nombres;
}

// Librerías cargadas con <script> (CDN o public/libs).
const globalesDeLibrerias = { Chart: 'readonly', ChartDataLabels: 'readonly', XLSX: 'readonly', noUiSlider: 'readonly' };

module.exports = [
    {
        ignores: [
            'node_modules/**',
            'dist/**',
            'build/**',
            'coverage/**',
            'usuarios/**',
            'public/libs/**',
            '.github/prompts/**'
        ]
    },
    js.configs.recommended,
    {
        rules: {
            'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
            'no-empty': ['error', { allowEmptyCatch: false }]
        }
    },
    // ── Backend y herramientas (Node, CommonJS) ──────────────────────────
    {
        files: ['src/**/*.js', '*.js', 'scripts/**/*.js', '__mocks__/**/*.js'],
        languageOptions: {
            ecmaVersion: 2023,
            sourceType: 'commonjs',
            globals: { ...globals.node }
        }
    },
    // ── Tests (Jest) ─────────────────────────────────────────────────────
    {
        files: ['tests/**/*.js'],
        languageOptions: {
            ecmaVersion: 2023,
            sourceType: 'commonjs',
            globals: { ...globals.node, ...globals.jest }
        }
    },
    // ── Frontend (scripts clásicos globales) ─────────────────────────────
    {
        files: ['public/**/*.js'],
        languageOptions: {
            ecmaVersion: 2023,
            sourceType: 'script',
            globals: { ...globals.browser, ...globalesDeLibrerias, ...globalesDelFrontend() }
        },
        rules: {
            // Las declaraciones de nivel superior también figuran como globales.
            'no-redeclare': ['error', { builtinGlobals: false }],
            'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none' }],
            // CAL-07: las trazas van a console.debug (DevTools las oculta salvo con el
            // nivel "Verbose"); warn/error son para fallos reales.
            'no-console': ['error', { allow: ['debug', 'info', 'warn', 'error'] }],
            // CAL-09: showAlert/showConfirm (customModal.js), no los diálogos nativos.
            'no-alert': 'error'
        }
    },
    // Módulos UMD compartidos con el backend (require en Node, window.X en el navegador).
    {
        files: ['public/js/shared/**/*.js'],
        languageOptions: { globals: { module: 'readonly' } }
    },
    {
        files: ['public/sw.js'],
        languageOptions: { globals: { ...globals.serviceworker } }
    }
];
