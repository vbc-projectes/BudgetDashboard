/**
 * SEG-04 / SEG-05: los campos que escribe el usuario o que llegan de un CSV
 * externo (conceptos bancarios, tickers, empresas, nombres de categoría, notas…)
 * no pueden acabar en HTML sin pasar por TabTextUtils.escapeHtml.
 *
 * Comprobación estática: recorre las plantillas `...` y las concatenaciones con
 * etiquetas HTML de public/ y falla si interpolan uno de esos campos sin escapar.
 */
const fs = require('fs');
const path = require('path');

const PUBLIC = path.join(__dirname, '../public');
const CAMPOS = ['ticker', 'empresa', 'concepto', 'nombre', 'descripcion', 'notas', 'categoria', 'isin', 'icono', 'importeOriginal', 'errores'];
const CAMPO_RE = new RegExp(`(?:\\.|\\b)(?:${CAMPOS.join('|')})\\b`);
const ESCAPADO_RE = /^\s*(?:escapeHtml|esc|escH|escHtml|escAttr|escHucha|traducir|_esc|escaparHtml|window\.TabTextUtils\.escapeHtml|global\.TabTextUtils\.escapeHtml|TabTextUtils\.escapeHtml|this\.escapeHtml|UI\.(?:progreso|insignia|pildora))\s*\(/;

function ficheros(dir, out = []) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (!['libs', 'idiomas'].includes(e.name)) ficheros(p, out); }
        else if (p.endsWith('.js')) out.push(p);
    }
    return out;
}

function sinEscapar(src) {
    const fallos = [];
    const linea = (i) => src.slice(0, i).split('\n').length;
    // 1) Plantillas con HTML: `...<td>${x.campo}</td>...`
    const tpl = /`((?:\\.|[^`\\])*)`/gs;
    let m;
    while ((m = tpl.exec(src))) {
        if (!/<[a-zA-Z]/.test(m[1])) continue;
        for (const i of m[1].matchAll(/\$\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
            const expr = i[1];
            if (CAMPO_RE.test(expr) && !ESCAPADO_RE.test(expr) && !/\.length\b|\.count\b|\.toFixed\(|formatCurrency\(|_fmt\w*\(|\?\s*'[^']*'\s*:\s*'[^']*'\s*$/.test(expr)) {
                fallos.push(`${linea(m.index)}: \${${expr.trim()}}`);
            }
        }
    }
    // 2) Concatenaciones: '<td>' + x.campo + '</td>'
    const concat = /'[^'\n]*<[a-zA-Z][^'\n]*'\s*\+\s*\(?\s*([A-Za-z_$][\w$.]*(?:\s*\|\|\s*'[^']*')?)\s*\)?/g;
    while ((m = concat.exec(src))) {
        if (CAMPO_RE.test(m[1]) && !/^(?:traducir|esc\w*|_esc)$/.test(m[1])) fallos.push(`${linea(m.index)}: + ${m[1]}`);
    }
    return fallos;
}

test('ningún campo de usuario se inserta en HTML sin escapar', () => {
    const informe = {};
    for (const f of ficheros(PUBLIC)) {
        const fallos = sinEscapar(fs.readFileSync(f, 'utf8'));
        if (fallos.length) informe[path.relative(PUBLIC, f).replace(/\\/g, '/')] = fallos;
    }
    expect(informe).toEqual({});
});

test('el detector encuentra los patrones inseguros', () => {
    expect(sinEscapar('el.innerHTML = `<td>${op.empresa}</td>`;')).toHaveLength(1);
    expect(sinEscapar("html = '<td>' + (a.categoria || '') + '</td>';")).toHaveLength(1);
    expect(sinEscapar('el.innerHTML = `<td>${_esc(op.empresa)}</td>`;')).toHaveLength(0);
    // Las piezas de window.UI que escapan su texto (componentes.js)
    expect(sinEscapar('el.innerHTML = `<li>${UI.progreso(pct, { etiqueta: c.nombre })}</li>`;')).toHaveLength(0);
});
