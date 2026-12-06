/**
 * SEG-06 / SEG-07: una sola CSP (src/config/csp.js) para web y Electron,
 * sin CDN y sin 'unsafe-inline' en scripts.
 */
const fs = require('fs');
const path = require('path');
const { CSP } = require('../src/config/csp');
const { securityMiddleware } = require('../src/middleware');

const PUBLIC = path.join(__dirname, '../public');
const html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');

test('la cabecera web y el <meta> de Electron llevan la misma política', () => {
    const res = { header: jest.fn() };
    securityMiddleware({ method: 'GET', headers: {} }, res, () => {});
    expect(res.header).toHaveBeenCalledWith('Content-Security-Policy', CSP);
    const meta = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
    expect(meta && meta[1]).toBe(CSP);
});

test('sin orígenes externos', () => {
    expect(CSP).not.toMatch(/https?:/);
});

test('index.html no carga nada de fuera y las librerías existen en public/libs', () => {
    const recursos = [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)].map(m => m[1]);
    expect(recursos.filter(u => /^(https?:)?\/\//.test(u))).toEqual([]);
    const libs = recursos.filter(u => u.startsWith('libs/'));
    expect(libs.length).toBeGreaterThanOrEqual(5);
    expect(libs.filter(u => !fs.existsSync(path.join(PUBLIC, u)))).toEqual([]);
    // las fuentes que pide el CSS de Font Awesome
    const fa = fs.readFileSync(path.join(PUBLIC, 'libs/fontawesome/css/all.min.css'), 'utf8');
    const woff2 = [...new Set([...fa.matchAll(/url\(\.\.\/webfonts\/([^)]+\.woff2)\)/g)].map(m => m[1]))];
    expect(woff2.filter(f => !fs.existsSync(path.join(PUBLIC, 'libs/fontawesome/webfonts', f)))).toEqual([]);
});
