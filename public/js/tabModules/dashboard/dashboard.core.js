
// CAL-08: si el HTML de la pestaña aún no está, se reintenta un máximo de veces
// (antes, para siempre cada 100 ms aunque el usuario ya estuviera en otra pestaña).
const DASHBOARD_DOM_REINTENTO_MS = 100;
const DASHBOARD_DOM_REINTENTOS_MAX = 20;

function initDashboard(intento = 0) {
const dashboardCoreUtils = window.DashboardCoreUtils || {};
const dashboardDateRangeController = window.DashboardDateRangeController || {};
const dashboardChartHelpers = window.DashboardChartHelpers || {};

// ===== VARIABLES GLOBALES DEL DASHBOARD =====
let filtroGastoCategoria = null;
let dashDesde = null;
let dashHasta = null;
let hoy = new Date();

const charts = {
    totales: null,
    porcentajes: null,
    ingresos: null,
    gastos: null,
    ahorros: null,
    ingresosCat: null,
    gastosCat: null,
    gastosMes: null
};

const dashboardConfig = window.dashboardConfig || {};
const endpoints = {
    ahorros: '/ahorros-mes',
    categorias: '/categorias-periodo',
    rangoFechas: '/dashboard-rango-fechas',
    gastosMes: '/gastos-categoria-mes',
    ...(dashboardConfig.endpoints || {})
};
const realEndpoints = {
    ahorros: '/ahorros-mes-real',
    gastosMes: '/gastos-categoria-mes-real',
    ...(dashboardConfig.realEndpoints || {})
};
const dashboardFeatures = {
    showTotals: true,
    showPorcentajes: true,
    showIngresos: true,
    showGastosMes: true,
    showAhorros: true,
    showIngresosCat: true,
    showGastosCat: true,
    useCategorias: true,
    simpleMode: false,
    simpleIngresos: false,
    simpleGastos: false,
    ...(dashboardConfig.features || {})
};

let dateRangeSlider = null;
let sliderUpdateFromInputs = false;
const DASHBOARD_RANGE_STORAGE_KEY = 'dashboardDateRange';
const DASHBOARD_UI_PREFS_KEY = 'dashboardUiPrefsV1';

const {
    restarFecha,
    formatearEuro,
    formatearFechaInput,
    formatearFechaDisplay,
    parsearFechaInput,
    clampFecha,
    obtenerRangoComparativo
} = dashboardCoreUtils;

// ARQ-08: piezas sin estado de la closure, en sus propios ficheros
const { calcularMedia, calcularDesviacion } = window.DashboardData;
const { leerEstiloGraficos, crearOpcionesComunesGraficos } = dashboardChartHelpers;
const { actualizarResumenKpis, setDashboardLoadingState, obtenerLabelsTraducidos } = window.DashboardKpis;

function cargarPreferenciasDashboard() {
    if (typeof dashboardCoreUtils.cargarPreferenciasDashboard === 'function') {
        return dashboardCoreUtils.cargarPreferenciasDashboard(DASHBOARD_UI_PREFS_KEY);
    }
    return {};
}

function guardarPreferenciasDashboard(nextPrefs = {}) {
    if (typeof dashboardCoreUtils.guardarPreferenciasDashboard === 'function') {
        dashboardCoreUtils.guardarPreferenciasDashboard(DASHBOARD_UI_PREFS_KEY, nextPrefs);
        return;
    }
}

function guardarRangoSeleccionado(desde, hasta) {
    if (typeof dashboardCoreUtils.guardarRangoSeleccionado === 'function') {
        dashboardCoreUtils.guardarRangoSeleccionado(DASHBOARD_RANGE_STORAGE_KEY, desde, hasta);
    }
}

function cargarRangoSeleccionado() {
    if (typeof dashboardCoreUtils.cargarRangoSeleccionado === 'function') {
        return dashboardCoreUtils.cargarRangoSeleccionado(DASHBOARD_RANGE_STORAGE_KEY);
    }
    return null;
}

function actualizarQuickPeriodActivos() {
    if (typeof dashboardDateRangeController.actualizarQuickPeriodActivos === 'function') {
        dashboardDateRangeController.actualizarQuickPeriodActivos(parsearFechaInput, dashDesde, dashHasta);
    }
}

function syncSliderWithInputs() {
    if (typeof dashboardDateRangeController.syncSliderWithInputs === 'function') {
        dashboardDateRangeController.syncSliderWithInputs({
            dateRangeSlider,
            dashDesde,
            dashHasta,
            parsearFechaInput,
            setSliderUpdateFromInputs: (value) => { sliderUpdateFromInputs = !!value; },
            formatearFechaDisplay
        });
    }
}

async function initDateRangeSlider() {
    if (typeof dashboardDateRangeController.initDateRangeSlider === 'function') {
        await dashboardDateRangeController.initDateRangeSlider({
            dashDesde,
            dashHasta,
            hoy,
            parsearFechaInput,
            formatearFechaInput,
            formatearFechaDisplay,
            clampFecha,
            cargarRangoSeleccionado,
            actualizarFechas,
            endpoints,
            isSliderUpdateFromInputs: () => sliderUpdateFromInputs,
            setSliderUpdateFromInputs: (value) => { sliderUpdateFromInputs = !!value; },
            setDateRangeSlider: (slider) => { dateRangeSlider = slider; }
        });
    }
}

// ===== HANDLER PARA RECALCULAR ESTADÍSTICAS AL OCULTAR/MOSTRAR SERIES =====
function crearLegendClickHandler() {
    return function(e, legendItem, legend) {
        const chart = legend.chart;
        const index = legendItem.datasetIndex;
        
        // Comportamiento por defecto: ocultar/mostrar serie
        const meta = chart.getDatasetMeta(index);
        meta.hidden = meta.hidden === null ? !chart.data.datasets[index].hidden : null;
        
        // Recalcular estadísticas si la función existe
        if (chart.updateChartStats) {
            chart.updateChartStats();
        }
        
        chart.update();
    };
}

// ===== FUNCIONES DE EVENT LISTENERS (GLOBALES) =====
function manejarClickPeriodo(e) {
    const btn = e.target.closest('.quick-period-btn');
    if (!btn) return;
    
    e.preventDefault();
    const days = parseInt(btn.getAttribute('data-days'));
    
    // Mapear días a períodos calendario para coincidir con el resumen
    let desde;
    if (days === 30) {
        desde = restarFecha(hoy, 1, 'months');
    } else if (days === 90) {
        desde = restarFecha(hoy, 3, 'months');
    } else if (days === 180) {
        desde = restarFecha(hoy, 6, 'months');
    } else if (days === 365) {
        desde = restarFecha(hoy, 1, 'years');
    } else if (days === 1825) {
        desde = restarFecha(hoy, 5, 'years');
    } else {
        // Fallback: usar días directamente
        desde = restarFecha(hoy, days, 'days');
    }

    dashDesde.value = window.Fechas.fechaLocal(desde);
    dashHasta.value = window.Fechas.fechaLocal(hoy);

    syncSliderWithInputs();
    guardarRangoSeleccionado(dashDesde.value, dashHasta.value);

    // Actualizar estado activo del botón
    document.querySelectorAll('.quick-period-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    console.debug(`📅 Período rápido: últimos ${days} días`);

    // Cargar datos
    if (dashboardFeatures.useCategorias) {
        cargarCategorias().then(() => actualizarDashboard());
    } else {
        actualizarDashboard();
    }
}

function actualizarFechas() {
    syncSliderWithInputs();
    actualizarQuickPeriodActivos();
    if (dashDesde?.value && dashHasta?.value) {
        guardarRangoSeleccionado(dashDesde.value, dashHasta.value);
    }
    if (dashboardFeatures.useCategorias) {
        cargarCategorias().then(() => actualizarDashboard());
    } else {
        actualizarDashboard();
    }
}

function manejarEnterDesde(e) {
    if (e.key === 'Enter') {
        dashDesde.blur();
    }
}

function manejarEnterHasta(e) {
    if (e.key === 'Enter') {
        dashHasta.blur();
    }
}

function manejarCambioCategoria() {
    if (!dashboardFeatures.useCategorias || !dashboardFeatures.showGastosMes) return;
    console.debug('📁 Categoría seleccionada:', filtroGastoCategoria.value);
    guardarPreferenciasDashboard({ categoriaGasto: filtroGastoCategoria.value || '' });
    actualizarGraficoGastosMes();
}

function manejarCambioMostrarReales() {
    const toggleRealEl = document.getElementById('dashboardToggleReal');
    guardarPreferenciasDashboard({ mostrarReales: !!toggleRealEl?.checked });
    actualizarDashboard();
}

// ===== FUNCIONES PARA CONFIGURAR LISTENERS =====
const setupDateListeners = () => {
    const dashDesdeEl = document.getElementById('dashDesde');
    const dashHastaEl = document.getElementById('dashHasta');
    const filtroEl = document.getElementById('filtroGastoCategoria');
    const toggleRealEl = document.getElementById('dashboardToggleReal');
    
    if (dashDesdeEl) {
        dashDesdeEl.removeEventListener('blur', actualizarFechas);
        dashDesdeEl.removeEventListener('keydown', manejarEnterDesde);
        dashDesdeEl.addEventListener('blur', actualizarFechas);
        dashDesdeEl.addEventListener('keydown', manejarEnterDesde);
    }
    
    if (dashHastaEl) {
        dashHastaEl.removeEventListener('blur', actualizarFechas);
        dashHastaEl.removeEventListener('keydown', manejarEnterHasta);
        dashHastaEl.addEventListener('blur', actualizarFechas);
        dashHastaEl.addEventListener('keydown', manejarEnterHasta);
    }
    
    if (filtroEl) {
        filtroEl.removeEventListener('change', manejarCambioCategoria);
        filtroEl.addEventListener('change', manejarCambioCategoria);
    }

    if (toggleRealEl) {
        toggleRealEl.removeEventListener('change', manejarCambioMostrarReales);
        toggleRealEl.addEventListener('change', manejarCambioMostrarReales);
    }
};

const setupQuickPeriodListener = () => {
    const quickPeriodsContainer = document.querySelector('.quick-periods');
    if (quickPeriodsContainer) {
        quickPeriodsContainer.removeEventListener('click', manejarClickPeriodo);
        quickPeriodsContainer.addEventListener('click', manejarClickPeriodo);
    }
};

    // ===== Cargar categorías =====
    async function cargarCategorias() {
        if (!dashboardFeatures.useCategorias || !filtroGastoCategoria) {
            return;
        }
        const uiPrefs = cargarPreferenciasDashboard();
        const desde = document.getElementById('dashDesde').value;
        const hasta = document.getElementById('dashHasta').value;

        if (!desde || !hasta) {
            const mensaje = traducir('dashboard.seleccionaRango', 'Por favor selecciona un rango de fechas');
            console.warn('⚠️ ' + mensaje);
            return;
        }

        try {
            let dataCat = null;
            const service = window.TabCategoryService;
            if (service && typeof service.fetchCategoriasConFallbackPeriodo === 'function') {
                dataCat = await service.fetchCategoriasConFallbackPeriodo(desde, hasta);
            } else {
                const resAll = await fetch('/categorias');
                if (resAll.ok) {
                    dataCat = await resAll.json();
                } else {
                    const resCat = await fetch(`/categorias-periodo?desde=${desde}&hasta=${hasta}`);
                    dataCat = await resCat.json();
                }
            }

            const textoTodas = traducir('dashboard.todasCategorias', 'Todas las categorías');
            filtroGastoCategoria.innerHTML = `<option value="">${textoTodas}</option>`;

            const gastosCategorias = Array.isArray(dataCat?.gastos)
                ? dataCat.gastos.map(c => c.nombre)
                : Object.keys(dataCat?.gastos || {});

            if (gastosCategorias.length > 0) {
                gastosCategorias.forEach((c, i) => {
                    const opt = document.createElement('option');
                    opt.value = c;
                    opt.textContent = c;
                    filtroGastoCategoria.appendChild(opt);
                    obtenerColorCategoria(c, i);
                });

                if (uiPrefs?.categoriaGasto && gastosCategorias.includes(uiPrefs.categoriaGasto)) {
                    filtroGastoCategoria.value = uiPrefs.categoriaGasto;
                }

                console.debug('✅ Categorías cargadas:', gastosCategorias);
            } else {
                console.warn('⚠️ No hay categorías de gastos');
            }
        } catch (error) {
            console.error('❌ Error cargando categorías:', error);
        }
    }

    // ===== DESTRUIR TODOS LOS GRÁFICOS EXISTENTES =====
    // Esto es necesario cuando se recarga el dashboard (ej: cambio de idioma)
    // Usar la API correcta de Chart.js para desregistrar gráficos
    var canvasIds = ['chartTotales', 'chartIngresosCat', 'chartGastosCat', 'chartGastosMes'];
    
    canvasIds.forEach(canvasId => {
        const canvas = document.getElementById(canvasId);
        if (canvas) {
            const existingChart = Chart.getChart(canvas);
            if (existingChart) {
                console.debug(`🗑️ Destruyendo gráfico anterior: ${canvasId}`);
                existingChart.destroy();
            }
        }
    });
    
    // Limpiar array de tracking
    if (window.chartsInstances && Array.isArray(window.chartsInstances)) {
        window.chartsInstances = [];
    }
    
    // Verificar que los elementos necesarios existan
    filtroGastoCategoria = document.getElementById('filtroGastoCategoria');
    dashDesde = document.getElementById('dashDesde');
    dashHasta = document.getElementById('dashHasta');

    if (!dashDesde || !dashHasta || (!filtroGastoCategoria && !dashboardConfig.allowMissingCategoryFilter)) {
        if (intento >= DASHBOARD_DOM_REINTENTOS_MAX) {
            console.warn('⚠️ Elementos del dashboard no encontrados; se deja de reintentar.');
            return;
        }
        setTimeout(() => initDashboard(intento + 1), DASHBOARD_DOM_REINTENTO_MS);
        return;
    }

    if (dashboardConfig.hideCategoryFilter && filtroGastoCategoria) {
        filtroGastoCategoria.hidden = true;
    }

    const hideChartCard = (canvasId) => {
        const canvas = document.getElementById(canvasId);
        const card = canvas ? canvas.closest('.chart-card') : null;
        if (card) {
            card.hidden = true;
        }
    };

    if (!dashboardFeatures.showTotals) hideChartCard('chartTotales');
    if (!dashboardFeatures.showPorcentajes) hideChartCard('chartPorcentajes');
    if (!dashboardFeatures.showGastosMes) hideChartCard('chartGastosMes');
    if (!dashboardFeatures.showIngresosCat) hideChartCard('chartIngresosCategoria');
    if (!dashboardFeatures.showGastosCat) hideChartCard('chartGastosCategoria');
    
    // Inicializar array global para rastrear gráficos
    if (!window.chartsInstances) {
        window.chartsInstances = [];
    }

    // ===== Colores del tema actual =====
    let temasGraficos = {
        primary: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
        primaryDark: getComputedStyle(document.documentElement).getPropertyValue('--primary-dark').trim(),
        success: getComputedStyle(document.documentElement).getPropertyValue('--success').trim(),
        danger: getComputedStyle(document.documentElement).getPropertyValue('--danger').trim(),
        warning: getComputedStyle(document.documentElement).getPropertyValue('--warning').trim(),
        info: getComputedStyle(document.documentElement).getPropertyValue('--info').trim()
    };

    // ===== Paleta de colores dinámica =====
    const coloresCategorias = {};
    let paletaColores = [
        temasGraficos.primary,
        temasGraficos.success,
        temasGraficos.info,
        temasGraficos.warning,
        temasGraficos.primaryDark,
        temasGraficos.danger,
        ...window.UI.paleta()
    ];

    

    function obtenerColorCategoria(categoria, index) {
        if (!coloresCategorias[categoria]) {
            coloresCategorias[categoria] = paletaColores[index % paletaColores.length];
        }
        return coloresCategorias[categoria];
    }

    // ===== Aclarar color para fondos semitransparentes =====
    function aclararColor(color, porcentaje = 0.2) {
        return window.UI.conAlfa(color, porcentaje);
    }

// ===== FUNCIONES AUXILIARES PARA CREAR GRÁFICOS =====
function crearOpcionesGrafico(optComun, titulo, apilado = false, conLegend = true) {
    if (typeof dashboardChartHelpers.crearOpcionesGrafico === 'function') {
        return dashboardChartHelpers.crearOpcionesGrafico(optComun, titulo, apilado, crearLegendClickHandler);
    }
    return optComun;
}

// Datasets de "gastos por mes y categoría" (planificado + real). Una sola fuente
// para el refresco completo y para el refresco al cambiar de categoría (DUP-11).
function construirDatasetsGastosMes({ labelsMeses, dataGastoMes, dataGastoMesReal, catSel, showReales }) {
    const datasetsMesCat = [];
    if(catSel){ 
        const data = labelsMeses.map(m => dataGastoMes[m]?.[catSel] || 0);
        const labelCategoria = catSel === 'taxes'
            ? (traducir('dashboard.impuestosCategoria', 'Impuestos'))
            : catSel;
        datasetsMesCat.push({ 
            label: labelCategoria, 
            data, 
            backgroundColor: aclararColor(coloresCategorias[catSel], 0.7),
            borderColor: coloresCategorias[catSel],
            borderWidth: 2,
            borderRadius: 0,
            tension: 0.4,
            stack: showReales ? 'main' : undefined
        });
    }
    else {
        const categoriasSet = new Set();
        labelsMeses.forEach(m => {
            if (dataGastoMes[m]) {
                Object.keys(dataGastoMes[m]).forEach(c => categoriasSet.add(c));
            }
        });
        Array.from(categoriasSet).forEach((c,i)=>{
            const data = labelsMeses.map(m => dataGastoMes[m]?.[c] || 0);
            let color = coloresCategorias[c];
            if(!color) {
                if(c === 'taxes') {
                    color = temasGraficos.warning;
                    coloresCategorias['taxes'] = color;
                } else {
                    color = obtenerColorCategoria(c,i);
                }
            }
            const labelCategoria = c === 'taxes'
                ? (traducir('dashboard.impuestosCategoria', 'Impuestos'))
                : c;
            datasetsMesCat.push({ 
                label: labelCategoria, 
                data, 
                backgroundColor: aclararColor(color, 0.7),
                borderColor: color,
                borderWidth: 2,
                borderRadius: 0,
                tension: 0.4,
                stack: showReales ? 'main' : undefined
            });
        });
    }

    if (showReales && catSel !== 'taxes') {
        const sufijoReal = traducir('dashboard.realesSuffix', 'Real');

        if (catSel) {
            const realData = labelsMeses.map(m => dataGastoMesReal?.[m]?.[catSel] || 0);
            const color = coloresCategorias[catSel] || temasGraficos.primaryDark;
            const labelCategoria = `${catSel} (${sufijoReal})`;

            datasetsMesCat.push({
                label: labelCategoria,
                data: realData,
                backgroundColor: aclararColor(color, 0.45),
                borderColor: color,
                borderWidth: 2,
                borderRadius: 0,
                tension: 0.4,
                stack: 'real'
            });
        } else {
            const categoriasRealSet = new Set();
            labelsMeses.forEach(m => {
                if (dataGastoMesReal?.[m]) {
                    Object.keys(dataGastoMesReal[m]).forEach(c => categoriasRealSet.add(c));
                }
            });

            Array.from(categoriasRealSet).forEach((c, i) => {
                if (c === 'taxes') return;
                const data = labelsMeses.map(m => dataGastoMesReal?.[m]?.[c] || 0);
                const color = coloresCategorias[c] || obtenerColorCategoria(c, i);
                const labelCategoria = `${c} (${sufijoReal})`;

                datasetsMesCat.push({
                    label: labelCategoria,
                    data,
                    backgroundColor: aclararColor(color, 0.45),
                    borderColor: color,
                    borderWidth: 2,
                    borderRadius: 0,
                    tension: 0.4,
                    stack: 'real'
                });
            });
        }
    }

    return datasetsMesCat;
}

function crearGraficoGastosMes(labelsMeses, datasetsMesCat, optComun, labelsTraducidos) {
    // Calcular totales por mes (suma de categorías)
    const totalesMes = labelsMeses.map((mes, idx) => {
        return datasetsMesCat.reduce((sum, ds) => sum + (ds.data[idx] || 0), 0);
    });

    // Media y varianza sobre el total mensual
    const mediaGastosMes = calcularMedia(totalesMes);
    const varianzaGastosMes = calcularDesviacion(totalesMes);

    const tituloGastosMes = `${labelsTraducidos.mediaMensualTotal}: ${formatearEuro(mediaGastosMes)}   |   ${labelsTraducidos.desviacion}: ${formatearEuro(varianzaGastosMes)}`;
    const usarBarrasApiladas = true;
    const datasetsGastosGrafico = datasetsMesCat.map((ds) => ({
        ...ds,
        type: 'bar',
        tension: 0,
        pointRadius: 0,
        borderDash: [],
        borderSkipped: false,
        barPercentage: 0.82,
        categoryPercentage: 0.72,
        order: 2
    }));

    const textoTotalMes = traducir('dashboard.totalMes', '');
    const labelTotalMesLinea = (textoTotalMes && textoTotalMes !== 'dashboard.totalMes')
        ? textoTotalMes
        : 'Total mes';
    datasetsGastosGrafico.push({
        label: labelTotalMesLinea,
        data: totalesMes,
        type: 'line',
        borderColor: window.UI.token('--gray-900'),
        backgroundColor: 'transparent',
        borderWidth: 2.2,
        tension: 0.35,
        fill: false,
        pointRadius: 2,
        pointHoverRadius: 4,
        pointBackgroundColor: window.UI.token('--gray-900'),
        pointBorderColor: window.UI.token('--bg-white'),
        pointBorderWidth: 1,
        order: 1,
        isOverlayTotalMes: true
    });
    const opcionesGastosMes = crearOpcionesGrafico(optComun, tituloGastosMes, usarBarrasApiladas, false);
    
    charts.gastosMes = new Chart(document.getElementById('chartGastosMes'), {
        type: 'bar',
        data: { 
            labels: labelsMeses, 
            datasets: datasetsGastosGrafico 
        },
        options: opcionesGastosMes
    });

    charts.gastosMes.updateChartStats = function() {
        const totalesMesBis = labelsMeses.map((mes, idx) => {
            return this.data.datasets.reduce((sum, ds, dsIdx) => {
                if (!this.isDatasetVisible(dsIdx) || ds.isOverlayTotalMes) return sum;
                return sum + (ds.data[idx] || 0);
            }, 0);
        });

        const mediaGM = calcularMedia(totalesMesBis);
        const desvGM = calcularDesviacion(totalesMesBis);
        this.options.plugins.title.text = `${labelsTraducidos.mediaMensualTotal}: ${formatearEuro(mediaGM)}   |   ${labelsTraducidos.desviacion}: ${formatearEuro(desvGM)}`;
    };
    window.chartsInstances.push(charts.gastosMes);
    return charts.gastosMes;
}

function crearDataset(label, data, color, apilado = false) {
    if (typeof dashboardChartHelpers.crearDataset === 'function') {
        return dashboardChartHelpers.crearDataset(label, data, color, apilado, aclararColor);
    }
    return { label, data, borderColor: color };
}

function crearSparklineKpi(canvasId, chartKey, data) {
    if (typeof dashboardChartHelpers.crearSparklineKpi === 'function') {
        dashboardChartHelpers.crearSparklineKpi(canvasId, chartKey, data);
    }
}

function limpiarSparklinesKpi() {
    if (typeof dashboardChartHelpers.limpiarSparklinesKpi === 'function') {
        dashboardChartHelpers.limpiarSparklinesKpi();
    }
}

function renderCilindrosPorcentajes(containerId, config) {
    if (typeof dashboardChartHelpers.renderCilindrosPorcentajes === 'function') {
        return dashboardChartHelpers.renderCilindrosPorcentajes(containerId, config);
    }
    return null;
}

function renderDashboardCategoriasLista(containerId, categorias, palette) {
    if (typeof dashboardChartHelpers.renderDashboardCategoriasLista === 'function') {
        return dashboardChartHelpers.renderDashboardCategoriasLista(containerId, categorias, palette);
    }
    return null;
}

    // ===== Piezas de actualizarDashboard (ARQ-08) =====
    // Cada una pinta una parte del panel con el periodo ya calculado
    // (DashboardData.calcularPeriodo) y deja su gráfico en `charts`.

    /** Rellena el filtro de categorías con las que tienen gasto en el rango; devuelve la elegida. */
    function actualizarFiltroCategorias({ labelsMeses, dataGastoMes, dataGastosMesReal, showReales, catSel }) {
        if (filtroGastoCategoria) {
            const textoTodas = traducir('dashboard.todasCategorias', 'Todas las categorías');
            const categoriasConDatos = new Set();

            labelsMeses.forEach((mes) => {
                const mesData = dataGastoMes?.[mes] || {};
                Object.entries(mesData).forEach(([categoria, valor]) => {
                    if (Number(valor) !== 0) {
                        categoriasConDatos.add(categoria);
                    }
                });

                if (showReales) {
                    const mesRealData = dataGastosMesReal?.[mes] || {};
                    Object.entries(mesRealData).forEach(([categoria, valor]) => {
                        if (Number(valor) !== 0) {
                            categoriasConDatos.add(categoria);
                        }
                    });
                }
            });

            const categoriasOrdenadas = Array.from(categoriasConDatos).sort((a, b) => a.localeCompare(b));
            const categoriaSeleccionadaAnterior = catSel;
            filtroGastoCategoria.innerHTML = `<option value="">${textoTodas}</option>`;

            categoriasOrdenadas.forEach((categoria, idx) => {
                const opt = document.createElement('option');
                opt.value = categoria;
                opt.textContent = categoria === 'taxes'
                    ? (traducir('dashboard.impuestosCategoria', 'Impuestos'))
                    : categoria;
                filtroGastoCategoria.appendChild(opt);

                if (categoria === 'taxes') {
                    coloresCategorias['taxes'] = temasGraficos.warning;
                } else {
                    obtenerColorCategoria(categoria, idx);
                }
            });

            if (categoriaSeleccionadaAnterior && categoriasConDatos.has(categoriaSeleccionadaAnterior)) {
                filtroGastoCategoria.value = categoriaSeleccionadaAnterior;
            } else {
                filtroGastoCategoria.value = '';
            }
            catSel = filtroGastoCategoria.value;
        }

        // Verificar si existe "taxes" en los datos y agregarlo al select si no está
        const tieneImpuestos = labelsMeses.some(m => dataGastoMes[m]['taxes']);
        if(tieneImpuestos) {
            const taxesOption = document.querySelector('option[value="taxes"]');
            if(!taxesOption) {
                const opt = document.createElement('option');
                opt.value = 'taxes';
                const textoImpuestos = traducir('dashboard.impuestosCategoria', 'Impuestos');
                opt.textContent = textoImpuestos;
                filtroGastoCategoria.appendChild(opt);
                obtenerColorCategoria('taxes', coloresCategorias.size || 0);
                coloresCategorias['taxes'] = temasGraficos.warning;
            }
        }
        return catSel;
    }

    /** Panel reducido (dashboardConfig.features.simpleMode): solo el gráfico de gastos por mes. */
    function pintarModoSimple(periodo, optComun, labelsTraducidos) {
        const { meses, gastosMes } = periodo;
        const mediaGastos = calcularMedia(gastosMes);
        const desvGastos = calcularDesviacion(gastosMes);
        const tituloGastos = `${labelsTraducidos.media}: ${formatearEuro(mediaGastos)}   |   ${labelsTraducidos.desviacion}: ${formatearEuro(desvGastos)}`;

        charts.gastosMes = new Chart(document.getElementById('chartGastosMes'), {
            type: 'bar',
            data: {
                labels: meses,
                datasets: [crearDataset(labelsTraducidos.gastos + ' €', gastosMes, temasGraficos.danger, false)]
            },
            options: crearOpcionesGrafico(optComun, tituloGastos, false)
        });
        window.chartsInstances.push(charts.gastosMes);
    }

    /** Líneas de ingresos, interés neto y retención de la CR, impuesto sobre la renta y ahorro (y las reales si se piden). */
    function pintarGraficoTotales(periodo, { showReales, labelsTraducidos, estilo }) {
        const {
            meses, ingresosTotalesMes, cuentasRemuneradasNetasMes, retencionCRMes,
            impuestosIngresosNetMes, ahorrosMes, ingresosRealesMes, ahorrosRealesMes
        } = periodo;
        const { chartTextColor, chartGridSoft, xTicksLimit } = estilo;
        const colorRetencionCR = window.UI.token('--serie-retencion-cr');
        const chartTotalesCanvas = document.getElementById('chartTotales');
        const chartTotalesCtx = chartTotalesCanvas?.getContext?.('2d');
        const crearGradienteTotales = (color, alphaTop, alphaBottom) => {
            if (!chartTotalesCtx || !chartTotalesCanvas) {
                return aclararColor(color, alphaTop);
            }
            const h = chartTotalesCanvas.clientHeight || chartTotalesCanvas.height || 320;
            const gradient = chartTotalesCtx.createLinearGradient(0, 0, 0, h);
            gradient.addColorStop(0, aclararColor(color, alphaTop));
            gradient.addColorStop(1, aclararColor(color, alphaBottom));
            return gradient;
        };

        charts.totales = new Chart(document.getElementById('chartTotales'), {
            type: 'line',
            data: {
                labels: meses,
                datasets: [
                    {
                        label: labelsTraducidos.ingresos,
                        data: ingresosTotalesMes,
                        borderColor: temasGraficos.success,
                        backgroundColor: crearGradienteTotales(temasGraficos.success, 0.24, 0.03),
                        borderWidth: 2.2,
                        fill: true,
                        tension: 0.42,
                        cubicInterpolationMode: 'monotone',
                        pointRadius: 1.8,
                        pointHoverRadius: 5,
                        pointHitRadius: 12
                    },
                    {
                        label: labelsTraducidos.cuentasRemuneradasNeto,
                        data: cuentasRemuneradasNetasMes,
                        borderColor: temasGraficos.primary,
                        backgroundColor: crearGradienteTotales(temasGraficos.primary, 0.22, 0.03),
                        borderWidth: 2.1,
                        fill: true,
                        tension: 0.42,
                        cubicInterpolationMode: 'monotone',
                        pointRadius: 1.8,
                        pointHoverRadius: 5,
                        pointHitRadius: 12
                    },
                    {
                        label: labelsTraducidos.retencionCR,
                        data: retencionCRMes,
                        borderColor: colorRetencionCR,
                        backgroundColor: aclararColor(colorRetencionCR, 0.12),
                        borderWidth: 2.1,
                        fill: false,
                        tension: 0.4,
                        cubicInterpolationMode: 'monotone',
                        pointRadius: 1.8,
                        pointHoverRadius: 4,
                        borderDash: [4, 3]
                    },
                    {
                        label: labelsTraducidos.impuestosIngresos,
                        data: impuestosIngresosNetMes,
                        borderColor: temasGraficos.warning,
                        backgroundColor: aclararColor(temasGraficos.warning, 0.12),
                        borderWidth: 2.1,
                        fill: false,
                        tension: 0.4,
                        cubicInterpolationMode: 'monotone',
                        pointRadius: 1.8,
                        pointHoverRadius: 4,
                        borderDash: [5, 4]
                    },
                    {
                        label: labelsTraducidos.ahorros,
                        data: ahorrosMes,
                        borderColor: temasGraficos.info,
                        backgroundColor: crearGradienteTotales(temasGraficos.info, 0.2, 0.03),
                        borderWidth: 2.2,
                        fill: true,
                        tension: 0.42,
                        cubicInterpolationMode: 'monotone',
                        pointRadius: 1.8,
                        pointHoverRadius: 5,
                        pointHitRadius: 12
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    title: {
                        display: false
                    },
                    legend: {
                        display: true,
                        position: 'top',
                        align: 'center',
                        labels: {
                            usePointStyle: true,
                            boxWidth: 8,
                            color: chartTextColor,
                            font: { size: 10, weight: '600' },
                            padding: 9
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function(ctx) {
                                return `${ctx.dataset.label}: ${formatearEuro(ctx.raw || 0)}`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        ticks: {
                            color: chartTextColor,
                            font: { size: 10 },
                            callback: function(value) {
                                return formatearEuro(value);
                            }
                        },
                        grid: { color: chartGridSoft }
                    },
                    x: {
                        ticks: { color: chartTextColor, font: { size: 10 }, maxRotation: 0, autoSkip: true, autoSkipPadding: 24, maxTicksLimit: xTicksLimit },
                        grid: { color: window.UI.rgba('--gray-400-rgb', 0.18) }
                    }
                }
            }
        });

        if (showReales) {
            const realColor = temasGraficos.primaryDark;
            const labelIngresosRealesTop = traducir('dashboard.ingresosReales', 'Ingresos Reales');
            charts.totales.data.datasets.push({
                label: labelIngresosRealesTop,
                data: ingresosRealesMes,
                borderColor: realColor,
                backgroundColor: aclararColor(realColor, 0.12),
                borderWidth: 2,
                fill: false,
                tension: 0.36,
                pointRadius: 1.8,
                borderDash: [7, 4]
            });

            const labelAhorrosRealesTop = traducir('dashboard.ahorrosReales', 'Ahorros Reales');
            charts.totales.data.datasets.push({
                label: labelAhorrosRealesTop,
                data: ahorrosRealesMes,
                borderColor: temasGraficos.info,
                backgroundColor: aclararColor(temasGraficos.info, 0.1),
                borderWidth: 2,
                fill: false,
                tension: 0.36,
                pointRadius: 1.8,
                borderDash: [3, 3]
            });
            charts.totales.update();
        }

        window.chartsInstances.push(charts.totales);
    }

    /** Cilindros con el reparto del ingreso bruto y del neto. */
    function pintarPorcentajes(periodo) {
        const {
            incomeBruto, incomeNeto, totalAhorros, totalGastos,
            totalImpuestosIngresosNoCR, totalRetencionCR, totalImpuestosStandalone
        } = periodo;
        const colorRetencionCR = window.UI.token('--serie-retencion-cr');
        const colorImpOtros = window.UI.token('--serie-impuestos-otros');
        const porcentajeAhorroBruto = incomeBruto > 0 ? (totalAhorros / incomeBruto * 100) : 0;
        const porcentajeGastosBruto = incomeBruto > 0 ? (totalGastos / incomeBruto * 100) : 0;
        const porcentajeImpSalarioBruto = incomeBruto > 0 ? (totalImpuestosIngresosNoCR / incomeBruto * 100) : 0;
        const porcentajeRetencionCRBruto = incomeBruto > 0 ? (totalRetencionCR / incomeBruto * 100) : 0;
        const porcentajeImpOtrosBruto = incomeBruto > 0 ? (totalImpuestosStandalone / incomeBruto * 100) : 0;

        const porcentajeAhorroNeto = incomeNeto > 0 ? (totalAhorros / incomeNeto * 100) : 0;
        const porcentajeGastosNeto = incomeNeto > 0 ? (totalGastos / incomeNeto * 100) : 0;

        const labelIngresoBruto = traducir('dashboard.ingresoBruto', 'Ingreso Bruto');
        const labelIngresoNeto = traducir('dashboard.ingresoNeto', 'Ingresos Netos');
        const labelAhorro = traducir('dashboard.ahorros', 'Ahorro');
        const labelGastos = traducir('dashboard.gastos', 'Gastos');
        const labelImpRetenciones = traducir('dashboard.impuestosIngresos', 'Impuesto Renta');
        const labelImpOtros = traducir('dashboard.impuestosOtros', 'Impuesto Otros');
        const labelRetencionCR = traducir('dashboard.retencionCR', 'Retención CR');
        const tituloPorcentajes = traducir('dashboard.porcentajes', 'Análisis de Porcentajes');

        charts.porcentajes = renderCilindrosPorcentajes('chartPorcentajes', {
            title: tituloPorcentajes,
            columns: [
                {
                    name: labelIngresoBruto,
                    segments: [
                        { label: labelGastos, value: porcentajeGastosBruto, color: temasGraficos.danger },
                        { label: labelImpRetenciones, value: porcentajeImpSalarioBruto, color: temasGraficos.warning },
                        { label: labelRetencionCR, value: porcentajeRetencionCRBruto, color: colorRetencionCR },
                        { label: labelImpOtros, value: porcentajeImpOtrosBruto, color: colorImpOtros },
                        { label: labelAhorro, value: porcentajeAhorroBruto, color: temasGraficos.info }
                    ]
                },
                {
                    name: labelIngresoNeto,
                    segments: [
                        { label: labelGastos, value: porcentajeGastosNeto, color: temasGraficos.danger },
                        { label: labelAhorro, value: porcentajeAhorroNeto, color: temasGraficos.info }
                    ]
                }
            ],
            legend: [
                { label: labelAhorro, color: temasGraficos.info },
                { label: labelGastos, color: temasGraficos.danger },
                { label: labelImpRetenciones, color: temasGraficos.warning },
                { label: labelRetencionCR, color: colorRetencionCR },
                { label: labelImpOtros, color: colorImpOtros }
            ]
        });
    }

    /** Listas de ingresos (con el interés de la CR) y de gastos por categoría. */
    function pintarListasCategorias(periodo, { cuentasRemuneradasPorCategoria, showReales, dataGastosMesReal }) {
        const { catIngresos, valIngresos, catGastos, valGastos } = periodo;
        // ===== LISTA INGRESOS POR CATEGORÍA (ESTILO HOME) =====
        // Combinar ingresos y cuentas remuneradas en el mismo reparto
        const todasLasCategoriasIngresos = new Set([...catIngresos, ...Object.keys(cuentasRemuneradasPorCategoria)]);
        const valIngresosTotal = Array.from(todasLasCategoriasIngresos).map(cat => {
            const ingresos = valIngresos.find((v,i) => catIngresos[i] === cat) || 0;
            const cuentasRem = cuentasRemuneradasPorCategoria[cat] || 0;
            return ingresos + cuentasRem;
        });
        const ingresosMap = {};
        Array.from(todasLasCategoriasIngresos).forEach((cat, i) => {
            ingresosMap[cat] = valIngresosTotal[i] || 0;
        });

        charts.ingresosCat = renderDashboardCategoriasLista(
            'chartIngresosCategoria',
            ingresosMap,
            Array.from(todasLasCategoriasIngresos).map((c, i) => obtenerColorCategoria(c, i))
        );
        window.chartsInstances.push(charts.ingresosCat);

        // ===== LISTA GASTOS POR CATEGORÍA (ESTILO HOME) =====
        const gastosRealesPorCategoria = {};
        if (showReales && dataGastosMesReal) {
            Object.values(dataGastosMesReal).forEach((mesData) => {
                if (!mesData) return;
                Object.entries(mesData).forEach(([cat, val]) => {
                    gastosRealesPorCategoria[cat] = (gastosRealesPorCategoria[cat] || 0) + (val || 0);
                });
            });
        }

        const categoriasGastosSet = new Set([
            ...catGastos,
            ...Object.keys(gastosRealesPorCategoria)
        ]);
        const gastosLabels = Array.from(categoriasGastosSet);
        const gastosBudgetData = gastosLabels.map(cat => {
            const idx = catGastos.indexOf(cat);
            return idx >= 0 ? (valGastos[idx] || 0) : 0;
        });
        const gastosRealData = gastosLabels.map(cat => gastosRealesPorCategoria[cat] || 0);


        const gastosMap = {};
        gastosLabels.forEach((cat, idx) => {
            const budget = gastosBudgetData[idx] || 0;
            const real = gastosRealData[idx] || 0;
            gastosMap[cat] = showReales ? Math.max(budget, real) : budget;
        });

        charts.gastosCat = renderDashboardCategoriasLista(
            'chartGastosCategoria',
            gastosMap,
            gastosLabels.map((c, i) => obtenerColorCategoria(c, i))
        );
        window.chartsInstances.push(charts.gastosCat);
    }

    // ===== Actualizar dashboard =====
    async function actualizarDashboard() {

        const desde = document.getElementById('dashDesde').value;
        const hasta = document.getElementById('dashHasta').value;
        const uiPrefs = cargarPreferenciasDashboard();
        let catSel = filtroGastoCategoria ? filtroGastoCategoria.value : '';
        if (!catSel && uiPrefs?.categoriaGasto) {
            catSel = String(uiPrefs.categoriaGasto);
        }

        if (!desde || !hasta) {
            const mensaje = traducir('dashboard.seleccionaRango', 'Por favor selecciona un rango de fechas');
            console.warn('⚠️ ' + mensaje);
            return;
        }

        // Control: hasta no puede ser menor que desde
        if (hasta < desde) {
            const mensajeError = traducir('dashboard.errorHastaMenorDesde', 'La fecha "hasta" no puede ser menor que "desde"');
            console.warn('⚠️ ' + mensajeError);
            showAlert(mensajeError);
            return;
        }

        console.debug(`📊 Actualizando dashboard de ${desde} a ${hasta}`);
        setDashboardLoadingState(true);

        try {
            // ⚡ Paralelizar todas las llamadas fetch para mayor velocidad
            const showReales = document.getElementById('dashboardToggleReal')?.checked;
            const rangoComparativo = obtenerRangoComparativo(desde, hasta);
            const [resTotales, resTotalesPrev, resCat, resDashboard, resGastoMes, resAhorrosReal, resGastosMesReal] = await Promise.all([
                fetch(`${endpoints.ahorros}?desde=${desde}&hasta=${hasta}`),
                rangoComparativo
                    ? fetch(`${endpoints.ahorros}?desde=${rangoComparativo.desde}&hasta=${rangoComparativo.hasta}`)
                    : Promise.resolve(null),
                fetch(`${endpoints.categorias}?desde=${desde}&hasta=${hasta}`),
                window.DashboardStore.obtener(),
                fetch(`${endpoints.gastosMes}?desde=${desde}&hasta=${hasta}`),
                showReales ? fetch(`${realEndpoints.ahorros}?desde=${desde}&hasta=${hasta}`) : Promise.resolve(null),
                showReales ? fetch(`${realEndpoints.gastosMes}?desde=${desde}&hasta=${hasta}`) : Promise.resolve(null)
            ]);
            
            if (!resTotales.ok) {
                throw new Error(`Error ${resTotales.status}: ${resTotales.statusText}`);
            }
            
            // Parsear todas las respuestas en paralelo
            const [dataTotales, dataTotalesPrev, dataCat, dataDashboard, dataGastoMes, dataAhorrosReal, dataGastosMesReal] = await Promise.all([
                resTotales.json(),
                (resTotalesPrev && resTotalesPrev.ok) ? resTotalesPrev.json() : Promise.resolve([]),
                resCat.json(),
                resDashboard,
                resGastoMes.json(),
                resAhorrosReal ? resAhorrosReal.json() : Promise.resolve(null),
                resGastosMesReal ? resGastosMesReal.json() : Promise.resolve(null)
            ]);
            
            if (!Array.isArray(dataTotales) || dataTotales.length === 0) {
                console.warn('⚠️ No hay datos para este período');
                actualizarResumenKpis({ desde, hasta });
                limpiarSparklinesKpi();
                return;
            }

            const resumenAnterior = window.DashboardData.resumirPeriodo(dataTotalesPrev);

            // Gastos por mes (ya cargados en paralelo)
            const labelsMeses = dashboardFeatures.simpleGastos ? dataTotales.map(m => m.mes) : Object.keys(dataGastoMes).sort();

            // Cálculos del periodo (ARQ-08: dashboard.data.js, sin DOM)
            const periodo = window.DashboardData.calcularPeriodo({ dataTotales, dataAhorrosReal, dataCat });
            const {
                totalAhorros, ahorrosMes, gastosConImpuestosMes, ingresosTotalesMes, ingresoNetoMes,
                incomeBruto, incomeNeto, totalGastosConImpuestos, ratioAhorro
            } = periodo;
            const cuentasRemuneradasPorCategoria = window.DashboardData.interesCuentasPorCategoria(dataDashboard?.cuenta_remunerada, desde, hasta);

            catSel = actualizarFiltroCategorias({ labelsMeses, dataGastoMes, dataGastosMesReal, showReales, catSel });

            const datasetsMesCat = construirDatasetsGastosMes({ labelsMeses, dataGastoMes, dataGastoMesReal: dataGastosMesReal, catSel, showReales });

            // Destruir gráficos previos
            Object.values(charts).forEach(chart => {
                if (chart) {
                    try {
                        chart.destroy();
                    } catch (e) {
                        console.warn('⚠️ Error destruyendo gráfico:', e);
                    }
                }
            });

            const estilo = leerEstiloGraficos();
            const optComun = crearOpcionesComunesGraficos();


            guardarPreferenciasDashboard({
                categoriaGasto: catSel || '',
                mostrarReales: !!showReales
            });

            actualizarResumenKpis({
                totalIngresos: incomeBruto,
                totalGastosConImpuestos,
                totalAhorros,
                ingresoNeto: incomeNeto,
                ratioAhorro,
                desde,
                hasta,
                comparativa: {
                    totalIngresos: resumenAnterior.ingresosBrutos,
                    totalGastosConImpuestos: resumenAnterior.gastosConImpuestos,
                    totalAhorros: resumenAnterior.ahorros,
                    ingresoNeto: resumenAnterior.ingresoNeto,
                    ratioAhorro: resumenAnterior.ratioAhorro
                }
            });

            crearSparklineKpi('dashSparkIngresos', 'ingresos', ingresosTotalesMes);
            crearSparklineKpi('dashSparkGastos', 'gastos', gastosConImpuestosMes);
            crearSparklineKpi('dashSparkAhorros', 'ahorros', ahorrosMes);
            crearSparklineKpi('dashSparkNeto', 'neto', ingresoNetoMes);

            const labelsTraducidos = obtenerLabelsTraducidos();

            if (dashboardFeatures.simpleMode) {
                pintarModoSimple(periodo, optComun, labelsTraducidos);
                return;
            }

            pintarGraficoTotales(periodo, { showReales, labelsTraducidos, estilo });
            pintarPorcentajes(periodo);
            pintarListasCategorias(periodo, { cuentasRemuneradasPorCategoria, showReales, dataGastosMesReal });

            // ===== GRÁFICO GASTOS POR MES Y CATEGORÍA =====

            crearGraficoGastosMes(labelsMeses, datasetsMesCat, optComun, labelsTraducidos);

            console.debug('✅ Dashboard actualizado correctamente');
            window._dashCharts = charts;
            window._dashData = { meses: labelsMeses, gastosMes: gastosConImpuestosMes, ingresosMes: ingresosTotalesMes, ahorrosMes };
            window.dispatchEvent(new CustomEvent('dashboardUpdated', { detail: { desde, hasta } }));
        } catch (error) {
            console.error('❌ Error actualizando dashboard:', error);
            actualizarResumenKpis({ desde, hasta });
            limpiarSparklinesKpi();
        } finally {
            setDashboardLoadingState(false);
        }
    }
    
    // ===== INICIALIZACIÓN =====
    const unAnioAtras = new Date(hoy.getFullYear()-1, hoy.getMonth(), hoy.getDate());

    const rangoGuardado = cargarRangoSeleccionado();
    const uiPrefs = cargarPreferenciasDashboard();
    if (rangoGuardado?.desde && rangoGuardado?.hasta) {
        document.getElementById('dashDesde').value = rangoGuardado.desde;
        document.getElementById('dashHasta').value = rangoGuardado.hasta;
    } else {
        document.getElementById('dashDesde').value = '';
        document.getElementById('dashHasta').value = '';
    }

    const dashboardToggleReal = document.getElementById('dashboardToggleReal');
    if (dashboardToggleReal) {
        dashboardToggleReal.checked = !!uiPrefs?.mostrarReales;
    }

    initDateRangeSlider();

    console.debug('📅 Fechas iniciales:', {
        desde: document.getElementById('dashDesde').value || window.Fechas.fechaLocal(unAnioAtras),
        hasta: document.getElementById('dashHasta').value || window.Fechas.fechaLocal(hoy)
    });

    actualizarQuickPeriodActivos();

    // ===== ACTUALIZAR SOLO GRÁFICO DE GASTOS POR CATEGORÍA =====
    async function actualizarGraficoGastosMes() {
        const desde = document.getElementById('dashDesde').value;
        const hasta = document.getElementById('dashHasta').value;
        const catSel = filtroGastoCategoria.value;
        const showReales = document.getElementById('dashboardToggleReal')?.checked;

        if (!desde || !hasta) return;

        try {
            // Obtener labels traducidos
            const labelsTraducidos = obtenerLabelsTraducidos();
            
            // Obtener gastos por mes y categoría
            const resGastoMes = await fetch(`${endpoints.gastosMes}?desde=${desde}&hasta=${hasta}`);
            const resGastoMesReal = showReales
                ? await fetch(`${realEndpoints.gastosMes}?desde=${desde}&hasta=${hasta}`)
                : null;
            const dataGastoMes = await resGastoMes.json();
            const dataGastoMesReal = resGastoMesReal ? await resGastoMesReal.json() : null;

            const labelsMeses = Object.keys(dataGastoMes).sort();
            const datasetsMesCat = construirDatasetsGastosMes({ labelsMeses, dataGastoMes, dataGastoMesReal, catSel, showReales });

            if (charts.gastosMes) {
                try {
                    charts.gastosMes.destroy();
                } catch (e) {
                    console.warn('⚠️ Error destruyendo gráfico:', e);
                }
            }
            crearGraficoGastosMes(labelsMeses, datasetsMesCat, crearOpcionesComunesGraficos(), labelsTraducidos);
            console.debug('✅ Gráfico de gastos actualizado');
        } catch (error) {
            console.error('❌ Error actualizando gráfico de gastos:', error);
        }
    }

    // Cargar inicial - con pequeño delay para asegurar que el DOM esté listo
    console.debug('⏳ Iniciando carga del dashboard...');
    setTimeout(() => {
        cargarCategorias().then(() => {
            actualizarDashboard();
        });
    }, 50);
    
    // Configurar listeners después de que el HTML esté disponible
    setupDateListeners();
    setupQuickPeriodListener();



}
    
