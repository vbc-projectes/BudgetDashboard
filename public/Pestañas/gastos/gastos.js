/**
 * Gastos - Versión simplificada usando TransactionManager
 * Mantiene lógica específica: agregar gastos, fraccionamiento
 * Delega CRUD y edición a clase base
 */
function cargarGastosForm() {
    // Inicializar TransactionManager para gastos
    const gastosManager = new TransactionManager({
        entityName: 'gastos',
        entityNameSingular: 'gasto',
        categoryType: 'gastos',
        endpoints: {
            puntuales: 'gastos_puntuales',
            mensuales: 'gastos_mensuales',
            delete: {
                puntual: '/delete/gasto_puntual',
                mensual: '/delete/gasto_mensual'
            }
        },
        tables: {
            puntuales: '#tablaGastosPuntuales tbody',
            mensuales: '#tablaGastosMensuales tbody'
        },
        selects: {
            puntuales: '#categoriaGasto',
            mensuales: '#categoriaMensual'
        },
        customColumns: {
            mensual: ['desde', 'hasta', 'frecuencia_meses', 'descripcion', 'monto', 'ipc_porcentaje', 'monto_ajustado', 'categoria', 'notas']
        },
        showOldFlag: 'showOldGastos'
    });

    // Inicializar TransactionManager para gastos reales
    const gastosRealesManager = new TransactionManager({
        entityName: 'gastos_reales',
        entityNameSingular: 'gasto_real',
        categoryType: 'gastos',
        endpoints: {
            puntuales: 'gastos_reales',
            delete: {
                puntual: '/delete/gasto_real'
            }
        },
        updateEndpoints: {
            puntual: '/update/gasto_real'
        },
        tables: {
            puntuales: '#tablaGastosReales tbody'
        },
        selects: {
            puntuales: '#categoriaGastoReal'
        },
        showOldFlag: 'showOldGastosReales'
    });

    // Inicializar manager
    gastosManager.init();
    gastosRealesManager.init();

    // ===== LÓGICA ESPECÍFICA: AGREGAR GASTO PUNTUAL =====
    document.getElementById('btnAgregarGastoPuntual').onclick = async () => {
        const fecha = document.getElementById('fechaGasto').value;
        const desc = document.getElementById('descGasto').value;
        const monto = parseFloat(document.getElementById('montoGasto').value);
        const fraccionar = document.getElementById('fraccionarGasto')?.checked;
        const partesRaw = parseInt(document.getElementById('partesGasto')?.value || '2', 10) || 2;
        const partes = fraccionar ? Math.max(2, partesRaw) : 1;
        const selectCatP = document.getElementById('categoriaGasto');

        // Validaciones
        if (!fecha) return showAlert(gastosManager.t('gastos.seleccionaFecha', "Selecciona una fecha"));
        if (!desc) return showAlert(gastosManager.t('gastos.ingresaDescripcion', "Ingresa una descripción"));
        if (isNaN(monto) || monto <= 0) return showAlert(gastosManager.t('gastos.montoInvalido', "Monto inválido"));

        const notas = document.getElementById('notasGasto')?.value?.trim() || null;

        const peticiones = [];
        if (!fraccionar || partes <= 1) {
            peticiones.push({ url: '/add/gasto_puntual', body: { fecha, descripcion: desc, monto, categoria_id: selectCatP.value, notas } });
        } else {
            // Distribuir el monto en 'partes' respetando dos decimales
            const totalCents = Math.round(monto * 100);
            const base = Math.floor(totalCents / partes);
            const remainder = totalCents - base * partes;

            function addMonthsToDate(dateStr, months) {
                const d = new Date(dateStr);
                const day = d.getDate();
                d.setMonth(d.getMonth() + months);
                if (d.getDate() !== day) d.setDate(0);
                const y = d.getFullYear();
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const dd = String(d.getDate()).padStart(2, '0');
                return `${y}-${m}-${dd}`;
            }

            for (let i = 0; i < partes; i++) {
                const cents = base + (i < remainder ? 1 : 0);
                peticiones.push({
                    url: '/add/gasto_puntual',
                    body: {
                        fecha: addMonthsToDate(fecha, i),
                        descripcion: desc + gastosManager.t('gastos.parteFraccion', ` (parte ${i + 1}/${partes})`)
                            .replace('{parte}', i + 1).replace('{total}', partes),
                        monto: cents / 100,
                        categoria_id: selectCatP.value
                    }
                });
            }
        }

        await window.TabUiCommonUtils.guardarAlta({
            peticiones,
            limpiar: ['fechaGasto', 'descGasto', 'montoGasto', 'notasGasto'],
            recargar: [gastosManager],
            exito: gastosManager.t('mensajes.elementoCreado', 'Gasto guardado'),
            despues: () => {
                const chk = document.getElementById('fraccionarGasto');
                if (chk) {
                    chk.checked = false;
                    chk.dispatchEvent(new Event('change'));
                }
                const partsInput = document.getElementById('partesGasto');
                if (partsInput) partsInput.value = '2';
                if (typeof window.gastoCalendarRefresh === 'function') window.gastoCalendarRefresh();
            }
        });
        checkSpendingLimit(selectCatP);
    };

    async function checkSpendingLimit(selectEl) {
        try {
            const mes = window.Fechas.mesLocal();
            const res = await fetch('/dashboard/presupuestos?mes=' + mes);
            if (!res.ok) return;
            const data = await res.json();
            const catName = selectEl?.options[selectEl.selectedIndex]?.textContent;
            const presup = Array.isArray(data) ? data.find(p => p.categoria === catName) : null;
            if (presup && presup.superado && typeof notifyInfo === 'function') {
                notifyInfo('⚠️ Límite de presupuesto superado en: ' + catName);
            }
        } catch (err) {
            console.warn('[gastos] comprobación de presupuesto no disponible', err);
        }
    }

    // ===== LÓGICA ESPECÍFICA: AGREGAR GASTO REAL =====
    document.getElementById('btnAgregarGastoReal').onclick = async () => {
        const fecha = document.getElementById('fechaGastoReal').value;
        const desc = document.getElementById('descGastoReal').value;
        const monto = parseFloat(document.getElementById('montoGastoReal').value);
        const selectCat = document.getElementById('categoriaGastoReal');

        if (!fecha) return showAlert(gastosManager.t('gastos.seleccionaFecha', "Selecciona una fecha"));
        if (!desc) return showAlert(gastosManager.t('gastos.ingresaDescripcion', "Ingresa una descripción"));
        if (isNaN(monto) || monto <= 0) return showAlert(gastosManager.t('gastos.montoInvalido', "Monto inválido"));

        await window.TabUiCommonUtils.guardarAlta({
            peticiones: [{ url: '/add/gasto_real', body: { fecha, descripcion: desc, monto, categoria_id: selectCat.value, archivo_origen: 'manual' } }],
            limpiar: ['fechaGastoReal', 'descGastoReal', 'montoGastoReal'],
            recargar: [gastosRealesManager],
            exito: gastosRealesManager.t('mensajes.elementoCreado', 'Gasto real guardado'),
            despues: () => { if (typeof window.gastoCalendarRefresh === 'function') window.gastoCalendarRefresh(); }
        });
    };

    // ===== LÓGICA ESPECÍFICA: AGREGAR GASTO MENSUAL =====
    document.getElementById('btnAgregarMensual').onclick = async () => {
        const desde = document.getElementById('desdeGasto').value;
        const hasta = document.getElementById('hastaGasto').value;
        const desc = document.getElementById('descMensual').value;
        const monto = parseFloat(document.getElementById('montoMensual').value);
        const ipcPorcentaje = parseFloat(document.getElementById('ipcMensual')?.value);
        const categoria = document.getElementById('categoriaMensual').value;
        const frecuenciaMeses = parseInt(document.getElementById('frecuenciaMensual')?.value) || 1;
        const ipcValue = Number.isNaN(ipcPorcentaje) ? 0 : ipcPorcentaje;

        if (!window.TabUiCommonUtils.esMesYYYYMM(desde)) return showAlert(gastosManager.t('gastos.formatoDesde', "El campo 'Desde' debe tener formato YYYY-MM"));
        if (!window.TabUiCommonUtils.esMesYYYYMM(hasta)) return showAlert(gastosManager.t('gastos.formatoHasta', "El campo 'Hasta' debe tener formato YYYY-MM"));
        if (!desc) return showAlert(gastosManager.t('gastos.descripcionRequerida', "Descripción requerida"));
        if (isNaN(monto) || monto <= 0) return showAlert(gastosManager.t('gastos.montoInvalido', "Monto inválido"));
        if (!categoria) return showAlert(gastosManager.t('gastos.seleccionaCategoria', "Selecciona una categoría"));

        const notasMensual = document.getElementById('notasMensual')?.value?.trim() || null;
        await window.TabUiCommonUtils.guardarAlta({
            peticiones: [{
                url: '/add/gasto_mensual',
                body: { descripcion: desc, monto, categoria_id: categoria, desde, hasta, ipc_porcentaje: ipcValue, frecuencia_meses: frecuenciaMeses, notas: notasMensual }
            }],
            limpiar: ['desdeGasto', 'hastaGasto', 'descMensual', 'montoMensual', 'ipcMensual', 'notasMensual'],
            recargar: [gastosManager],
            exito: gastosManager.t('mensajes.elementoCreado', 'Gasto mensual guardado'),
            despues: () => {
                const frecuenciaMensualSelect = document.getElementById('frecuenciaMensual');
                if (frecuenciaMensualSelect) frecuenciaMensualSelect.value = '1';
                if (typeof window.gastoCalendarRefresh === 'function') window.gastoCalendarRefresh();
            }
        });
    };

    // ===== TOGGLE MOSTRAR/OCULTAR ANTIGUOS =====
    window.TabUiCommonUtils.initOldToggle({
        flag: 'showOldGastos',
        checkIds: ['toggleGastosAntiguos', 'toggleGastosMensualesAntiguos'],
        labelIds: ['labelToggleGastosAntiguos', 'labelToggleGastosMensualesAntiguos'],
        manager: gastosManager,
        i18nPrefix: 'gastos'
    });
    window.TabUiCommonUtils.initOldToggle({
        flag: 'showOldGastosReales',
        checkIds: ['toggleGastosRealesAntiguos'],
        labelIds: ['labelToggleGastosRealesAntiguos'],
        manager: gastosRealesManager,
        i18nPrefix: 'gastos'
    });

    // ===== SUBPESTAÑAS =====
    window.TabUiCommonUtils.initSubtabs('#gastos');

    // ===== TOGGLE FRACCIONAMIENTO =====
    const chkFraccionar = document.getElementById('fraccionarGasto');
    const inputPartes = document.getElementById('partesGasto');
    const fraccionarControl = document.getElementById('fraccionarGastoControl');
    const partesWrap = document.getElementById('partesGastoWrap');
    
    if (chkFraccionar && inputPartes && partesWrap) {
        const setVisible = (visible) => {
            partesWrap.classList.toggle('is-hidden', !visible);
            inputPartes.disabled = !visible;
            inputPartes.setAttribute('aria-hidden', visible ? 'false' : 'true');
            if (fraccionarControl) {
                fraccionarControl.classList.toggle('is-active', visible);
            }
            if (visible && (!inputPartes.value || Number(inputPartes.value) < 2)) {
                inputPartes.value = '2';
            }
        };

        setVisible(!!chkFraccionar.checked);

        chkFraccionar.addEventListener('change', () => {
            setVisible(!!chkFraccionar.checked);
            if (!chkFraccionar.checked) inputPartes.value = '2';
        });
    }

    // ===== CALENDARIO =====
    if (typeof initGastosCalendar === 'function') {
        initGastosCalendar();
    }

}

