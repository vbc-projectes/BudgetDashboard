/**
 * Impuestos - Versión simplificada usando TransactionManager
 * Delega TODO el CRUD y edición a clase base
 */

async function inicializarTaxes() {
    // Inicializar TransactionManager para impuestos
    const impuestosManager = new TransactionManager({
        entityName: 'impuestos',
        entityNameSingular: 'impuesto',
        categoryType: 'impuestos',
        endpoints: {
            puntuales: 'impuestos_puntuales',
            mensuales: 'impuestos_mensuales',
            delete: {
                puntual: '/delete/impuesto_puntual',
                mensual: '/delete/impuesto_mensual'
            }
        },
        tables: {
            puntuales: '#tabla-impuestos-puntuales tbody',
            mensuales: '#tabla-impuestos-mensuales tbody'
        },
        selects: {
            puntuales: '#cat-impuesto-p',
            mensuales: '#cat-impuesto-m'
        },
        showOldFlag: 'showOldImpuestos'
    });

    // Inicializar manager (esperar a cargar datos y categorías)
    try {
        await impuestosManager.init();
        console.debug('✅ TransactionManager inicializado para impuestos');
    } catch (err) {
        console.error('❌ Error inicializando TransactionManager:', err);
        return;
    }

    // ===== AGREGAR IMPUESTO PUNTUAL =====
    document.getElementById('btnAgregarImpuestoPuntual').onclick = async () => {
        const fecha = document.getElementById('fecha-impuesto-p').value;
        const desc = document.getElementById('desc-impuesto-p').value;
        const monto = parseFloat(document.getElementById('monto-impuesto-p').value);
        const categoria = document.getElementById('cat-impuesto-p').value;

        if (!fecha) return showAlert(impuestosManager.t('impuestos.fechaRequerida', "Fecha requerida"));
        if (!desc) return showAlert(impuestosManager.t('impuestos.descripcionRequerida', "Descripción requerida"));
        if (isNaN(monto) || monto <= 0) return showAlert(impuestosManager.t('impuestos.montoInvalido', "Monto inválido"));
        if (!categoria) return showAlert(impuestosManager.t('impuestos.categoriaRequerida', "Categoría requerida"));

        const notas = document.getElementById('notas-impuesto-p')?.value?.trim() || null;
        await window.TabUiCommonUtils.guardarAlta({
            peticiones: [{ url: '/add/impuesto_puntual', body: { fecha, descripcion: desc, monto, categoria_id: categoria, notas } }],
            limpiar: ['fecha-impuesto-p', 'desc-impuesto-p', 'monto-impuesto-p'],
            recargar: [impuestosManager],
            exito: impuestosManager.t('mensajes.elementoCreado', 'Impuesto guardado')
        });
    };

    // ===== AGREGAR IMPUESTO MENSUAL =====
    document.getElementById('btnAgregarImpuestoMensual').onclick = async () => {
        const desde = document.getElementById('desde-impuesto-m').value;
        const hasta = document.getElementById('hasta-impuesto-m').value;
        const desc = document.getElementById('desc-impuesto-m').value;
        const monto = parseFloat(document.getElementById('monto-impuesto-m').value);
        const categoria = document.getElementById('cat-impuesto-m').value;

        if (!window.TabUiCommonUtils.esMesYYYYMM(desde)) return showAlert(impuestosManager.t('impuestos.formatoDesde', "Formato debe ser YYYY-MM"));
        if (!window.TabUiCommonUtils.esMesYYYYMM(hasta)) return showAlert(impuestosManager.t('impuestos.formatoHasta', "Formato debe ser YYYY-MM"));
        if (!desc) return showAlert(impuestosManager.t('impuestos.descripcionRequerida', "Descripción requerida"));
        if (isNaN(monto) || monto <= 0) return showAlert(impuestosManager.t('impuestos.montoInvalido', "Monto inválido"));
        if (!categoria) return showAlert(impuestosManager.t('impuestos.categoriaRequerida', "Categoría requerida"));

        const notasM = document.getElementById('notas-impuesto-m')?.value?.trim() || null;
        await window.TabUiCommonUtils.guardarAlta({
            peticiones: [{ url: '/add/impuesto_mensual', body: { desde, hasta, descripcion: desc, monto, categoria_id: categoria, notas: notasM } }],
            limpiar: ['desde-impuesto-m', 'hasta-impuesto-m', 'desc-impuesto-m', 'monto-impuesto-m'],
            recargar: [impuestosManager],
            exito: impuestosManager.t('mensajes.elementoCreado', 'Impuesto mensual guardado')
        });
    };

    // ===== TOGGLE MOSTRAR/OCULTAR ANTIGUOS =====
    window.TabUiCommonUtils.initOldToggle({
        flag: 'showOldImpuestos',
        checkIds: ['toggleImpuestosPuntualesAntiguos', 'toggleImpuestosMensualesAntiguos'],
        labelIds: ['labelToggleImpuestosPuntualesAntiguos', 'labelToggleImpuestosMensualesAntiguos'],
        manager: impuestosManager,
        i18nPrefix: 'taxes'
    });

    // ===== SUBPESTAÑAS =====
    window.TabUiCommonUtils.initSubtabs('#impuestos');
}
