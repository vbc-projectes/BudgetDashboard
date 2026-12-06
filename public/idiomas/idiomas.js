class GestorIdiomas {
    constructor() {
        this.idiomaActual = localStorage.getItem('idioma') || 'es';
        this.idiomas = ['es', 'en', 'pt', 'fr', 'eu', 'ca'];
        this.inicializar();
    }

    inicializar() {
        console.debug('🌐 Inicializando gestor de idiomas');
        this.aplicarIdioma(this.idiomaActual);
        this.setupSelectores();
    }

    aplicarIdioma(idioma) {
        if (!this.idiomas.includes(idioma)) {
            console.warn(`⚠️ Idioma ${idioma} no disponible, usando español`);
            idioma = 'es';
        }

        this.idiomaActual = idioma;
        document.documentElement.lang = idioma;
        localStorage.setItem('idioma', idioma);

        console.debug(`📝 Aplicando idioma: ${idioma}`);

        // Actualizar todos los elementos con data-i18n
        this.actualizarTraduccionesHTML();

        // Disparar evento
        document.dispatchEvent(new CustomEvent('idiomaActualizado', {
            detail: { idioma }
        }));
    }

    actualizarTraduccionesHTML() {
        // Elementos de texto
        document.querySelectorAll('[data-i18n]').forEach(elemento => {
            const clave = elemento.getAttribute('data-i18n');
            const texto = this.obtenerTexto(clave);
            
            if (elemento.tagName === 'INPUT' || elemento.tagName === 'TEXTAREA') {
                elemento.placeholder = texto;
            } else {
                // Preservar el icono en cualquier elemento, no solo en <button>:
                // antes, un <label>/<h3> con <i> perdía el icono al traducirse
                // (por eso "Moneda:" salía sin icono mientras Tema/Idioma
                // parecían tenerlo — en realidad era un emoji dentro del texto).
                const icono = elemento.querySelector(':scope > i');
                if (icono) {
                    elemento.innerHTML = `${icono.outerHTML} ${texto}`;
                } else {
                    elemento.textContent = texto;
                }
            }
        });

        // Atributos de título
        document.querySelectorAll('[data-i18n-title]').forEach(elemento => {
            const clave = elemento.getAttribute('data-i18n-title');
            elemento.title = this.obtenerTexto(clave);
        });

        // Atributos alt
        document.querySelectorAll('[data-i18n-alt]').forEach(elemento => {
            const clave = elemento.getAttribute('data-i18n-alt');
            elemento.alt = this.obtenerTexto(clave);
        });

        // Atributos aria-label
        document.querySelectorAll('[data-i18n-aria-label]').forEach(elemento => {
            const clave = elemento.getAttribute('data-i18n-aria-label');
            elemento.setAttribute('aria-label', this.obtenerTexto(clave));
        });

        // Atributos placeholder
        document.querySelectorAll('[data-i18n-placeholder]').forEach(elemento => {
            const clave = elemento.getAttribute('data-i18n-placeholder');
            elemento.placeholder = this.obtenerTexto(clave);
        });

        console.debug('✅ Traducciones aplicadas al HTML');
    }

    /** Valor de `clave` (con puntos) en `idioma`, o undefined si no existe. */
    buscar(idioma, clave) {
        let valor = TRADUCCIONES[idioma];
        for (const parte of clave.split('.')) {
            if (!valor || typeof valor !== 'object') return undefined;
            valor = valor[parte];
        }
        return typeof valor === 'string' && valor ? valor : undefined;
    }

    /**
     * Texto de `clave` en el idioma activo; si falta, en español; si tampoco
     * existe, `fallback` (o la propia clave).
     */
    traducir(clave, fallback) {
        if (typeof TRADUCCIONES === 'undefined') return fallback ?? clave;
        const valor = this.buscar(this.idiomaActual, clave) ?? this.buscar('es', clave);
        if (valor !== undefined) return valor;
        console.warn(`⚠️ Clave no encontrada: ${clave} en idioma ${this.idiomaActual}`);
        return fallback ?? clave;
    }

    /** Como traducir() sin respaldo: devuelve la clave si no hay traducción. */
    obtenerTexto(clave) {
        return this.traducir(clave);
    }

    cambiarIdioma(idioma) {
        console.debug(`🔄 Cambiando idioma a: ${idioma}`);
        this.aplicarIdioma(idioma);
    }

    setupSelectores() {
        // El selector vive en la pestaña ajustes (carga diferida) — se vincula en initAjustes()
        const languageSelect = document.getElementById('languageSelect');
        if (languageSelect) {
            languageSelect.value = this.idiomaActual;
            languageSelect.addEventListener('change', (e) => {
                this.cambiarIdioma(e.target.value);
                console.debug(`✅ Idioma cambiado a: ${e.target.value}`);
            });
            console.debug('✅ Selector de idiomas vinculado');
        }
    }

    obtenerIdiomas() {
        return this.idiomas;
    }

    getIdioma() {
        return this.idiomaActual;
    }
}

// Instancia global
// `var` (no `let`): tiene que ser window.gestorIdiomas para los módulos que lo buscan ahí (BUG-28)
var gestorIdiomas;

/**
 * Traducción con respaldo, usable desde cualquier módulo aunque el gestor aún
 * no exista: idioma activo → español → `fallback` → clave.
 */
function traducir(clave, fallback) {
    return gestorIdiomas ? gestorIdiomas.traducir(clave, fallback) : (fallback ?? clave);
}

// Inicializar cuando esté listo
document.addEventListener('DOMContentLoaded', () => {
    if (typeof TRADUCCIONES === 'undefined') {
        console.error('❌ Error: TRADUCCIONES no está cargado');
        return;
    }
    gestorIdiomas = new GestorIdiomas();
});

// Si el script se carga después del DOMContentLoaded
if (document.readyState !== 'loading') {
    if (typeof TRADUCCIONES !== 'undefined') {
        gestorIdiomas = new GestorIdiomas();
    }
}