/**
 * Directiva de interfaz (fase de UI de la auditoría): que no vuelvan los
 * estilos sueltos. Las reglas están explicadas en public/styles/05-componentes.css
 * y el catálogo de piezas, en el libro de estilo (public/libro/).
 *
 * - Sin atributos style (ni en HTML ni en el HTML que pinta JavaScript), sin
 *   cssText y sin setAttribute('style'): la CSP no permite estilos en línea.
 * - Los colores solo se escriben en styles/00-tokens.css (y los temas en
 *   Temas/temas.js); el resto usa var(--token) o UI.token().
 * - Las capas (z-index de 10 en adelante) son variables --z-*.
 * - Mostrar y ocultar es el atributo hidden, no style.display.
 * - Sin !important salvo [hidden] y el tamaño de los <canvas> de Chart.js.
 * - Cada var(--x) que se usa está declarada en alguna hoja o la pone el código.
 */
const fs = require('fs');
const path = require('path');

const PUBLIC = path.join(__dirname, '../public');
const TOKENS = path.join(PUBLIC, 'styles/00-tokens.css');
const TEMAS = path.join(PUBLIC, 'Temas/temas.js');
const COMPONENTES = path.join(PUBLIC, 'js/ui/componentes.js');

function ficheros(dir, ext) {
    const out = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) {
            if (e.name !== 'libs') out.push(...ficheros(p, ext));
        } else if (ext.includes(path.extname(e.name))) {
            out.push(p);
        }
    }
    return out;
}

const rel = (f) => path.relative(PUBLIC, f).replace(/\\/g, '/');
const leer = (f) => fs.readFileSync(f, 'utf8');
const CODIGO = ficheros(PUBLIC, ['.js', '.html']);
const HOJAS = ficheros(path.join(PUBLIC, 'styles'), ['.css']).concat(ficheros(PUBLIC, ['.css']).filter(f => !f.includes(`${path.sep}styles${path.sep}`)));

/** Líneas de `texto` donde casa `re`, como "nº: línea" */
function buscar(texto, re, excepto = () => false) {
    const fallos = [];
    texto.split(/\r?\n/).forEach((linea, i) => {
        re.lastIndex = 0;
        if (re.test(linea) && !excepto(linea)) fallos.push(`${i + 1}: ${linea.trim().slice(0, 120)}`);
    });
    return fallos;
}

function informe(lista, re, excepto) {
    const r = {};
    for (const f of lista) {
        const fallos = buscar(leer(f), re, excepto);
        if (fallos.length) r[rel(f)] = fallos;
    }
    return r;
}

// Comentarios fuera, para que la documentación pueda nombrar lo que prohíbe
const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '');

const COLOR_RE = /(?<![&\w])#[0-9a-fA-F]{3,8}\b(?![\w-])|\b(?:rgba?|hsla?)\(\s*\d/;

