/**
 * SEG-06 / SEG-07: una sola CSP (src/config/csp.js) para web y Electron,
 * sin CDN y sin 'unsafe-inline' (ni en scripts ni en estilos).
 */
const fs = require('fs');
const path = require('path');
const { CSP } = require('../src/config/csp');
const { securityMiddleware } = require('../src/middleware');

const PUBLIC = path.join(__dirname, '../public');
const html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');

function ficheros(dir, ext, out = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'libs') ficheros(p, ext, out); } else if (ext.test(e.name)) out.push(p);
    }
    return out;
}

test('la cabecera web y el <meta> de Electron llevan la misma política', () => {
    const res = { header: jest.fn() };
    securityMiddleware({ method: 'GET', headers: {} }, res, () => {});
    expect(res.header).toHaveBeenCalledWith('Content-Security-Policy', CSP);
    const meta = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
    expect(meta && meta[1]).toBe(CSP);
});

test('scripts solo de la propia app: sin CDN ni unsafe-inline/eval', () => {
    const script = CSP.split('; ').find(d => d.startsWith('script-src'));
    expect(script).toBe("script-src 'self'");
    expect(CSP).not.toMatch(/https?:/);
});

test('estilos solo de las hojas de la app: sin unsafe-inline', () => {
    const estilo = CSP.split('; ').find(d => d.startsWith('style-src'));
    expect(estilo).toBe("style-src 'self'");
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

test('ningún HTML ni JS del frontend usa manejadores en línea ni <script> en línea', () => {
    const malos = [];
    for (const f of ficheros(PUBLIC, /\.(html|js)$/)) {
        const s = fs.readFileSync(f, 'utf8');
        const rel = path.relative(PUBLIC, f);
        for (const m of s.matchAll(/\son(click|change|input|submit|load|error|keydown|keyup|focus|blur|mouseover)=["']/gi)) malos.push(`${rel}: on${m[1]}=`);
        if (/\.html$/.test(f) && /<script(?![^>]*\bsrc=)[^>]*>/i.test(s)) malos.push(`${rel}: <script> en línea`);
        if (/javascript:/i.test(s)) malos.push(`${rel}: javascript:`);
    }
    expect(malos).toEqual([]);
});
