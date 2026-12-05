/**
 * Lo que la importación bancaria recuerda entre sesiones, por usuario
 * (ARQ-09, antes dentro de importacion.core.js):
 * - presets de mapeo de columnas de cada banco;
 * - la categoría elegida para cada concepto, por tipo (gasto/ingreso).
 *
 * CAL-11: las claves llevan el usuario (UserStorage); lo guardado antes sin
 * usuario pasa al primero que abre Importación.
 */
(function (global) {
    const PRESETS = 'importacionBancaria.presets.v1';
    const REVISION = 'importacionBancaria.conceptCategoryReview.v1';

    function clave(base) {
        UserStorage.adoptarLegado(base);
        return UserStorage.clave(base);
    }

    function leer(base, porDefecto) {
        try {
            const raw = global.localStorage.getItem(clave(base));
            return raw ? JSON.parse(raw) : porDefecto;
        } catch (_) {
            return porDefecto; // JSON dañado: se empieza de cero
        }
    }

    function guardar(base, valor) {
        global.localStorage.setItem(clave(base), JSON.stringify(valor));
    }

    const esObjeto = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

    global.ImportacionPersistencia = {
        obtenerPresets() {
            const v = leer(PRESETS, []);
            return Array.isArray(v) ? v : [];
        },

        guardarPresets(presets) {
            guardar(PRESETS, Array.isArray(presets) ? presets : []);
        },

        /** { gasto: { concepto: categoriaId }, ingreso: {...} } */
        obtenerRevision() {
            const v = leer(REVISION, {});
            return esObjeto(v) ? v : {};
        },

        /**
         * Recuerda la categoría elegida para cada concepto.
         * @param categoriasSeleccionadas { conceptoKey: categoriaId }
         * @param metaConceptos { conceptoKey: { tipo } }
         */
        recordarCategorias(categoriasSeleccionadas = {}, metaConceptos = {}) {
            const revision = this.obtenerRevision();
            Object.entries(categoriasSeleccionadas).forEach(([conceptoKey, categoriaId]) => {
                const tipo = metaConceptos?.[conceptoKey]?.tipo;
                if (!tipo || !categoriaId) return;
                if (!revision[tipo]) revision[tipo] = {};
                revision[tipo][conceptoKey] = Number(categoriaId);
            });
            guardar(REVISION, revision);
        }
    };
}(window));