test('sin atributos style, cssText ni setAttribute("style")', () => {
    const r = {};
    for (const f of CODIGO) {
        const fallos = buscar(sinComentarios(leer(f)), /\bstyle\s*=\s*\\?["'`]|cssText|setAttribute\(\s*['"`]style/i);
        if (fallos.length) r[rel(f)] = fallos;
    }
    expect(r).toEqual({});
});

test('mostrar y ocultar con hidden, no con style.display', () => {
    expect(informe(CODIGO, /\.style\.display\b/)).toEqual({});
});

test('estilos desde JavaScript solo en componentes.js (data-ancho/alto/color) y en los temas', () => {
    const lista = CODIGO.filter(f => f !== COMPONENTES && f !== TEMAS);
    expect(informe(lista, /\.style\.[a-zA-Z]+\s*=(?!=)|\.style\.setProperty\(/)).toEqual({});
});

test('ningún color literal fuera de 00-tokens.css y de los temas', () => {
    const hojas = informe(HOJAS.filter(f => f !== TOKENS), COLOR_RE);
    const r = {};
    for (const f of CODIGO.filter(f => f !== TEMAS)) {
        const fallos = buscar(sinComentarios(leer(f)), COLOR_RE, (l) =>
            // El color del navegador en móvil (<meta theme-color>) y el valor
            // inicial de un <input type="color">: son datos, no estilo
            /name="theme-color"/.test(l) || /type="color"[^>]*value="#[0-9a-fA-F]{6}"/.test(l));
        if (fallos.length) r[rel(f)] = fallos;
    }
    expect({ ...hojas, ...r }).toEqual({});
});

test('las capas (z-index ≥ 10) son variables --z-*', () => {
    expect(informe(HOJAS, /z-index\s*:\s*-?\d{2,}/)).toEqual({});
    expect(informe(CODIGO, /zIndex\s*=|z-index\s*:\s*\d/)).toEqual({});
});

test('!important solo en [hidden] y en los <canvas> de Chart.js (que ponen su tamaño en línea)', () => {
    const r = {};
    for (const f of HOJAS) {
        const css = leer(f).replace(/\/\*[\s\S]*?\*\//g, '');
        for (const m of css.matchAll(/([^{}]+)\{([^{}]*!important[^{}]*)\}/g)) {
            const selector = m[1].trim().replace(/\s+/g, ' ');
            if (/^\[hidden\]$/.test(selector) || selector.split(',').every(s => /\bcanvas\b/.test(s))) continue;
            (r[rel(f)] = r[rel(f)] || []).push(selector);
        }
    }
    expect(r).toEqual({});
});

/** Reglas de una hoja: [{ contexto, selectores }] (contexto = @media y reglas que la anidan) */
function reglasDe(css) {
    const out = [];
    const texto = css.replace(/\/\*[\s\S]*?\*\//g, '');
    let i = 0;
    const bloque = (contexto) => {
        let preludio = '';
        while (i < texto.length) {
            const c = texto[i++];
            if (c === '{') {
                const p = preludio.trim().replace(/\s+/g, ' ');
                preludio = '';
                if (/^@(-\w+-)?keyframes/.test(p)) { let n = 1; while (n && i < texto.length) { const d = texto[i++]; if (d === '{') n++; else if (d === '}') n--; } continue; }
                if (!p.startsWith('@')) out.push({ contexto: contexto.join(' | '), selectores: p.split(/,(?![^(]*\))/).map(s => s.trim()).sort().join(', ') });
                bloque([...contexto, p]);
            } else if (c === '}') return;
            else if (c === ';') preludio = '';
            else preludio += c;
        }
    };
    bloque([]);
    return out;
}

test('cada lista de selectores tiene una sola regla por contexto (sin pasadas que reescriben reglas)', () => {
    const vistas = new Map();
    const repetidas = [];
    for (const f of ficheros(path.join(PUBLIC, 'styles'), ['.css'])) {
        for (const r of reglasDe(leer(f))) {
            const k = `${r.contexto} ¦ ${r.selectores}`;
            if (vistas.has(k)) repetidas.push(`${rel(f)}: ${r.selectores} (ya en ${vistas.get(k)})`);
            else vistas.set(k, rel(f));
        }
    }
    expect(repetidas).toEqual([]);
    expect(vistas.size).toBeGreaterThan(500);
});

test('cada var(--x) que se usa está declarada', () => {
    const declaradas = new Set();
    for (const f of HOJAS) for (const m of leer(f).matchAll(/(--[\w-]+)\s*:/g)) declaradas.add(m[1]);
    // Las que pone el código: los temas (setProperty) y componentes.js (--color)
    for (const f of CODIGO) for (const m of leer(f).matchAll(/setProperty\(\s*[`'"](--[\w-]+)/g)) declaradas.add(m[1]);
    // temas.js pone --{success,danger,warning,info}-rgb con una plantilla
    ['success', 'danger', 'warning', 'info'].forEach(c => declaradas.add(`--${c}-rgb`));
    // Un nombre que acaba en "-" se completa al ejecutar ('var(--avatar-' + n + ')')
    const declarada = (n) => declaradas.has(n) || (n.endsWith('-') && [...declaradas].some(d => d.startsWith(n)));

    const r = {};
    for (const f of [...HOJAS, ...CODIGO]) {
        const faltan = new Set();
        const texto = sinComentarios(leer(f));
        for (const m of texto.matchAll(/var\(\s*(--[\w-]+)/g)) if (!declarada(m[1])) faltan.add(m[1]);
        for (const m of texto.matchAll(/(?:token|rgba)\(\s*['"](--[\w-]+)/g)) if (!declarada(m[1])) faltan.add(m[1]);
        if (faltan.size) r[rel(f)] = [...faltan];
    }
    expect(r).toEqual({});
});

test('el detector de colores reconoce lo que debe y respeta las entidades HTML', () => {
    expect(COLOR_RE.test('color: #fff;')).toBe(true);
    expect(COLOR_RE.test("'rgba(0, 0, 0, 0.5)'")).toBe(true);
    expect(COLOR_RE.test('rgba(var(--gray-900-rgb), 0.5)')).toBe(false);
    expect(COLOR_RE.test('&#127942; Mejores')).toBe(false);
    expect(COLOR_RE.test('href="#inicio"')).toBe(false);
});

// El libro de estilo y la versión móvil se ven con las mismas hojas que la app
describe.each([
    ['libro de estilo', 'libro/index.html'],
    ['versión móvil', 'movil/index.html']
])('%s (public/%s)', (_nombre, fichero) => {
    const app = leer(path.join(PUBLIC, 'index.html'));
    const pagina = leer(path.join(PUBLIC, fichero));
    const hojas = (html) => [...html.matchAll(/<link rel="stylesheet" href="(?:\.\.\/)?(styles\/[^"]+)"/g)].map(m => m[1]);
    const dialogo = (html) => (html.match(/<div id="customModal"[\s\S]*?\n<\/div>/) || [''])[0].replace(/\r\n/g, '\n');

    test('carga las mismas hojas que la aplicación, en el mismo orden', () => {
        expect(hojas(pagina)).toEqual(hojas(app));
        expect(hojas(pagina).length).toBeGreaterThan(0);
    });

    test('el diálogo de customModal.js tiene el mismo marcado que en index.html', () => {
        expect(dialogo(pagina)).not.toBe('');
        expect(dialogo(pagina)).toBe(dialogo(app));
    });

    test('lleva la misma CSP que la aplicación', () => {
        const { CSP } = require('../src/config/csp');
        expect(pagina).toContain(`<meta http-equiv="Content-Security-Policy" content="${CSP}">`);
    });
});
