'use strict';
/**
 * ESLint (flat config).
 *
 * Backend (src/, entradas, scripts): CommonJS + globals de Node.
 * Frontend (public/): scripts clásicos que comparten el ámbito global
 * (sin bundler ni módulos). Por eso en public/ se desactiva `no-undef`
 * y `no-unused-vars` solo revisa variables locales: una función de nivel
 * superior de un fichero se usa desde otro script o desde un onclick="".
 */
const js = require('@eslint/js');
const globals = require('globals');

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
            'no-empty': ['error', { allowEmptyCatch: true }]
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
            globals: { ...globals.browser }
        },
        rules: {
            'no-undef': 'off',
            'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none' }]
        }
    },
    {
        files: ['public/sw.js'],
        languageOptions: { globals: { ...globals.serviceworker } }
    }
];
