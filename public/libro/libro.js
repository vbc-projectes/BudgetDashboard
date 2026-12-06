/**
 * Libro de estilo: catálogo vivo de tokens y componentes.
 *
 * No copia nada de la aplicación: carga sus mismas hojas (styles/*.css), su
 * gestor de temas y js/ui/componentes.js. Los tokens se leen de la hoja
 * 00-tokens.css en ejecución y el código que se enseña bajo cada ejemplo es
 * el HTML del propio ejemplo, así que el libro no puede quedarse desfasado.
 */
(function () {
    'use strict';

    const UI = window.UI;
    const $ = (sel, raiz = document) => raiz.querySelector(sel);

    // customModal.js traduce con traducir(); el libro no carga los idiomas
    if (typeof window.traducir !== 'function') window.traducir = (clave, respaldo) => respaldo ?? clave;

    // ---------- Tokens ----------
    function leerTokens() {
        const hoja = [...document.styleSheets].find(h => (h.href || '').endsWith('/styles/00-tokens.css'));
        const raiz = hoja && [...hoja.cssRules].find(r => r.selectorText === ':root');
        if (!raiz) return [];
        const nombres = [];
        for (let i = 0; i < raiz.style.length; i++) {
            if (raiz.style[i].startsWith('--')) nombres.push(raiz.style[i]);
        }
        return nombres;
    }

    // [título, filtro, tipo de muestra]
    const GRUPOS = [
        ['Marca (cambia con el tema)', n => /^--(primary|primary-dark|success|danger|danger-dark|warning|info|info-dark|light|bg-primary|bg-primary-dark)$/.test(n), 'color'],
        ['Estado suave', n => /-soft$/.test(n), 'color'],
        ['Neutros', n => /^--gray-\d+$/.test(n), 'color'],
        ['Texto', n => /^--text-(primary|secondary|tertiary|muted|inverse|on-warning|success|warning|danger)$/.test(n), 'color'],
        ['Superficies y bordes', n => /^--(bg-white|surface|border-light|border-medium|overlay)/.test(n), 'color'],
        ['Degradados', n => /^--gradient-/.test(n), 'color'],
        ['Series de gráficos', n => /^--serie-/.test(n), 'color'],
        ['Perfiles y avatares', n => /^--(perfiles-(fondo|acento)|avatar-\d+)$/.test(n), 'color'],
        ['Espaciado', n => /^--spacing-/.test(n), 'espacio'],
        ['Tipografía', n => /^--text-(xs|sm|base|md|lg|xl|2xl)$/.test(n), 'texto'],
        ['Bordes redondeados', n => /^--border-radius/.test(n), 'radio'],
        ['Sombras', n => /^--shadow-/.test(n), 'sombra'],
        ['Capas (de abajo arriba)', n => /^--z-/.test(n), 'capa'],
    ];

    const MUESTRA = {
        color: '<span class="libro-token__color"></span>',
        espacio: '<span class="libro-token__espacio"></span>',
        texto: '<span class="libro-token__texto">Aa</span>',
        radio: '<span class="libro-token__radio"></span>',
        sombra: '<span class="libro-token__sombra"></span>',
        capa: '<span class="libro-token__capa">z</span>'
    };

    const valor = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

    function pintarTokens() {
        const cont = $('#libroTokens');
        const nombres = leerTokens();
        const usados = new Set();
        let html = '';
        for (const [titulo, filtro, tipo] of GRUPOS) {
            const lista = nombres.filter(n => filtro(n) && !usados.has(n));
            if (!lista.length) continue;
            lista.forEach(n => usados.add(n));
            html += '<section class="libro-grupo"><h3>' + UI.esc(titulo) + '</h3><div class="libro-tokens">' +
                lista.map(n =>
                    // data-color acepta cualquier var(--token): componentes.js lo pone en --color
                    '<div class="libro-token" data-token="' + UI.esc(n) + '" data-color="var(' + UI.esc(n) + ')">' +
                    MUESTRA[tipo] + '<code>' + UI.esc(n) + '</code><span class="libro-token__valor"></span></div>'
                ).join('') + '</div></section>';
        }
        const resto = nombres.filter(n => !usados.has(n) && !/-rgb$/.test(n));
        if (resto.length) html += '<p class="nota mt-15">Otros: ' + resto.map(UI.esc).join(', ') + '</p>';
        cont.innerHTML = html;
        actualizarValores();
    }

    function actualizarValores() {
        document.querySelectorAll('.libro-token').forEach(f => {
            $('.libro-token__valor', f).textContent = valor(f.dataset.token);
        });
    }

    // ---------- Ejemplos pintados por js/ui/componentes.js ----------
    const DEMOS = {
        pildoras: () => [
            UI.pildora('2025', { activa: true, atributos: { 'data-libro': 'pildora' } }),
            UI.pildora('2026', { atributos: { 'data-libro': 'pildora' } }),
            UI.pildora('Ingresos', { tono: 'exito', activa: true, atributos: { 'data-libro': 'pildora' } }),
            UI.pildora('Gastos', { tono: 'peligro', atributos: { 'data-libro': 'pildora' } }),
            UI.pildora('Ahorro', { tono: 'info', atributos: { 'data-libro': 'pildora' } })
        ].join(' '),
        insignias: () => [['Auto', 'info'], ['Manual', 'aviso'], ['100% ✓', 'exito'], ['>999% ⚠', 'peligro'], ['Neutra', '']]
            .map(([t, tono]) => UI.insignia(t, tono)).join(' '),
        progreso: () => [
            UI.progreso(35),
            UI.progreso(82, { tono: 'aviso' }),
            UI.progreso(100, { tono: 'peligro' }),
            UI.progreso(20, { tono: 'apagado' }),
            UI.progreso(60, { color: 'var(--serie-6)' })
        ].join(''),
        categorias: () => UI.listaCategorias({ Vivienda: 700, Comida: 320, Transporte: 110, Ocio: 90, Otros: 30 }),
        leyenda: () => UI.leyenda([
            { color: 'var(--danger)', texto: '▼ Compra' },
            { color: 'var(--success)', texto: '▲ Venta' },
            { color: 'var(--serie-3)', texto: '★ Dividendo' }
        ]),
        series: () => UI.leyenda(Array.from({ length: 10 }, (_, i) => ({ color: 'var(--serie-' + (i + 1) + ')', texto: '--serie-' + (i + 1) }))
            .concat({ color: 'var(--serie-resto)', texto: '--serie-resto' })),
        tablaCompacta: () =>
            '<table class="tabla-compacta"><thead><tr><th>Categoría</th><th class="num">Límite/mes</th></tr></thead><tbody>' +
            '<tr class="fila-grupo"><td colspan="2">Con límite (1)</td></tr>' +
            '<tr class="is-destacada"><td>Comida</td><td class="num">300,00 €</td></tr>' +
            '<tr class="fila-grupo"><td colspan="2">Sin límite (0)</td></tr>' +
            UI.filaVacia(2, 'Sin cambios registrados') + '</tbody></table>'
    };

    function pintarDemos() {
        document.querySelectorAll('[data-demo]').forEach(el => {
            const f = DEMOS[el.dataset.demo];
            if (f) el.innerHTML = f();
        });
        // El código de cada ejemplo es su propio HTML
        document.querySelectorAll('.libro-ejemplo').forEach(ej => {
            const vista = $('.libro-ejemplo__vista', ej);
            const codigo = $('.libro-ejemplo__codigo code', ej);
            if (vista && codigo) codigo.textContent = formatear(vista.innerHTML);
        });
    }

    // Una etiqueta por línea, sangrada por nivel; <td>texto</td> queda en una
    const VACIA = /^<(input|br|img|hr|meta|link|source)\b/i;
    function formatear(html) {
        const piezas = html.replace(/>\s+</g, '><').trim().split(/(<[^>]+>)/).map(p => p.trim()).filter(Boolean);
        const lineas = [];
        let nivel = 0;
        for (let i = 0; i < piezas.length; i++) {
            const p = piezas[i];
            const sangria = '  '.repeat(nivel);
            if (p.startsWith('</')) {
                nivel = Math.max(0, nivel - 1);
                lineas.push('  '.repeat(nivel) + p);
            } else if (p.startsWith('<') && !VACIA.test(p) && !p.endsWith('/>')) {
                const texto = piezas[i + 1];
                const cierre = piezas[i + 2];
                if (texto && !texto.startsWith('<') && cierre && cierre.startsWith('</')) {
                    lineas.push(sangria + p + texto + cierre);
                    i += 2;
                } else if (texto && texto.startsWith('</')) {
                    lineas.push(sangria + p + texto);
                    i += 1;
                } else {
                    lineas.push(sangria + p);
                    nivel++;
                }
            } else {
                lineas.push(sangria + p);
            }
        }
        return lineas.join('\n');
    }

    // ---------- Acciones de los ejemplos ----------
    function enlazarAcciones() {
        // .segmentos y .chips de ejemplo: marcar la opción pulsada
        document.addEventListener('click', (e) => {
            const opcion = e.target.closest('[data-libro-grupo] > [aria-pressed]');
            if (!opcion) return;
            opcion.parentElement.querySelectorAll('[aria-pressed]').forEach(o => o.setAttribute('aria-pressed', String(o === opcion)));
        });
        // .contador de ejemplo: − y + dentro de data-min / data-max
        document.addEventListener('click', (e) => {
            const boton = e.target.closest('[data-libro-contador] [data-paso]');
            if (!boton) return;
            const contador = boton.closest('[data-libro-contador]');
            const valor = contador.querySelector('.contador__valor');
            const n = Math.min(Number(contador.dataset.max), Math.max(Number(contador.dataset.min), Number(valor.textContent) + Number(boton.dataset.paso)));
            valor.textContent = n;
            contador.querySelector('[data-paso="-1"]').disabled = n <= Number(contador.dataset.min);
            contador.querySelector('[data-paso="1"]').disabled = n >= Number(contador.dataset.max);
        });
        const movimientos = $('#libroMovimientos');
        UI.deslizable(movimientos, {
            // En el libro la fila vuelve sola: es un ejemplo
            alBorrar: (fila) => {
                window.showToast('Movimiento borrado', 'info', 3000,
                    { accion: { texto: 'Deshacer', alPulsar: () => UI.restaurarDeslizable(fila) } });
                setTimeout(() => UI.restaurarDeslizable(fila), 3200);
            }
        });
        document.addEventListener('click', (e) => {
            const b = e.target.closest('[data-libro]');
            if (!b) return;
            switch (b.dataset.libro) {
                case 'toast': window.showToast('Ejemplo de aviso (' + b.dataset.tipo + ')', b.dataset.tipo); break;
                case 'toast-accion':
                    window.showToast('Movimiento borrado', 'info', 5000,
                        { accion: { texto: 'Deshacer', alPulsar: () => window.showToast('Deshecho', 'success') } });
                    break;
                case 'hoja': UI.abrirModal($('#libroHoja')); break;
                case 'confirmar': window.showConfirm('¿Seguro que quieres borrarlo?'); break;
                case 'modal': UI.abrirModal($('#libroModal')); break;
                case 'grafico': UI.estadoGrafico($('#libroGrafico'), b.dataset.estado); break;
                case 'panel':
                    UI.abrirPanel('Panel lateral',
                        '<p class="nota">El contenido es HTML; los botones con data-accion llaman a las acciones que se pasan.</p>' +
                        '<div class="pie-acciones"><button type="button" data-accion="saludar">Acción</button></div>',
                        { acciones: { saludar: () => window.showToast('Acción del panel', 'success') } });
                    break;
                case 'pildora': {
                    const activa = !b.classList.contains('is-activa');
                    b.classList.toggle('is-activa', activa);
                    b.setAttribute('aria-pressed', String(activa));
                    break;
                }
            }
        });
    }

    // ---------- Temas ----------
    function enlazarTemas() {
        const sel = $('#libroTema');
        Object.entries(TEMAS).forEach(([id, t]) => {
            const o = document.createElement('option');
            o.value = id;
            o.textContent = t.nombre;
            sel.appendChild(o);
        });
        sel.value = gestorTemas.obtenerTemaActual() || GestorTemas.DEFAULT_THEME;
        sel.addEventListener('change', () => {
            // aplicarTema, no cambiarTema: mirar un tema en el libro no cambia el de la aplicación
            gestorTemas.aplicarTema(sel.value);
            actualizarValores();
        });
    }

    function iniciar() {
        pintarTokens();
        pintarDemos();
        enlazarAcciones();
        enlazarTemas();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();
