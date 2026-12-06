/**
 * Cálculos del panel sin DOM ni Chart.js (ARQ-08, antes dentro de
 * actualizarDashboard en dashboard.core.js). Se pueden probar por separado.
 */
(function (global) {
    const suma = arr => arr.reduce((s, v) => s + v, 0);

    const n = v => Number(v) || 0;
    const sumaCampo = (filas, f) => filas.reduce((s, m) => s + f(m), 0);

    // Definición única de cada magnitud sobre una fila de /ahorros-mes
    // (dashboardService.getAhorrosMes). El periodo actual y el de comparación
    // salen de aquí; antes el actual mezclaba /impuestos-mes y no coincidían.
    const campos = {
        ingresoBruto: m => n(m.total_ingreso),
        impuestoRenta: m => n(m.impuesto_renta),
        ingresoNeto: m => n(m.total_ingreso) - n(m.impuesto_renta),
        gastos: m => n(m.total_gastos),
        impuestoOtros: m => n(m.impuesto_otros),
        gastosConImpuestos: m => n(m.total_gastos) + n(m.impuesto_otros),
        ahorros: m => n(m.ahorros),
        retencionCR: m => n(m.retencion_cr)
    };

    /**
     * KPIs de un periodo: lo que enseñan las tarjetas y su comparativa.
     * @param {Array} dataTotales filas de /ahorros-mes
     */
    function resumirPeriodo(dataTotales) {
        const filas = Array.isArray(dataTotales) ? dataTotales : [];
        const ingresosBrutos = sumaCampo(filas, campos.ingresoBruto);
        const ahorros = sumaCampo(filas, campos.ahorros);
        return {
            ingresosBrutos,
            ingresoNeto: sumaCampo(filas, campos.ingresoNeto),
            gastosConImpuestos: sumaCampo(filas, campos.gastosConImpuestos),
            ahorros,
            ratioAhorro: ingresosBrutos > 0 ? (ahorros / ingresosBrutos) * 100 : 0
        };
    }

    /**
     * Series mensuales y totales del periodo.
     * @param {Array}  dataTotales      filas de /ahorros-mes
     * @param {Array}  [dataAhorrosReal] filas de /ahorros-mes-real (o null)
     * @param {Object} dataCat          /categorias-periodo ({ ingresos, gastos })
     */
    function calcularPeriodo({ dataTotales, dataAhorrosReal, dataCat }) {
        const filas = Array.isArray(dataTotales) ? dataTotales : [];
        const serie = f => filas.map(f);
        const resumen = resumirPeriodo(filas);

        const meses = serie(m => m.mes);
        const gastosMes = serie(m => n(m.gastos));
        const ahorrosMes = serie(campos.ahorros);
        const retencionCRMes = serie(campos.retencionCR);
        const cuentasRemuneradasNetasMes = serie(m => n(m.cuentas_remuneradas) - n(m.retencion_cr));
        // Impuesto sobre la renta sin la retención de la CR, que va en su propia serie
        const impuestosIngresosNetMes = serie(m => campos.impuestoRenta(m) - campos.retencionCR(m));

        const ingresosRealesMes = Array.isArray(dataAhorrosReal) ? dataAhorrosReal.map(m => n(m.ingresos)) : [];
        const ahorrosRealesMes = Array.isArray(dataAhorrosReal) ? dataAhorrosReal.map(m => n(m.ahorros)) : [];

        return {
            meses, gastosMes, ahorrosMes, retencionCRMes, cuentasRemuneradasNetasMes, impuestosIngresosNetMes,
            ingresosRealesMes, ahorrosRealesMes,
            ingresosTotalesMes: serie(campos.ingresoBruto),
            ingresoNetoMes: serie(campos.ingresoNeto),
            gastosConImpuestosMes: serie(campos.gastosConImpuestos),
            totalGastos: sumaCampo(filas, campos.gastos),
            totalAhorros: resumen.ahorros,
            totalRetencionCR: suma(retencionCRMes),
            totalImpuestosIngresosNoCR: suma(impuestosIngresosNetMes),
            totalImpuestosStandalone: sumaCampo(filas, campos.impuestoOtros),
            incomeBruto: resumen.ingresosBrutos,
            incomeNeto: resumen.ingresoNeto,
            totalGastosConImpuestos: resumen.gastosConImpuestos,
            ratioAhorro: resumen.ratioAhorro,
            catIngresos: Object.keys(dataCat?.ingresos || {}),
            valIngresos: Object.values(dataCat?.ingresos || {}),
            catGastos: Object.keys(dataCat?.gastos || {}),
            valGastos: Object.values(dataCat?.gastos || {})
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

    global.DashboardData = { resumirPeriodo, calcularPeriodo, interesCuentasPorCategoria, calcularMedia, calcularVarianza, calcularDesviacion };
}(window));
