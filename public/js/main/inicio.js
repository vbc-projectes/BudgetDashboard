/**
 * Pestaña Inicio (ARQ-11, antes en finance-home.js): KPIs y gráficos del
 * periodo, próximos gastos, presupuestos y la valoración de la cartera, que
 * también usan Hucha y el resumen de periodos.
 */

// REN-03: una sola valoración de la cartera para Inicio y Hucha (había tres copias,
// una con los precios en serie). Sin precio, la posición cuenta a coste, como en el
// widget y en Inversiones (BUG-13).
const PRECIOS_EN_PARALELO = 4;

async function valorMercadoPosiciones(posiciones) {
    const valores = await window.TabUiCommonUtils.mapConLimite(posiciones || [], PRECIOS_EN_PARALELO, async (pos) => {
        const precio = await window.PreciosStore.obtener(pos.ticker);
        return Number.isFinite(precio) && precio > 0
            ? (Number(pos.cantidad) || 0) * precio
            : (Number(pos.coste_total) || 0);
    });
    return valores.reduce((s, v) => s + v, 0);
}

let inicioEvolucionChart = null;

// ===== CACHE DE PORTFOLIO =====
const PORTFOLIO_CACHE_TTL = 20 * 60 * 1000; // 20 minutos
let portfolioResultCache = null;

function sumField(arr, field) {
    return (Array.isArray(arr) ? arr : []).reduce((acc, item) => acc + (Number(item?.[field]) || 0), 0);
}

/**
 * Totales de un conjunto de filas de /ahorros-mes. Acepta las dos formas que
 * devuelve el backend (total_ingreso/total_gastos o el desglose por campos).
 */
function resumirMeses(rows) {
    return {
        ingresos: sumField(rows, 'total_ingreso') || (sumField(rows, 'ingresos') + sumField(rows, 'impuestos_ingresos') + sumField(rows, 'cuentas_remuneradas')),
        gastos: sumField(rows, 'total_gastos') || sumField(rows, 'gastos'),
        ahorro: sumField(rows, 'ahorros'),
        impuestos: (sumField(rows, 'impuesto_renta') + sumField(rows, 'impuesto_otros')) || (sumField(rows, 'impuestos_otros') + sumField(rows, 'impuestos_ingresos'))
    };
}

function getPeriodLabel(periodo) {
    const labels = {
        '1mes': { key: 'periodos.label_mes_actual', fallback: 'Mes actual' },
        '3meses': { key: 'periodos.label_ultimos_3_meses', fallback: 'Últimos 3 meses' },
        '6meses': { key: 'periodos.label_ultimos_6_meses', fallback: 'Últimos 6 meses' },
        '1año': { key: 'periodos.label_ultimos_12_meses', fallback: 'Últimos 12 meses' },
        '5años': { key: 'periodos.label_ultimos_5_anios', fallback: 'Últimos 5 años' },
        '10años': { key: 'periodos.label_ultimos_10_anios', fallback: 'Últimos 10 años' },
        'proximo1mes': { key: 'periodos.label_proximo_mes', fallback: 'Próximo mes' },
        'proximos3meses': { key: 'periodos.label_proximos_3_meses', fallback: 'Próximos 3 meses' },
        'proximos6meses': { key: 'periodos.label_proximos_6_meses', fallback: 'Próximos 6 meses' }
    };
    const selected = labels[periodo] || { key: 'periodos.label_periodo_seleccionado', fallback: 'Período seleccionado' };
    return traducir(selected.key, selected.fallback);
}

function getMonthCountForPeriod(periodo) {
    const monthsByPeriod = {
        '1mes': 1,
        '3meses': 3,
        '6meses': 6,
        '1año': 12,
        '5años': 60,
        '10años': 120,
        'proximo1mes': 1,
        'proximos3meses': 3,
        'proximos6meses': 6
    };
    return monthsByPeriod[periodo] || 1;
}

function clipPeriodMonths(data, monthCount) {
    return (Array.isArray(data) ? data : [])
        .filter((m) => m && m.mes)
        .sort((a, b) => String(a.mes).localeCompare(String(b.mes)))
        .slice(-monthCount);
}

