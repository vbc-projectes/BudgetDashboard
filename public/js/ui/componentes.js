/**
 * Componentes de interfaz que se pintan desde JavaScript.
 *
 * El HTML de cada componente vive aquí y solo aquí: los módulos de las
 * pestañas llaman a UI.pildora(), UI.insignia()… en vez de escribir su propio
 * <span style="…">. Las clases están en styles/05-componentes.css y cada
 * componente tiene su demostración en /libro/.
 *
 * Valores que solo se conocen al pintar (el % de una barra, el color que eligió
 * el usuario para una sub-hucha) no van en style="" —la CSP lo prohíbe—, sino
 * en data-ancho="42" y data-color="#abc". Un MutationObserver los aplica con
 * CSSOM (style.width, --color), que la CSP sí permite.
 */
(function (global) {
    'use strict';

    const esc = (v) => String(v ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

    const COLOR_VALIDO = /^(#[0-9a-f]{3,8}|(rgba?|hsla?)\([\d\s.,%a-z]+\)|var\(--[a-z0-9-]+\))$/i;

    // ---------- data-ancho / data-alto / data-color ----------
    const CON_DATOS = '[data-ancho],[data-alto],[data-color]';
    function aplicarDatos(el) {
        if (el.dataset.ancho !== undefined) {
            const n = Math.max(0, Math.min(100, Number(el.dataset.ancho) || 0));
            el.style.width = n + '%';
        }
        if (el.dataset.alto !== undefined) {
            const n = Math.max(0, Math.min(100, Number(el.dataset.alto) || 0));
            el.style.height = n + '%';
        }
        if (el.dataset.color !== undefined) {
            const c = String(el.dataset.color).trim();
            if (COLOR_VALIDO.test(c)) el.style.setProperty('--color', c);
            else el.style.removeProperty('--color');
        }
    }

    function hidratar(raiz) {
        if (!raiz || raiz.nodeType !== 1) return;
        if (raiz.matches(CON_DATOS)) aplicarDatos(raiz);
        raiz.querySelectorAll(CON_DATOS).forEach(aplicarDatos);
    }

    function observar() {
        hidratar(document.body);
        new MutationObserver((cambios) => {
            for (const c of cambios) {
                if (c.type === 'attributes') aplicarDatos(c.target);
                else c.addedNodes.forEach(hidratar);
            }
        }).observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-ancho', 'data-alto', 'data-color']
        });
    }

    if (typeof document !== 'undefined') {
        if (document.body) observar();
        else document.addEventListener('DOMContentLoaded', observar);
    }

    // ---------- Componentes ----------
    const UI = {
        esc,
        hidratar,

        /** Barra de progreso. tono: 'exito' | 'aviso' | 'peligro' | undefined; color: color propio */
        progreso(pct, { tono, color, etiqueta } = {}) {
            const n = Math.max(0, Math.min(100, Number(pct) || 0));
            const clase = 'progreso' + (tono ? ' progreso--' + tono : '');
            return '<div class="' + clase + '" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(n) + '"' +
                (etiqueta ? ' aria-label="' + esc(etiqueta) + '"' : '') + '>' +
                '<span class="progreso__relleno" data-ancho="' + n.toFixed(1) + '"' +
                (color ? ' data-color="' + esc(color) + '"' : '') + '></span></div>';
        },

        /** Insignia de estado. tono: 'exito' | 'aviso' | 'peligro' | 'info' */
        insignia(texto, tono) {
            return '<span class="insignia' + (tono ? ' insignia--' + tono : '') + '">' + esc(texto) + '</span>';
        },

        /** Píldora conmutable; atributos: { 'data-filter': 'year', … } */
        pildora(texto, { activa = false, tono, atributos = {} } = {}) {
            const attrs = Object.entries(atributos).map(([k, v]) => ' ' + k + '="' + esc(v) + '"').join('');
            const clase = 'pildora' + (tono ? ' pildora--tono tono-' + tono : '') + (activa ? ' is-activa' : '');
            return '<button type="button" class="' + clase + '" aria-pressed="' + activa + '"' + attrs + '>' + esc(texto) + '</button>';
        },

        /**
         * Lista de categorías con su barra de porcentaje (Inicio y Dashboard).
         * valores: { categoria: total }; colores: uno por posición (si no, la paleta).
         */
        listaCategorias(valores, { colores, maximo = 6, vacio = 'Sin datos' } = {}) {
            const entradas = Object.entries(valores || {})
                .map(([categoria, total]) => ({ categoria, total: Number(total) || 0 }))
                .filter(e => e.total > 0)
                .sort((a, b) => b.total - a.total)
                .slice(0, maximo);
            const total = entradas.reduce((acc, e) => acc + e.total, 0);
            if (!entradas.length || total <= 0) return '<p class="inicio-empty">' + esc(vacio) + '</p>';
            const pal = Array.isArray(colores) && colores.length ? colores : UI.paleta();
            return entradas.map((e, i) => {
                const pct = (e.total / total) * 100;
                return '<div class="inicio-categoria-row">' +
                    '<span class="inicio-categoria-name">' + esc(e.categoria) + '</span>' +
                    '<div class="inicio-categoria-bar-wrap">' +
                    '<div class="inicio-categoria-bar" data-ancho="' + Math.max(4, pct).toFixed(1) + '" data-color="' + esc(pal[i % pal.length]) + '"></div>' +
                    '</div>' +
                    '<span class="inicio-categoria-pct">' + pct.toFixed(0) + '%</span>' +
                    '</div>';
            }).join('');
        },

        /** Contenido de un .leyenda: [{ color, texto }] → puntos de color con su texto */
        leyenda(items) {
            return (items || []).map(it =>
                '<span class="leyenda__item"><span class="punto" data-color="' + esc(it.color) + '" aria-hidden="true"></span>' +
                esc(it.texto) + '</span>'
            ).join('');
        },

        /** Fila "sin datos" de una tabla */
        filaVacia(columnas, texto) {
            return '<tr><td colspan="' + Number(columnas) + '" class="vacia">' + esc(texto) + '</td></tr>';
        },

        /** Clase de color según el signo de un importe */
        claseSigno(valor) {
            return Number(valor) >= 0 ? 'text-green' : 'text-red';
        },

        /** Pone la clase de signo a un elemento (quita la contraria) */
        marcarSigno(el, valor) {
            if (!el) return;
            const positivo = Number(valor) >= 0;
            el.classList.toggle('text-green', positivo);
            el.classList.toggle('text-red', !positivo);
        },

        /** Lee un token de 00-tokens.css (para Chart.js, que pinta en canvas y no entiende var()) */
        token(nombre, respaldo = '') {
            const v = getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
            return v || respaldo;
        },

        /** rgba() de un token -rgb: UI.rgba('--gray-900-rgb', 0.9) (para Chart.js) */
        rgba(nombreRgb, alfa = 1) {
            const v = UI.token(nombreRgb);
            return v ? 'rgba(' + v + ', ' + alfa + ')' : 'transparent';
        },

        /** Colores categóricos para series de gráficos (--serie-1 … --serie-10) */
        paleta() {
            const css = getComputedStyle(document.documentElement);
            const colores = [];
            for (let i = 1; i <= 10; i++) {
                const c = css.getPropertyValue('--serie-' + i).trim();
                if (c) colores.push(c);
            }
            return colores.length ? colores : ['gray'];
        },

        /** Color de 'rgb(r, g, b)' o '#rrggbb' con transparencia, para Chart.js */
        conAlfa(color, alfa) {
            const c = String(color).trim();
            let r, g, b;
            const corto = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c);
            const hex = /^#([0-9a-f]{6})$/i.exec(corto ? '#' + corto.slice(1).map(x => x + x).join('') : c);
            const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
            if (hex) [r, g, b] = [0, 2, 4].map(i => parseInt(hex[1].slice(i, i + 2), 16));
            else if (rgb) [r, g, b] = rgb.slice(1, 4).map(Number);
            else return c;
            return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alfa + ')';
        },

        // ---------- Panel lateral ----------
        /**
         * Abre el panel lateral con un título y un HTML. `acciones` responde a
         * los clics en [data-accion] del contenido: { 'quitar': (boton) => … }.
         * [data-accion="cerrar-panel"] lo cierra siempre.
         */
        abrirPanel(titulo, html, { acciones = {} } = {}) {
            let panel = document.getElementById('panelLateral');
            if (!panel) {
                panel = document.createElement('aside');
                panel.id = 'panelLateral';
                panel.className = 'panel-lateral';
                panel.setAttribute('aria-labelledby', 'panelLateralTitulo');
                panel.addEventListener('click', (e) => {
                    const btn = e.target.closest('[data-accion]');
                    if (!btn || !panel.contains(btn)) return;
                    if (btn.dataset.accion === 'cerrar-panel') { UI.cerrarPanel(); return; }
                    const f = panel._acciones && panel._acciones[btn.dataset.accion];
                    if (f) f(btn);
                });
                document.body.appendChild(panel);
            }
            panel._acciones = acciones;
            panel.innerHTML =
                '<div class="panel-lateral__cabecera">' +
                '<h3 id="panelLateralTitulo">' + esc(titulo) + '</h3>' +
                '<button type="button" data-accion="cerrar-panel" class="btn-secondary btn-cerrar" aria-label="Cerrar">✕</button>' +
                '</div>' + html;
            // Un fotograma para que la transición parta de la posición cerrada
            requestAnimationFrame(() => panel.classList.add('is-abierto'));
            return panel;
        },

        cerrarPanel() {
            const panel = document.getElementById('panelLateral');
            if (panel) panel.classList.remove('is-abierto');
        },

        panelAbierto() {
            const panel = document.getElementById('panelLateral');
            return !!(panel && panel.classList.contains('is-abierto'));
        },

        // ---------- Modales de la aplicación (.modal-overlay) ----------
        /**
         * Muestra u oculta un .modal-overlay. Cierra también al pulsar fuera
         * del contenido y con los botones [data-cerrar-modal] que lleve dentro.
         */
        abrirModal(modal) {
            if (!modal) return;
            if (!modal._cierreEnlazado) {
                modal.addEventListener('click', (e) => {
                    if (e.target === modal || e.target.closest('[data-cerrar-modal]')) UI.cerrarModal(modal);
                });
                modal._cierreEnlazado = true;
            }
            modal.hidden = false;
        },

        cerrarModal(modal) {
            if (modal) modal.hidden = true;
        },

        // ---------- Estado de un gráfico (.grafico) ----------
        /**
         * Un .grafico contiene el <canvas> y, opcionalmente, .grafico__estado
         * con data-estado="vacio" o "cargando". estado: 'listo' | 'vacio' | 'cargando'.
         */
        estadoGrafico(contenedor, estado) {
            if (!contenedor) return;
            contenedor.dataset.estado = estado;
            contenedor.querySelectorAll('.grafico__estado').forEach((el) => {
                el.hidden = el.dataset.estado !== estado;
            });
            const canvas = contenedor.querySelector('canvas');
            if (canvas) canvas.hidden = estado !== 'listo';
        },

        // ---------- Filas deslizables (.movimiento) ----------
        /**
         * Deslizar a la izquierda una fila .movimiento de la lista la borra: la
         * fila sale de la pantalla y se llama a alBorrar(fila). Si no llega al
         * umbral (un tercio del ancho), vuelve a su sitio. Un toque sin
         * desplazamiento no hace nada. Solo con el dedo o el ratón (pointer
         * events); el desplazamiento vertical de la página sigue funcionando.
         */
        deslizable(lista, { alBorrar }) {
            if (!lista || lista._deslizable) return;
            lista._deslizable = true;
            let gesto = null;

            const mover = (cuerpo, x) => { cuerpo.style.transform = x ? `translateX(${x}px)` : ''; };

            lista.addEventListener('pointerdown', (e) => {
                const fila = e.target.closest('.movimiento');
                if (!fila || !lista.contains(fila)) return;
                gesto = { fila, cuerpo: fila.querySelector('.movimiento__cuerpo'), x0: e.clientX, y0: e.clientY, dx: 0, horizontal: null };
            });
            lista.addEventListener('pointermove', (e) => {
                if (!gesto || !gesto.cuerpo) return;
                const dx = e.clientX - gesto.x0;
                const dy = e.clientY - gesto.y0;
                if (gesto.horizontal === null && Math.abs(dx) + Math.abs(dy) > 8) {
                    gesto.horizontal = Math.abs(dx) > Math.abs(dy);
                    if (gesto.horizontal) {
                        gesto.fila.classList.add('is-arrastrando');
                        gesto.cuerpo.setPointerCapture?.(e.pointerId);
                    }
                }
                if (!gesto.horizontal) return;
                gesto.dx = Math.min(0, dx);
                mover(gesto.cuerpo, gesto.dx);
            });
            const soltar = () => {
                if (!gesto) return;
                const { fila, cuerpo, dx, horizontal } = gesto;
                gesto = null;
                if (!horizontal || !cuerpo) return;
                fila.classList.remove('is-arrastrando');
                if (-dx > fila.offsetWidth / 3) {
                    mover(cuerpo, -fila.offsetWidth);
                    alBorrar(fila);
                } else {
                    mover(cuerpo, 0);
                }
            };
            lista.addEventListener('pointerup', soltar);
            lista.addEventListener('pointercancel', soltar);
        },

        /** Devuelve a su sitio una fila deslizada (p. ej. al deshacer el borrado). */
        restaurarDeslizable(fila) {
            const cuerpo = fila && fila.querySelector('.movimiento__cuerpo');
            if (cuerpo) cuerpo.style.transform = '';
        }
    };

    global.UI = UI;
})(typeof window !== 'undefined' ? window : globalThis);
