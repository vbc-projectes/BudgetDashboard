/**
 * Gráficos de la cartera (ARQ-10, antes en inversiones.js): reparto,
 * P&L por activo y evolución histórica.
 * Comparte el estado _inv y los formateadores de inversiones.js.
 */

// Colores de ejes y rejilla, de los tokens (Chart.js pinta en canvas y no lee var())
function _colorTextoGrafico() { return window.UI.token('--text-primary'); }
function _colorRejillaGrafico(alfa = 0.07) { return window.UI.rgba('--gray-900-rgb', alfa); }

// ── Chart: donut allocation ────────────────────────────────────────────
function _renderAllocationChart(allocData) {
    const canvas  = document.getElementById('invChartAllocation');
    if (!canvas) return;
    const labels = Object.keys(allocData);
    window.UI.estadoGrafico(canvas.parentElement, labels.length ? 'listo' : 'vacio');
    if (!labels.length) return;
    if (_inv.chartAlloc) { try { _inv.chartAlloc.destroy(); } catch (_) { /* ya destruido */ } _inv.chartAlloc = null; }
    const COLORS = window.UI.paleta();
    _inv.chartAlloc = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{ data: labels.map(k => allocData[k]), backgroundColor: labels.map((_, i) => COLORS[i % COLORS.length]), borderWidth: 1 }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                legend: { position: 'right', labels: { color: _colorTextoGrafico(), boxWidth: 12 } },
                tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${_fmt(ctx.parsed)}` } },
                background: { color: window.UI.token('--bg-white') }
            }
        }
    });
}

// ── Chart: horizontal bar P&L ─────────────────────────────────────────
function _renderPnlChart(pnlData) {
    const canvas  = document.getElementById('invChartPnl');
    if (!canvas) return;
    const labels = Object.keys(pnlData);
    window.UI.estadoGrafico(canvas.parentElement, labels.length ? 'listo' : 'vacio');
    if (!labels.length) return;
    if (_inv.chartPnl) { try { _inv.chartPnl.destroy(); } catch (_) { /* ya destruido */ } _inv.chartPnl = null; }
    const values = labels.map(k => pnlData[k]);
    const verde = window.UI.token('--success');
    const rojo = window.UI.token('--danger');
    _inv.chartPnl = new Chart(canvas, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: values.map(v => window.UI.conAlfa(v >= 0 ? verde : rojo, 0.7)),
                borderColor:     values.map(v => v >= 0 ? verde : rojo),
                borderWidth: 1
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ` ${_fmt(ctx.parsed.x)}` } } },
            scales: {
                x: { ticks: { color: _colorTextoGrafico(), callback: v => _fmt(v) }, grid: { color: _colorRejillaGrafico() } },
                y: { ticks: { color: _colorTextoGrafico() } }
            }
        }
    });
}

// ── Chart: portfolio historical evolution (line, as % vs initial) ──────
async function _renderEvolutionChart(period) {
    const canvas   = document.getElementById('invChartEvolution');
    const labelEl  = document.getElementById('invEvolLabel');
    if (!canvas) return;
    const estado = (e) => window.UI.estadoGrafico(canvas.parentElement, e);

    if (!_inv.operaciones.length) {
        estado('vacio');
        return;
    }

    estado('cargando');

    try {
        // Use ALL tickers ever traded (including closed positions) so historical P&L is accurate
        const allTickers = [...new Set(_inv.operaciones.map(o => o.ticker).filter(Boolean))];

        // Fetch cached history per ticker, con concurrencia limitada
        const historias = {};
        await window.TabUiCommonUtils.mapConLimite(allTickers, 4, async ticker => {
            try {
                const r = await fetch(`/bolsa/ticker-history/${encodeURIComponent(ticker)}`);
                if (r.ok) { const j = await r.json(); historias[ticker] = j.data || []; }
            } catch (err) {
                console.warn(`[inversiones] histórico de ${ticker} no disponible`, err);
            }
        });

        // Period cutoff
        const monthsMap = { '3mo': 3, '6mo': 6, '1y': 12, '2y': 24 };
        const months = monthsMap[period] || 3;
        const cutoff = new Date();
        cutoff.setMonth(cutoff.getMonth() - months);
        const cutoffStr = window.Fechas.fechaLocal(cutoff);

        // Collect all dates in range
        const allDates = new Set();
        for (const rows of Object.values(historias)) {
            for (const r of rows) { if (r.fecha >= cutoffStr) allDates.add(r.fecha); }
        }
        const sortedDates = Array.from(allDates).sort();
        if (!sortedDates.length) throw new Error('no-data');

        // Forward-fill: último cierre en o antes de la fecha. Las fechas de cada
        // ticker se ordenan una sola vez y se busca en binario (REN-07: antes se
        // ordenaban en cada consulta, dentro del bucle fechas × tickers).
        const priceMaps = {};
        const fechasPorTicker = {};
        for (const [ticker, rows] of Object.entries(historias)) {
            const m = {};
            for (const r of rows) m[r.fecha] = r.precio_cierre;
            priceMaps[ticker] = m;
            fechasPorTicker[ticker] = Object.keys(m).sort();
        }
        function getPriceFill(ticker, date) {
            const m = priceMaps[ticker] || {};
            if (m[date] != null) return m[date];
            const fechas = fechasPorTicker[ticker] || [];
            let lo = 0, hi = fechas.length - 1, idx = -1;
            while (lo <= hi) {
                const mid = (lo + hi) >> 1;
                if (fechas[mid] <= date) { idx = mid; lo = mid + 1; } else hi = mid - 1;
            }
            return idx >= 0 ? m[fechas[idx]] : null;
        }

        // Build per-ticker shares-held map from ALL operations (including closed positions)
        const sharesAtDate = {};
        for (const ticker of allTickers) {
            const ops = _inv.operaciones
                .filter(o => o.ticker === ticker)
                .sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
            let cum = 0;
            const changes = [];
            for (const o of ops) {
                cum += o.tipo === 'compra' ? o.cantidad : -o.cantidad;
                changes.push({ fecha: o.fecha, shares: Math.max(0, cum) });
            }
            sharesAtDate[ticker] = changes;
        }
        function getSharesAt(ticker, date) {
            const changes = sharesAtDate[ticker] || [];
            let held = 0;
            for (const c of changes) { if (c.fecha <= date) held = c.shares; else break; }
            return held;
        }

        // Build cumulative net-invested series per date:
        //   compra  → +cantidad × precio + comision
        //   venta   → −(cantidad × precio − comision)  (devuelve cash neto)
        const allOps = _inv.operaciones.slice().sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''));
        let cumulInvested = 0;
        let opPtr = 0;
        const investedByDate = {};
        for (const date of sortedDates) {
            while (opPtr < allOps.length && allOps[opPtr].fecha <= date) {
                const o = allOps[opPtr++];
                // Buy:  cash out = precio × cant + comisión
                // Sell: cash in  = precio × cant − comisión  (net proceeds)
                const cashFlow = o.tipo === 'compra'
                    ? o.cantidad * o.precio_unitario + (o.comision || 0)
                    : o.cantidad * o.precio_unitario - (o.comision || 0);
                cumulInvested += o.tipo === 'compra' ? cashFlow : -cashFlow;
            }
            investedByDate[date] = cumulInvested;
        }

        // Build P&L series: absolute € (seriesEur) and % of net invested (seriesPct)
        const seriesEur = [];
        const seriesPct = [];
        let haySerie = false;
        for (const date of sortedDates) {
            const invested = investedByDate[date];
            // Skip dates before the first operation (nothing deployed yet)
            if (invested == null || (invested === 0 && !haySerie)) {
                seriesEur.push(null); seriesPct.push(null); continue;
            }
            let portfolioVal = 0;
            let found = false;
            for (const ticker of allTickers) {
                const shares = getSharesAt(ticker, date);
                if (shares <= 0) continue;
                const p = getPriceFill(ticker, date);
                if (p != null) { portfolioVal += p * shares; found = true; }
            }
            // If invested <= 0 (fully exited with profit) portfolioVal is 0 but pnl = -invested > 0
            if (!found && invested > 0) { seriesEur.push(null); seriesPct.push(null); continue; }
            const pnl = portfolioVal - invested;
            seriesEur.push(parseFloat(pnl.toFixed(2)));
            haySerie = true;
            // % only meaningful when invested > 0; otherwise show null on % axis
            seriesPct.push(invested > 0 ? parseFloat((pnl / invested * 100).toFixed(4)) : null);
        }

        // Trim leading nulls
        const firstValid = seriesEur.findIndex(v => v !== null);
        if (firstValid < 0) throw new Error('no-data');
        const labels  = sortedDates.slice(firstValid);
        const dataEur = seriesEur.slice(firstValid);
        const dataPct = seriesPct.slice(firstValid);

        if (_inv.chartEvol) { try { _inv.chartEvol.destroy(); } catch (_) { /* ya destruido */ } _inv.chartEvol = null; }
        estado('listo');

        // Period label: P&L € y % acumulados al final de la ventana seleccionada
        const lastEur = [...dataEur].reverse().find(v => v !== null) ?? null;
        const lastPct = [...dataPct].reverse().find(v => v !== null) ?? null;
        if (labelEl) {
            if (lastEur !== null && lastPct !== null) {
                labelEl.textContent = (lastEur >= 0 ? '+' : '') + _fmt(lastEur) + '  /  ' + _fmtPct(lastPct);
                window.UI.marcarSigno(labelEl, lastEur);
            } else {
                labelEl.textContent = '—';
                labelEl.classList.remove('text-green', 'text-red');
            }
        }

        const lineColor = window.UI.token((lastEur ?? 0) >= 0 ? '--success' : '--danger');
        _inv.chartEvol = new Chart(canvas, {
            type: 'line',
            data: {
                labels,
                datasets: [{
                    label: 'P&L €', data: dataEur,
                    borderColor: lineColor, backgroundColor: window.UI.conAlfa(lineColor, 0.16),
                    borderWidth: 2, fill: true, tension: 0.1,
                    pointRadius: 0, pointHoverRadius: 5,
                    spanGaps: true, yAxisID: 'y'
                }, {
                    label: 'P&L %', data: dataPct,
                    borderColor: window.UI.conAlfa(lineColor, 0.67), backgroundColor: 'transparent',
                    borderWidth: 1.5, fill: false, tension: 0.1,
                    pointRadius: 0, pointHoverRadius: 5,
                    spanGaps: true, borderDash: [5, 3], yAxisID: 'y1'
                }, {
                    // Zero line reference
                    label: '_zero', data: labels.map(() => 0),
                    borderColor: window.UI.rgba('--gray-900-rgb', 0.15), backgroundColor: 'transparent',
                    borderWidth: 1, borderDash: [4, 4], pointRadius: 0, fill: false, yAxisID: 'y'
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        mode: 'index', intersect: false,
                        filter: item => item.datasetIndex <= 1,
                        callbacks: {
                            label: ctx => {
                                if (ctx.datasetIndex === 0) {
                                    const v = ctx.parsed.y;
                                    return ` P&L: ${v >= 0 ? '+' : ''}${_fmt(v)}`;
                                }
                                const v = ctx.parsed.y;
                                return ` ${v >= 0 ? '+' : ''}${v.toFixed(2)} %`;
                            }
                        }
                    }
                },
                scales: {
                    x: { ticks: { color: _colorTextoGrafico(), maxTicksLimit: 10, maxRotation: 45 }, grid: { color: _colorRejillaGrafico() } },
                    y: {
                        position: 'left',
                        ticks: { color: _colorTextoGrafico(), callback: v => _fmt(v, 0) },
                        grid: { color: _colorRejillaGrafico() }
                    },
                    y1: {
                        position: 'right',
                        ticks: { color: _colorTextoGrafico(), callback: v => (v >= 0 ? '+' : '') + v.toFixed(1) + ' %' },
                        grid: { drawOnChartArea: false }
                    }
                },
                interaction: { mode: 'nearest', axis: 'x', intersect: false }
            }
        });
    } catch (err) {
        estado(err.message === 'no-data' ? 'vacio' : 'listo');
    }
}
