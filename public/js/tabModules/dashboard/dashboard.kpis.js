/**
 * Tarjetas KPI, estado de carga y textos del panel (ARQ-08, antes dentro de
 * initDashboard en dashboard.core.js). Solo tocan el DOM; no guardan estado.
 */
(function (global) {
    const { formatearEuro, formatearFechaDisplay, parsearFechaInput } = global.DashboardCoreUtils;

    function actualizarResumenKpis({ totalIngresos = 0, totalGastosConImpuestos = 0, totalAhorros = 0, ingresoNeto = 0, ratioAhorro = 0, desde = '', hasta = '', comparativa = null }) {
        const kpiIngresos = document.getElementById('dashKpiIngresos');
        const kpiGastos = document.getElementById('dashKpiGastos');
        const kpiAhorros = document.getElementById('dashKpiAhorros');
        const kpiNeto = document.getElementById('dashKpiNeto');
        const kpiRatio = document.getElementById('dashKpiRatio');
        const kpiPeriodoIngresos = document.getElementById('dashKpiPeriodoIngresos');
        const kpiPeriodoGastos = document.getElementById('dashKpiPeriodoGastos');
        const kpiPeriodoNeto = document.getElementById('dashKpiPeriodoNeto');
        const kpiDeltaIngresos = document.getElementById('dashKpiDeltaIngresos');
        const kpiDeltaGastos = document.getElementById('dashKpiDeltaGastos');
        const kpiDeltaAhorros = document.getElementById('dashKpiDeltaAhorros');
        const kpiDeltaNeto = document.getElementById('dashKpiDeltaNeto');

        const desdeDate = parsearFechaInput(desde);
        const hastaDate = parsearFechaInput(hasta);
        const periodoTexto = (desdeDate && hastaDate)
            ? `${formatearFechaDisplay(desdeDate)} - ${formatearFechaDisplay(hastaDate)}`
            : (traducir('dashboard.periodoActivo', 'Periodo activo'));

        if (kpiIngresos) kpiIngresos.textContent = formatearEuro(totalIngresos);
        if (kpiGastos) kpiGastos.textContent = formatearEuro(totalGastosConImpuestos);
        if (kpiAhorros) kpiAhorros.textContent = formatearEuro(totalAhorros);
        if (kpiNeto) kpiNeto.textContent = formatearEuro(ingresoNeto);
        if (kpiRatio) kpiRatio.textContent = `${traducir('dashboard.ratioAhorro', 'Ratio ahorro')} ${ratioAhorro.toFixed(1)}%`;
        if (kpiPeriodoIngresos) kpiPeriodoIngresos.textContent = periodoTexto;
        if (kpiPeriodoGastos) kpiPeriodoGastos.textContent = periodoTexto;
        if (kpiPeriodoNeto) kpiPeriodoNeto.textContent = periodoTexto;

        const formatDeltaEuro = (current, previous) => {
            const delta = (Number(current) || 0) - (Number(previous) || 0);
            const sign = delta > 0 ? '+' : '';
            return `${sign}${formatearEuro(delta)}`;
        };

        const applyDelta = (el, text, delta) => {
            if (!el) return;
            el.textContent = text;
            el.classList.remove('is-positive', 'is-negative', 'is-neutral');
            if (delta > 0) el.classList.add('is-positive');
            else if (delta < 0) el.classList.add('is-negative');
            else el.classList.add('is-neutral');
        };

        if (comparativa && typeof comparativa === 'object') {
            const labelVs = traducir('dashboard.vsPeriodoAnterior', 'vs periodo anterior');

            const deltaIngresos = (Number(totalIngresos) || 0) - (Number(comparativa.totalIngresos) || 0);
            const deltaGastos = (Number(totalGastosConImpuestos) || 0) - (Number(comparativa.totalGastosConImpuestos) || 0);
            const deltaAhorros = (Number(totalAhorros) || 0) - (Number(comparativa.totalAhorros) || 0);
            const deltaNeto = (Number(ingresoNeto) || 0) - (Number(comparativa.ingresoNeto) || 0);

            applyDelta(kpiDeltaIngresos, `${labelVs}: ${formatDeltaEuro(totalIngresos, comparativa.totalIngresos)}`, deltaIngresos);
            applyDelta(kpiDeltaGastos, `${labelVs}: ${formatDeltaEuro(totalGastosConImpuestos, comparativa.totalGastosConImpuestos)}`, deltaGastos);
            applyDelta(kpiDeltaAhorros, `${labelVs}: ${formatDeltaEuro(totalAhorros, comparativa.totalAhorros)}`, deltaAhorros);
            applyDelta(kpiDeltaNeto, `${labelVs}: ${formatDeltaEuro(ingresoNeto, comparativa.ingresoNeto)}`, deltaNeto);
        } else {
            const textoBase = traducir('dashboard.sinComparativa', 'Sin comparativa');
            applyDelta(kpiDeltaIngresos, textoBase, 0);
            applyDelta(kpiDeltaGastos, textoBase, 0);
            applyDelta(kpiDeltaAhorros, textoBase, 0);
            applyDelta(kpiDeltaNeto, textoBase, 0);
        }
    }

    function setDashboardLoadingState(isLoading) {
        const dashboardContainer = document.getElementById('dashboard');
        const loader = document.getElementById('dashboardLoader');

        if (dashboardContainer) {
            dashboardContainer.classList.toggle('is-loading', !!isLoading);
        }
        if (loader) {
            loader.classList.toggle('hidden', !isLoading);
        }
    }

    // ===== Función para obtener labels traducidos =====
    function obtenerLabelsTraducidos() {
        const textos = {
            ingresos: traducir('dashboard.totalIngresos', 'Total Ingreso'),
            gastos: traducir('dashboard.gastos', 'Gastos'),
            ahorros: traducir('dashboard.ahorros', 'Ahorros'),
            impuestosTotales: traducir('resumen.totalImpuestos', 'Total Impuestos'),
            impuestosCategoria: traducir('dashboard.impuestosCategoria', 'Impuestos'),
            ingresosPorCategoria: traducir('dashboard.ingresosPorCategoria', 'Ingresos por Categoría'),
            gastosPorCategoria: traducir('dashboard.gastosPorCategoria', 'Gastos por Categoría'),
            media: traducir('dashboard.media', 'Media'),
            varianza: traducir('dashboard.varianza', 'Varianza'),
            desviacion: traducir('dashboard.desviacion', 'Desviación'),
            desviacionAbrev: traducir('dashboard.desviacionAbrev', 'Desv'),
            mediaTotal: traducir('dashboard.mediaTotal', 'Media Total'),
            mediaMensualTotal: traducir('dashboard.mediaMensualTotal', 'Media mensual total'),
            cuentasRemuneradas: traducir('dashboard.cuentasRemuneradas', 'Cuentas Remuneradas'),
            cuentasRemuneradasNeto: traducir('dashboard.cuentasRemuneradasNeto', 'Ctas. Rem. (neto)'),
            retencionCR: traducir('dashboard.retencionCR', 'Retención CR'),
            impuestosIngresos: traducir('dashboard.impuestosIngresos', 'Impuesto Renta'),
            impuestosOtros: traducir('dashboard.impuestosOtros', 'Impuesto Otros')
        };
        return textos;
    }

    global.DashboardKpis = { actualizarResumenKpis, setDashboardLoadingState, obtenerLabelsTraducidos };
}(window));
