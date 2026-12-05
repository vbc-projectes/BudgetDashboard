/**
 * Cuenta remunerada vinculada a la cartera (ARQ-10, antes en inversiones.js).
 * Comparte el estado _inv y los formateadores de inversiones.js.
 */

// ── Cuenta Remunerada vinculada a bolsa ──────────────────────────────

async function loadCuentaRemuneradaTab() {
    let data;
    try {
        const retencionDivPct = getRetencionDividendosPct();
        const r1 = await fetch('/bolsa/cuenta-remunerada/saldo-diario?retencionDivPct=' + retencionDivPct);
        if (!r1.ok) {
            const errData = await r1.json().catch(() => ({}));
            console.error('[CuentaRemunerada] saldo-diario error:', errData);
            window.showToast?.('Error al cargar datos de cuenta remunerada: ' + (errData.error || r1.status), 'error');
        }
        data = r1.ok ? await r1.json() : null;
    } catch (err) {
        window.showToast?.('Error al cargar cuenta remunerada: ' + err.message, 'error');
        return;
    }
    _inv.crData = data;

    // KPIs
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    if (data && data.cuenta) {
        // saldoHoy = saldo en min(hoy, fechaFin) — calculado en CuentaRemuneradaService
        set('invCRSaldo',       _fmt(data.saldoHoy || 0));
        set('invCRInvertido',   _fmt(data.saldoInvertido));
        set('invCRInteresBruto',_fmt(data.interesAcumuladoBruto));
        set('invCRInteresNeto', _fmt(data.interesAcumuladoNeto));
        set('invCRPct',         (data.tasaAnualEfectiva || 0).toFixed(2) + ' %');
    } else {
        ['invCRSaldo','invCRInvertido','invCRInteresBruto','invCRInteresNeto','invCRPct']
            .forEach(id => set(id, '—'));
    }

    try { _renderCRChart(data); } catch(e) { console.error('Error rendering CR chart:', e); }

    // Debug: log what was received
    console.debug('[CuentaRemunerada] data:', data ? `cuenta=${data.cuenta?.descripcion}, series=${data.saldoSeries?.length}` : 'null');
}

