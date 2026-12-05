/**
 * Cálculos del panel sin DOM ni Chart.js (ARQ-08, antes dentro de
 * actualizarDashboard en dashboard.core.js). Se pueden probar por separado.
 */
(function (global) {
    const suma = arr => arr.reduce((s, v) => s + v, 0);

    /**
     * Series mensuales y totales del periodo.
     * @param {Array}  dataTotales      filas de /ahorros-mes
     * @param {Array}  [dataAhorrosReal] filas de /ahorros-mes-real (o null)
     * @param {Object} dataCat          /categorias-periodo ({ ingresos, gastos })
     * @param {Array}  dataImpuestosMes filas de /impuestos-mes
     * @param {Object} dataGastoMes     /gastos-categoria-mes ({ mes: { categoria: importe } })
     * @param {string[]} labelsMeses    meses del gráfico de gastos
     * @param {boolean} simpleMode      sin impuestos propios (tablas impuestos_*)
     */
    function calcularPeriodo({ dataTotales, dataAhorrosReal, dataCat, dataImpuestosMes, dataGastoMes, labelsMeses, simpleMode }) {
        const totalIngresos = dataTotales.reduce((sum, m) => sum + (m.ingresos || 0), 0); // ingresos netos base
        const totalGastos = dataTotales.reduce((sum, m) => sum + (m.total_gastos ?? m.gastos ?? 0), 0);
        const totalCuentasRemuneradas = dataTotales.reduce((sum, m) => sum + (m.cuentas_remuneradas || 0), 0);
        const totalAhorros = dataTotales.reduce((sum, m) => sum + (m.ahorros || 0), 0);

        const meses = dataTotales.map(m => m.mes);
        const ingresosMes = dataTotales.map(m => m.ingresos || 0);
        const cuentasRemuneradasMes = dataTotales.map(m => m.cuentas_remuneradas || 0);
        const gastosMes = dataTotales.map(m => m.gastos || 0);
        const ahorrosMes = dataTotales.map(m => m.ahorros || 0);
        const retencionCRMes = dataTotales.map(m => m.retencion_cr || 0);
        const cuentasRemuneradasNetasMes = cuentasRemuneradasMes.map((cr, idx) => cr - retencionCRMes[idx]);
        const totalRetencionCR = suma(retencionCRMes);

        const ingresosRealesMes = Array.isArray(dataAhorrosReal) ? dataAhorrosReal.map(m => m.ingresos || 0) : [];
        const ahorrosRealesMes = Array.isArray(dataAhorrosReal) ? dataAhorrosReal.map(m => m.ahorros || 0) : [];

        const catIngresos = Object.keys(dataCat?.ingresos || {});
        const valIngresos = Object.values(dataCat?.ingresos || {});
        const catGastos = Object.keys(dataCat?.gastos || {});
        const valGastos = Object.values(dataCat?.gastos || {});

        // Impuestos sobre ingresos (retenciones), por mes
        const impuestosMes = (Array.isArray(dataImpuestosMes) ? dataImpuestosMes : []).map(m => m.impuestos || 0);
        const totalImpuestosIngresos = suma(impuestosMes);
        // La retención de la CR se muestra aparte: se resta para no contarla dos veces
        const totalImpuestosIngresosNoCR = Math.max(0, totalImpuestosIngresos - totalRetencionCR);
        const impuestosIngresosNetMes = impuestosMes.map((imp, idx) => Math.max(0, imp - retencionCRMes[idx]));

        // Impuestos propios (tablas impuestos_puntuales/mensuales), categoría 'taxes'
        const totalImpuestosStandalone = simpleMode ? 0 : labelsMeses.reduce((sum, mes) => sum + (dataGastoMes[mes]?.['taxes'] || 0), 0);
        const impuestosStandaloneMes = meses.map(mes => dataGastoMes?.[mes]?.['taxes'] || 0);

        const gastosConImpuestosMes = gastosMes.map((g, idx) => g + (impuestosStandaloneMes[idx] || 0));
        const ingresosTotalesMes = ingresosMes.map((ing, idx) => ing + (cuentasRemuneradasMes[idx] || 0) + (impuestosMes[idx] || 0));
        const ingresoNetoMes = ingresosTotalesMes.map((ingBruto, idx) => ingBruto - (impuestosMes[idx] || 0));
        const incomeBruto = totalIngresos + totalCuentasRemuneradas + totalImpuestosIngresos;
        const incomeNeto = incomeBruto - totalImpuestosIngresos;
        const totalGastosConImpuestos = totalGastos + totalImpuestosStandalone;
        const ratioAhorro = incomeBruto > 0 ? (totalAhorros / incomeBruto) * 100 : 0;

        return {
            meses, totalIngresos, totalGastos, totalCuentasRemuneradas, totalAhorros,
            ingresosMes, cuentasRemuneradasMes, gastosMes, ahorrosMes, retencionCRMes,
            cuentasRemuneradasNetasMes, totalRetencionCR, ingresosRealesMes, ahorrosRealesMes,
            catIngresos, valIngresos, catGastos, valGastos,
            impuestosMes, totalImpuestosIngresos, totalImpuestosIngresosNoCR, impuestosIngresosNetMes,
            totalImpuestosStandalone, impuestosStandaloneMes, gastosConImpuestosMes,
            ingresosTotalesMes, ingresoNetoMes, incomeBruto, incomeNeto, totalGastosConImpuestos, ratioAhorro
        };
    }

    /**
     * Interés de cada cuenta remunerada repartido por categoría, en proporción
     * a los días de la cuenta que caen dentro del periodo [desde, hasta].
     * Una cuenta abierta (sin hasta o '9999-12') llega hasta el mes en curso,
     * igual que su interes_generado; antes se repartía hasta el año 9999 y su
     * interés en el periodo salía casi cero (BUG-44).
     */
    function interesCuentasPorCategoria(cuentas, desde, hasta, hoy = new Date()) {
        const porCategoria = {};
        const finCuentaAbierta = new Date(hoy.getFullYear(), hoy.getMonth(), 28);
        (Array.isArray(cuentas) ? cuentas : []).forEach(cr => {
            const crDesde = new Date(cr.desde + "-28");
            const abierta = !cr.hasta || cr.hasta === '9999-12';
            const crHasta = abierta ? finCuentaAbierta : new Date(cr.hasta + "-28");
            const desdeDate = new Date(desde);
            const hastaDate = new Date(hasta);

            // Solapamiento entre la cuenta y el periodo
            const overlapDesde = desdeDate > crDesde ? desdeDate : crDesde;
            const overlapHasta = hastaDate < crHasta ? hastaDate : crHasta;
            if (overlapDesde > overlapHasta) return;

            const diasTotalCuenta = Math.max(1, Math.floor((crHasta - crDesde) / (1000 * 60 * 60 * 24)));
            const diasSolapamiento = Math.max(1, Math.floor((overlapHasta - overlapDesde) / (1000 * 60 * 60 * 24)));
            const interesProporcional = (cr.interes_generado || 0) * (diasSolapamiento / diasTotalCuenta);
            porCategoria[cr.categoria] = (porCategoria[cr.categoria] || 0) + interesProporcional;
        });
        return porCategoria;
    }

    // Media y desviación típica muestral (para los títulos de los gráficos)
    function calcularMedia(arr) {
        const validos = arr.filter(v => !isNaN(v));
        if (validos.length === 0) return 0;
        return validos.reduce((a, b) => a + b, 0) / validos.length;
    }

    function calcularVarianza(arr) {
        const validos = arr.filter(v => !isNaN(v));
        const n = validos.length;
        if (n <= 1) return 0;

        const media = calcularMedia(validos);

        // Varianza muestral (n - 1) → correcta para análisis financiero
        const suma = validos.reduce((acc, val) => {
            return acc + Math.pow(val - media, 2);
        }, 0);

        return suma / (n - 1);
    }


    function calcularDesviacion(arr) {
        return Math.sqrt(calcularVarianza(arr));
    }

    global.DashboardData = { calcularPeriodo, interesCuentasPorCategoria, calcularMedia, calcularVarianza, calcularDesviacion };
}(window));