function getInicioDateRange(periodo) {
    const now = new Date();
    const monthCount = getMonthCountForPeriod(periodo);
    const isFuture = ['proximo1mes', 'proximos3meses', 'proximos6meses'].includes(periodo);

    // Período actual o futuro en meses completos
    const desdeDate = isFuture
        ? new Date(now.getFullYear(), now.getMonth() + 1, 1)
        : new Date(now.getFullYear(), now.getMonth() - (monthCount - 1), 1);
    const hastaDate = isFuture
        ? new Date(now.getFullYear(), now.getMonth() + monthCount + 1, 0)
        : new Date(now.getFullYear(), now.getMonth() + 1, 0);

    // Formato local YYYY-MM-DD para evitar desfases por zona horaria de toISOString()
    const toISODate = (date) => {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    // Período anterior: misma cantidad de meses completos
    const prevHastaDate = new Date(desdeDate.getFullYear(), desdeDate.getMonth(), 0);
    const prevDesdeDate = new Date(desdeDate.getFullYear(), desdeDate.getMonth() - monthCount, 1);

    return {
        desde: toISODate(desdeDate),
        hasta: toISODate(hastaDate),
        prevDesde: toISODate(prevDesdeDate),
        prevHasta: toISODate(prevHastaDate)
    };
}

function getReferenceMonthForPeriod(periodo) {
    const { hasta } = getInicioDateRange(periodo);
    return String(hasta || '').slice(0, 7);
}

function renderInicioCategorias(gastosPorCategoria = {}) {
    const container = document.getElementById('inicioCategoriasList');
    if (!container) return;

    container.innerHTML = window.UI.listaCategorias(gastosPorCategoria, {
        maximo: 6,
        vacio: traducir('inicio.sinDatosPeriodo', 'Sin datos para este período')
    });
}

function renderInicioEvolucion(ahorrosMes = [], ahorrosPrev = []) {
    const canvas = document.getElementById('inicioEvolucionChart');
    if (!canvas || typeof Chart === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const successColor = window.UI.token('--success');
    const dangerColor = window.UI.token('--danger');
    const primaryColor = window.UI.token('--primary');
    const textColor = window.UI.token('--text-secondary');
    const blanco = window.UI.token('--bg-white');
    const hexToRgba = window.UI.conAlfa;

    const monthCount = getMonthCountForPeriod(periodoActual);

    const formatMesLabel = (mes) => {
        if (!mes || typeof mes !== 'string') return '';
        const [year, month] = mes.split('-');
        return `${month}/${String(year).slice(2)}`;
    };

    // Incluir período actual + período de comparación (anterior equivalente)
    const currentClipped = clipPeriodMonths(ahorrosMes, monthCount);
    const prevClipped = clipPeriodMonths(ahorrosPrev, monthCount);
    const puntos = [...prevClipped, ...currentClipped]
        .sort((a, b) => String(a.mes).localeCompare(String(b.mes)))
        .slice(-(monthCount * 2));

    const labels = puntos.map((m) => formatMesLabel(m.mes));
    const ingresos = puntos.map((m) => Number(m.total_ingreso) || ((Number(m.ingresos) || 0) + (Number(m.impuestos_ingresos) || 0) + (Number(m.cuentas_remuneradas) || 0)));
    const gastos = puntos.map((m) => Number(m.total_gastos) || (Number(m.gastos) || 0));
    const ahorros = puntos.map((m) => Number(m.ahorros) || 0);

    // Con el período "1 Mes" solo hay 2 puntos: con marcadores de 2px la
    // gráfica parecía una tendencia continua y dramática en vez de dos
    // valores mensuales sueltos. Se agrandan cuando hay pocos puntos.
    const pocosPuntos = puntos.length <= 3;
    const puntoRadio = pocosPuntos ? 5 : 2.2;
    const puntoRadioHover = pocosPuntos ? 7 : 4;

    const makeGradient = (color, alphaTop, alphaBottom) => {
        const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height || 220);
        gradient.addColorStop(0, hexToRgba(color, alphaTop));
        gradient.addColorStop(1, hexToRgba(color, alphaBottom));
        return gradient;
    };

    const ingresosGradient = makeGradient(successColor, 0.35, 0.03);
    const gastosGradient = makeGradient(dangerColor, 0.33, 0.03);
    const ahorrosGradient = makeGradient(primaryColor, 0.3, 0.03);

    if (inicioEvolucionChart) {
        try { inicioEvolucionChart.destroy(); } catch (_) { /* ya destruido */ }
        inicioEvolucionChart = null;
    }

    inicioEvolucionChart = new Chart(canvas, {
        type: 'line',
        devicePixelRatio: Math.max(1, window.devicePixelRatio || 1),
        data: {
            labels,
            datasets: [
                {
                    label: traducir('inicio.graficoIngresosBrutos', 'Ingresos brutos'),
                    data: ingresos,
                    borderColor: successColor,
                    backgroundColor: ingresosGradient,
                    pointBackgroundColor: successColor,
                    pointBorderColor: blanco,
                    pointBorderWidth: 1,
                    tension: 0.38,
                    borderWidth: 2.4,
                    pointRadius: puntoRadio,
                    pointHoverRadius: puntoRadioHover,
                    fill: true
                },
                {
                    label: traducir('dashboard.gastos', 'Gastos'),
                    data: gastos,
                    borderColor: dangerColor,
                    backgroundColor: gastosGradient,
                    pointBackgroundColor: dangerColor,
                    pointBorderColor: blanco,
                    pointBorderWidth: 1,
                    tension: 0.38,
                    borderWidth: 2.4,
                    pointRadius: puntoRadio,
                    pointHoverRadius: puntoRadioHover,
                    fill: true
                },
                {
                    label: traducir('dashboard.ahorros', 'Ahorros'),
                    data: ahorros,
                    borderColor: primaryColor,
                    backgroundColor: ahorrosGradient,
                    pointBackgroundColor: primaryColor,
                    pointBorderColor: blanco,
                    pointBorderWidth: 1,
                    tension: 0.38,
                    borderWidth: 2.4,
                    borderDash: [5, 4],
                    pointRadius: puntoRadio,
                    pointHoverRadius: puntoRadioHover,
                    fill: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                tooltip: {
                    backgroundColor: window.UI.rgba('--gray-900-rgb', 0.9),
                    borderColor: window.UI.rgba('--gray-400-rgb', 0.45),
                    borderWidth: 1,
                    padding: 10,
                    titleFont: { size: 12, weight: '700' },
                    bodyFont: { size: 12 },
                    callbacks: {
                        label: function(ctxItem) {
                            return `${ctxItem.dataset.label}: ${formatearEuro(ctxItem.raw || 0)}`;
                        }
                    }
                },
                legend: {
                    position: 'top',
                    labels: {
                        boxWidth: 10,
                        boxHeight: 10,
                        usePointStyle: true,
                        color: textColor,
                        font: {
                            size: 11,
                            weight: '600',
                            family: 'Segoe UI, system-ui, sans-serif'
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: { color: hexToRgba(primaryColor, 0.08) },
                    ticks: {
                        color: textColor,
                        font: { size: 11, weight: '600', family: 'Segoe UI, system-ui, sans-serif' }
                    }
                },
                y: {
                    grid: { color: hexToRgba(primaryColor, 0.12) },
                    ticks: {
                        color: textColor,
                        font: { size: 11, family: 'Segoe UI, system-ui, sans-serif' },
                        callback: function(value) {
                            return formatearEuro(value);
                        }
                    }
                }
            }
        }
    });
}

function renderInicioDeltas(currentMes, prevMes) {
    const cur = resumirMeses(currentMes);
    const prev = resumirMeses(prevMes);

    const label = getPeriodLabel(periodoActual);

    const deltaBadge = (cur, prev) => {
        const variation = cur - prev;
        const sign = variation >= 0 ? '+' : '-';
        const cls = variation >= 0 ? 'pos' : 'neg';
        const amount = formatearEuro(Math.abs(variation));

        if (prev === 0) {
            return `<span class="inicio-delta ${cls}">${sign}${amount}</span>`;
        }

        const pct = ((cur / prev) - 1) * 100;
        return `<span class="inicio-delta ${cls}">${sign}${amount} (${sign}${Math.abs(pct).toFixed(1)}%)</span>`;
    };

    const setNote = (id, label, badge) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerHTML = badge ? `${label} ${badge}` : label;
    };

    setNote('inicio-note-saldo', label, deltaBadge(cur.ahorro, prev.ahorro));
    setNote('inicio-note-ingresos', label, deltaBadge(cur.ingresos, prev.ingresos));
    setNote('inicio-note-gastos', label, deltaBadge(cur.gastos, prev.gastos));
    setNote('inicio-note-taxes', label, deltaBadge(cur.impuestos, prev.impuestos));
}

/**
 * Lista de gastos puntuales de Inicio (máx. 15 filas + "y N más"). Con isFuture,
 * cada fila lleva un aviso de urgencia (Hoy, Mañana, Nd, Vencido); si no, la fecha.
 * `gastos` ya viene filtrado, ordenado y con `_date`.
 */
function renderListaGastosInicio({ listEl, totalEl, gastos, today, isFuture, emptyText }) {
    const MAX_ITEMS = 15;
    const shown = gastos.slice(0, MAX_ITEMS);
    const remaining = gastos.length - shown.length;
    const allTotal = gastos.reduce((s, g) => s + (g.monto || 0), 0);
    const shownTotal = shown.reduce((s, g) => s + (g.monto || 0), 0);

    if (totalEl) totalEl.textContent = gastos.length > 0 ? formatearEuro(allTotal) : '';

    if (gastos.length === 0) {
        listEl.innerHTML = `
            <div class="inicio-prox-empty">
                <i class="fas fa-check-circle"></i>
                ${emptyText}
            </div>`;
        return;
    }

    const escH = window.TabTextUtils.escapeHtml;

    listEl.innerHTML = shown.map(g => {
        const diffDays = Math.round((g._date - today) / (1000 * 60 * 60 * 24));
        const dateLabel = g._date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
        const dateLabelShort = g._date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' });

        let badgeHtml = '';
        let rowClass = '';
        if (isFuture) {
            const urgency = diffDays <= 3 ? 'urgent' : diffDays <= 7 ? 'soon' : '';
            const badgeText = diffDays === 0 ? 'Hoy'
                : diffDays === 1 ? 'Mañana'
                : diffDays < 0  ? 'Vencido'
                : `${diffDays}d`;
            badgeHtml = `<span class="gcal-proximo-badge ${urgency}">${badgeText}</span>`;
            rowClass = urgency;
        } else {
            badgeHtml = `<span class="gcal-proximo-badge">${dateLabel}</span>`;
        }

        return `<div class="gcal-proximo-item ${rowClass}">
            <span class="gcal-proximo-date">${isFuture ? dateLabel : dateLabelShort}</span>
            ${badgeHtml}
            <span class="gcal-proximo-desc">${escH(g.descripcion)}</span>
            ${g.categoria ? `<span class="gcal-proximo-cat">${escH(g.categoria)}</span>` : ''}
            <span class="gcal-proximo-amount">${formatearEuro(g.monto)}</span>
        </div>`;
    }).join('')
    + (remaining > 0
        ? `<div class="inicio-prox-more">y ${remaining} más — ${formatearEuro(allTotal - shownTotal)} adicionales</div>`
        : '');
}

function renderInicioProximosGastos(gastosPuntuales, desde, hasta) {
    const section   = document.getElementById('inicio-proximos-section');
    const titleEl   = document.getElementById('inicio-proximos-title');
    const subtitleEl = document.getElementById('inicio-proximos-subtitle');
    const listEl    = document.getElementById('inicio-proximos-list');
    const totalEl   = document.getElementById('inicio-proximos-total');
    if (!section || !listEl) return;

    const isFuture = ['proximo1mes', 'proximos3meses', 'proximos6meses'].includes(periodoActual);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const desdeDate = desde ? new Date(desde + 'T00:00:00') : null;
    const hastaDate = hasta ? new Date(hasta + 'T23:59:59') : null;

    const filtered = (gastosPuntuales || [])
        .filter(g => {
            if (!g.fecha) return false;
            const d = new Date(g.fecha + 'T00:00:00');
            return (!desdeDate || d >= desdeDate) && (!hastaDate || d <= hastaDate);
        })
        .map(g => ({ ...g, _date: new Date(g.fecha + 'T00:00:00') }))
        .sort((a, b) => isFuture ? a._date - b._date : b._date - a._date);

    if (titleEl) {
        titleEl.innerHTML = isFuture
            ? '<i class="fas fa-clock"></i> Próximos gastos'
            : '<i class="fas fa-calendar-day"></i> Gastos del período';
    }
    if (subtitleEl) subtitleEl.textContent = getPeriodLabel(periodoActual);

    renderListaGastosInicio({ listEl, totalEl, gastos: filtered, today, isFuture, emptyText: 'Sin gastos puntuales para este período' });
}

// Widget independiente del selector de período: siempre gastos puntuales con
// fecha >= hoy, sin importar qué período (1 Mes, Próximos 3 meses...) esté
// activo arriba. Usa la misma lista de gastos_puntuales que ya trae /dashboard.
function renderInicioProximosGastosFijo(gastosPuntuales) {
    const listEl  = document.getElementById('inicio-proximos-fijo-list');
    const totalEl = document.getElementById('inicio-proximos-fijo-total');
    if (!listEl) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const filtered = (gastosPuntuales || [])
        .filter(g => g.fecha && new Date(g.fecha + 'T00:00:00') >= today)
        .map(g => ({ ...g, _date: new Date(g.fecha + 'T00:00:00') }))
        .sort((a, b) => a._date - b._date);

    renderListaGastosInicio({ listEl, totalEl, gastos: filtered, today, isFuture: true, emptyText: 'Sin próximos gastos puntuales' });
}

async function renderInicioInsights() {
    if (!document.getElementById('inicioCategoriasList')) return;

    let ahorrosMes = [], ahorrosPrev = [], categoriasData = { gastos: {} }, gastosPuntuales = [];
    let _desdeRange = '', _hastaRange = '';

    try {
        const { desde, hasta, prevDesde, prevHasta } = getInicioDateRange(periodoActual);
        _desdeRange = desde;
        _hastaRange = hasta;
        const [ahorrosRes, categoriasRes, ahorrosPrevRes, dashData] = await Promise.all([
            fetch(`/ahorros-mes?desde=${desde}&hasta=${hasta}`),
            fetch(`/categorias-periodo?desde=${desde}&hasta=${hasta}`),
            fetch(`/ahorros-mes?desde=${prevDesde}&hasta=${prevHasta}`),
            window.DashboardStore.obtener().catch(() => null)
        ]);
        if (ahorrosRes.ok) ahorrosMes = (await ahorrosRes.json()) || [];
        if (categoriasRes.ok) categoriasData = (await categoriasRes.json()) || { gastos: {} };
        if (ahorrosPrevRes.ok) ahorrosPrev = (await ahorrosPrevRes.json()) || [];
        gastosPuntuales = dashData?.gastos_puntuales || [];
    } catch (error) {
        console.error('❌ Error cargando insights de inicio:', error);
    }

    const monthCount = getMonthCountForPeriod(periodoActual);
    const ahorrosMesClipped = clipPeriodMonths(ahorrosMes, monthCount);
    const ahorrosPrevClipped = clipPeriodMonths(ahorrosPrev, monthCount);

    // Cards de Inicio alineadas al mismo rango calendario del gráfico
    const { ingresos: ingresosTotal, gastos: gastosTotal, ahorro: ahorroTotal, impuestos: impuestosTotal } = resumirMeses(ahorrosMesClipped);

    const ingresosEl = document.getElementById('total-ingresos');
    const gastosEl = document.getElementById('total-gastos');
    const saldoEl = document.getElementById('saldo');
    const taxesEl = document.getElementById('total-taxes');

    if (ingresosEl) ingresosEl.textContent = formatearEuro(ingresosTotal);
    if (gastosEl) gastosEl.textContent = formatearEuro(gastosTotal);
    if (saldoEl) saldoEl.textContent = formatearEuro(ahorroTotal);
    if (taxesEl) taxesEl.textContent = formatearEuro(impuestosTotal);

    // Siempre renderizar aunque los datos estén vacíos (para mostrar el label del período)
    renderInicioEvolucion(ahorrosMesClipped, ahorrosPrevClipped);
    renderInicioCategorias(categoriasData?.gastos || {});
    renderInicioDeltas(ahorrosMesClipped, ahorrosPrevClipped);
    renderInicioProximosGastos(gastosPuntuales, _desdeRange, _hastaRange);
    renderInicioProximosGastosFijo(gastosPuntuales);
    renderInicioPresupuestos(_desdeRange, _hastaRange);
}

// ===== PRESUPUESTOS EN INICIO =====
async function renderInicioPresupuestos(desde, hasta) {
    const container = document.getElementById('inicio-presupuestos-table');
    const subtitle  = document.getElementById('inicio-presupuestos-subtitle');
    if (!container) return;

    if (subtitle) subtitle.textContent = getPeriodLabel(periodoActual);

    // Wire "Gestionar límites" button (idempotent)
    const gBtn = document.getElementById('inicio-gestionar-presup-btn');
    if (gBtn && !gBtn.dataset.listenerAdded) {
        gBtn.dataset.listenerAdded = '1';
        if (gBtn.querySelector('span[data-text]') || !gBtn.querySelector('i+span')) {
            const span = gBtn.querySelector('span');
            if (span) span.textContent = traducir('presupuestos.gestionarLimites', 'Gestionar límites');
        }
        gBtn.addEventListener('click', function () {
            if (window._dashExt && window._dashExt.openPresupuestosEditor) {
                window._dashExt.openPresupuestosEditor();
            }
        });
    }

    const mensaje = (texto) => { container.innerHTML = '<p class="nota nota--suelta">' + window.UI.esc(texto) + '</p>'; };
    if (!desde || !hasta) {
        mensaje(traducir('presupuestos.sinRango', 'Sin rango de fechas.'));
        return;
    }

    try {
        const res  = await fetch(`/dashboard/presupuestos?desde=${desde}&hasta=${hasta}`);
        const data = res.ok ? await res.json() : [];

        if (!data.length) {
            mensaje(traducir('presupuestos.sinPresupuestos', 'Sin presupuestos configurados.'));
            return;
        }

        const fmt = (v) => v == null || isNaN(v) ? '—'
            : new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(v);

        const rows = data.map(function (item) {
            const realPct  = item.porcentaje || 0;
            const tono     = realPct >= 100 ? 'peligro' : realPct >= 80 ? 'aviso' : 'exito';
            const restante = (item.limite_periodo || 0) - (item.gasto_real || 0);

            // Límite: total en línea principal + fórmula en texto pequeño debajo
            const limiteHint = item.num_meses > 1
                ? '<span class="subdato">' + fmt(item.limite_mensual) + '/mes × ' + item.num_meses + '</span>'
                : '';
            const pctTxt = realPct > 999 ? '>999%' : realPct.toFixed(0) + '%';

            return '<tr>' +
                '<td class="presup-categoria">' + window.UI.esc(item.categoria || '') + '</td>' +
                '<td class="num"><strong>' + fmt(item.limite_periodo) + '</strong>' + limiteHint + '</td>' +
                '<td class="num">' + fmt(item.gasto_real) + '</td>' +
                '<td class="num ' + window.UI.claseSigno(restante) + '"><strong>' + fmt(restante) + '</strong></td>' +
                '<td class="presup-progreso">' + window.UI.progreso(Math.min(100, realPct), { tono }) + '</td>' +
                '<td>' + window.UI.insignia(pctTxt + (item.superado ? ' ⚠' : ' ✓'), tono) + '</td>' +
                '</tr>';
        }).join('');

        container.innerHTML =
            '<table class="tabla-compacta tabla-presupuestos">' +
            '<thead><tr>' +
            '<th>' + traducir('presupuestos.categoria', 'Categoría') + '</th>' +
            '<th class="num">' + traducir('presupuestos.limite', 'Límite') + '</th>' +
            '<th class="num">' + traducir('presupuestos.gastado', 'Gastado') + '</th>' +
            '<th class="num">' + traducir('presupuestos.restante', 'Restante') + '</th>' +
            '<th>' + traducir('presupuestos.progreso', 'Progreso') + '</th>' +
            '<th>' + traducir('presupuestos.estado', 'Estado') + '</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table>';
    } catch (_) {
        mensaje(traducir('presupuestos.errorCargando', 'Error cargando presupuestos.'));
    }
}

function initInicio() {
    // REN-01: cargarResumenPeriodos ya pinta los insights; llamarlo también aquí
    // pedía dos veces /ahorros-mes (×2), /categorias-periodo y /dashboard.
    cargarResumenPeriodos();
}
