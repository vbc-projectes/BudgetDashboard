/**
 * Importación bancaria: secciones del asistente y su barra de pasos
 * (ARQ-09, antes dentro de importacion.core.js). Solo toca la página; la
 * sección actual la guarda importacion.core.js en su estado.
 */
(function (global) {
    if (global.ImportacionWizard) return;

    // Pasos en orden, con el id de su sección
    const SECCIONES = {
        archivos: 'archivosSection',
        upload: 'uploadSection',
        mapeo: 'mapeoSection',
        seleccionConceptos: 'seleccionConceptosSection',
        seleccionCategorias: 'seleccionCategoriasSection',
        analisis: 'analisisSection'
    };
    const PASOS = Object.keys(SECCIONES);

    /** Marca el paso actual y los anteriores como hechos. */
    function marcarPaso(seccion) {
        const actual = PASOS.indexOf(seccion);
        document.querySelectorAll('#importWizard .wizard-step').forEach((paso) => {
            const idx = PASOS.indexOf(paso.dataset.step);
            paso.classList.toggle('active', paso.dataset.step === seccion);
            paso.classList.toggle('done', idx >= 0 && idx < actual);
        });
    }

    /** Deja visible solo la sección pedida y marca su paso. */
    function mostrar(seccion) {
        for (const [clave, id] of Object.entries(SECCIONES)) {
            const el = document.getElementById(id);
            if (el) el.hidden = clave !== seccion;
        }
        // Los gráficos del análisis se miden de nuevo al quedar visibles
        if (seccion === 'analisis') setTimeout(() => global.dispatchEvent(new Event('resize')), 100);
        marcarPaso(seccion);
    }

    /** La sección que se ve ahora, o null si no hay ninguna. */
    function seccionVisible() {
        for (const [clave, id] of Object.entries(SECCIONES)) {
            const el = document.getElementById(id);
            if (el && !el.hidden && getComputedStyle(el).display !== 'none') return clave;
        }
        return null;
    }

    global.ImportacionWizard = { mostrar, marcarPaso, seccionVisible };
}(window));