function _renderCRChart(data) {
    const canvas  = document.getElementById('invChartCRBalance');
    const emptyEl = document.getElementById('invChartCREmpty');
    if (!canvas) return;

    if (!data || !data.saldoSeries || !data.saldoSeries.length) {
        canvas.style.display = 'none';
        if (emptyEl) {
            emptyEl.style.display = 'flex';
            const span = emptyEl.querySelector('span');
            if (span) {
                if (!data) {
                    span.textContent = 'Error al cargar datos — revisa la consola (Ctrl+Shift+I)';
                } else if (!data.cuenta) {
                    span.textContent = 'Sin cuenta vinculada — ve a Ingresos → Cuenta Remunerada y pulsa "Vincular"';
                } else {
                    span.textContent = 'Sin datos para el rango de fechas de la cuenta (' + (data.cuenta.desde || '?') + ' → ' + (data.cuenta.hasta || 'hoy') + ')';
                }
            }
        }
        if (_inv.chartCR) { try { _inv.chartCR.destroy(); } catch (_) { /* ya destruido */ } _inv.chartCR = null; }
        return;
    }
    if (emptyEl) emptyEl.style.display = 'none';
    canvas.style.display = 'block';

    if (_inv.chartCR) { try { _inv.chartCR.destroy(); } catch (_) { /* ya destruido */ } _inv.chartCR = null; }

    const today = window.Fechas.fechaLocal();
    const series = data.saldoSeries.filter(p => p.fecha <= today);
    const step   = Math.max(1, Math.floor(series.length / 400));
    const reduced = series.filter((_, i) => i % step === 0 || i === series.length - 1);

    const labels = reduced.map(p => p.fecha);
    const saldos = reduced.map(p => p.saldo);

    // ── Mapa de operaciones de bolsa ──
    const opDates = {};
    for (const op of (_inv.operaciones || [])) {
        const f = (op.fecha || '').slice(0, 10);
        if (!opDates[f]) opDates[f] = [];
        opDates[f].push(op.tipo);
    }

    // ── Mapa de dividendos ──
    const retencionDivPct = getRetencionDividendosPct();
    const divDates = {};
    for (const div of (_inv.dividendos || [])) {
        const f = (div.fecha || '').slice(0, 10);
        const bruto = parseFloat(div.importe_bruto) || 0;
        const ret   = (parseFloat(div.retencion) || 0) !== 0
            ? parseFloat(div.retencion)
            : bruto * retencionDivPct / 100;
        const neto = bruto - ret;
        if (neto > 0) divDates[f] = (divDates[f] || 0) + neto;
    }

    // ── Mapa de ajustes manuales de saldo ──
    const ajusteDates = {};
    for (const aj of (data.ajustes || [])) {
        ajusteDates[aj.fecha] = aj.saldo;
    }

    // ── Mapa de cambios de tipo de interés ──
    const tiposDates = {};
    for (const ti of (data.tiposInteres || [])) {
        // desde es YYYY-MM; marcamos el primer día del mes
        const f = ti.desde + '-01';
        tiposDates[f] = ti.interes;
    }

    // ── Mapa de intereses mensuales generados ──
    const interesDates = {};
    for (const im of (data.interesesMensuales || [])) {
        interesDates[im.fecha] = im;
    }

    // ── Mapa de aportaciones mensuales ──
    const aportDates = {};
    for (const ap of (data.aportacionesSeries || [])) {
        aportDates[ap.fecha] = ap.monto;
    }

    // Función de color por fecha (prioridad: ajuste > compra/venta > tipo_interés > dividendo > interés > aportación)
    function pointColor(f) {
        if (ajusteDates[f] !== undefined) return '#8b5cf6';
        if (opDates[f]) {
            const tipos = opDates[f];
            if (tipos.includes('compra') && tipos.includes('venta')) return '#f59e0b';
            return tipos.includes('compra') ? '#ef4444' : '#22c55e';
        }
        if (tiposDates[f] !== undefined) return '#06b6d4';
        if (divDates[f]) return '#f59e0b';
        if (interesDates[f]) return '#f97316';
        if (aportDates[f] !== undefined) return '#3b82f6';
        return 'transparent';
    }

    function pointSize(f) {
        if (ajusteDates[f] !== undefined) return 7;
        if (opDates[f] || tiposDates[f] !== undefined || divDates[f]) return 5;
        if (interesDates[f]) return 4;
        if (aportDates[f] !== undefined) return 4;
        return 0;
    }

    _inv.chartCR = new Chart(canvas, {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: 'Saldo CR',
                data: saldos,
                borderColor: '#6366f1',
                backgroundColor: 'rgba(99,102,241,0.08)',
                borderWidth: 2,
                fill: true,
                tension: 0.2,
                pointRadius:          labels.map(pointSize),
                pointBackgroundColor: labels.map(pointColor),
                pointBorderColor:     labels.map(pointColor),
                pointHoverRadius: 8,
                spanGaps: true
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                datalabels: { display: false },
                tooltip: {
                    mode: 'index', intersect: false,
                    callbacks: {
                        label: ctx => {
                            const f   = labels[ctx.dataIndex];
                            const ops = opDates[f];
                            const div = divDates[f];
                            const aj  = ajusteDates[f];
                            const ti  = tiposDates[f];
                            const im  = interesDates[f];
                            const ap  = aportDates[f];
                            let extra = '';
                            if (ops) extra += ' — ' + ops.map(t => t === 'compra' ? '▼ Compra' : '▲ Venta').join(', ');
                            if (div !== undefined) extra += ` — ★ Dividendo neto: +${_fmt(div)}`;
                            if (aj  !== undefined) extra += ` — ✎ Ajuste saldo → ${_fmt(aj)}`;
                            if (ti  !== undefined) extra += ` — % Nuevo tipo: ${ti}%`;
                            if (im  !== undefined) extra += ` — ◈ Interés neto: +${_fmt(im.interesNeto)}`;
                            if (ap  !== undefined) extra += ` — ↑ Aportación: +${_fmt(ap)}`;
                            return ` Saldo: ${_fmt(ctx.parsed.y)}${extra}`;
                        }
                    }
                }
            },
            scales: {
                x: { ticks: { color: '#555', maxTicksLimit: 12, maxRotation: 30 }, grid: { color: 'rgba(0,0,0,0.05)' } },
                y: { ticks: { color: '#555', callback: v => _fmt(v, 0) }, grid: { color: 'rgba(0,0,0,0.06)' } }
            },
            interaction: { mode: 'nearest', axis: 'x', intersect: false }
        }
    });

    // Leyenda de marcadores
    const legendEl = document.getElementById('invChartCRLegend');
    if (legendEl) {
        const items = [
            { color: '#ef4444', label: '▼ Compra' },
            { color: '#22c55e', label: '▲ Venta' },
            { color: '#f59e0b', label: '★ Dividendo' },
            { color: '#8b5cf6', label: '✎ Ajuste saldo' },
            { color: '#06b6d4', label: '% Cambio tipo' },
            { color: '#f97316', label: '◈ Interés mes' },
            { color: '#3b82f6', label: '↑ Aportación' }
        ];
        legendEl.innerHTML = items.map(it =>
            `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:12px;">
              <span style="width:10px;height:10px;border-radius:50%;background:${it.color};display:inline-block;"></span>
              <span style="font-size:11px;color:#666;">${it.label}</span>
            </span>`
        ).join('');
    }

    setTimeout(() => { if (_inv.chartCR) try { _inv.chartCR.resize(); } catch (_) { /* ya destruido */ } }, 50);
}
