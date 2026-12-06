(function () {
    'use strict';

    // ===== Helpers =====
    // SEG-05: nombres de categoría escritos por el usuario.
    function esc(v) { return window.TabTextUtils.escapeHtml(v); }

    function fmt(v) {
        if (v == null || isNaN(v)) return '—';
        return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(v);
    }

    function computeRolling(arr, win) {
        return arr.map((_, i) => {
            const slice = arr.slice(Math.max(0, i - win + 1), i + 1);
            return slice.reduce((a, b) => a + b, 0) / slice.length;
        });
    }

    // ===== Rolling average toggle =====
    const ROLLING_LABEL = 'Media móvil 3M';
    let rollingActive = false;

    function injectRollingToggle() {
        const chartHeader = document.querySelector('.chart-card.full-width .chart-header');
        if (!chartHeader || document.getElementById('toggleMediaMovil')) return;

        const lbl = document.createElement('label');
        lbl.className = 'switch dash-media-movil';
        lbl.innerHTML =
            '<input type="checkbox" id="toggleMediaMovil">' +
            '<span>Media móvil 3M</span>';
        chartHeader.appendChild(lbl);

        document.getElementById('toggleMediaMovil').addEventListener('change', function () {
            rollingActive = this.checked;
            applyRollingAvg();
        });
    }

    function applyRollingAvg() {
        const chart = window._dashCharts && window._dashCharts.gastosMes;
        if (!chart) return;
        const idx = chart.data.datasets.findIndex(function (d) { return d.label === ROLLING_LABEL; });

        if (rollingActive) {
            if (idx >= 0) return;

            // ── Datos: usar "Total mes" ya filtrado en el gráfico ──────────────
            const totalDs = chart.data.datasets.find(function (d) {
                return d.label === 'Total mes' || d.isOverlayTotalMes;
            });
            var gastos;
            if (totalDs) {
                gastos = totalDs.data.slice();
            } else {
                const n = chart.data.labels.length;
                gastos = new Array(n).fill(0);
                chart.data.datasets.forEach(function (ds) {
                    if (ds.type === 'bar' || !ds.type) {
                        ds.data.forEach(function (v, i) { gastos[i] += Number(v) || 0; });
                    }
                });
            }

            // ── Eje Y secundario oculto (no participa en el stack de barras) ──
            // Copiar min/max del eje principal antes de añadir el dataset
            // para que ambos ejes muestren la misma escala.
            const yMain = chart.scales && chart.scales.y;
            chart.options.scales.yMM = {
                display: false,
                position: 'left',
                stacked: false,
                grid: { display: false },
                min: yMain ? yMain.min : undefined,
                max: yMain ? yMain.max : undefined
            };

            chart.data.datasets.push({
                label:           ROLLING_LABEL,
                data:            computeRolling(gastos, 3),
                yAxisID:         'yMM',      // eje independiente del stack
                type:            'line',
                // Chart.js pinta en canvas, que no entiende var(): se lee el token
                borderColor:     window.UI.token('--warning'),
                backgroundColor: 'transparent',
                borderWidth:     2.2,
                borderDash:      [6, 4],
                fill:            false,
                tension:         0.4,
                pointRadius:     0,
                order:           0
            });

            chart.update();

            // Sincronizar rango después del primer render
            if (chart.scales.y && chart.options.scales.yMM) {
                chart.options.scales.yMM.min = chart.scales.y.min;
                chart.options.scales.yMM.max = chart.scales.y.max;
                chart.update('none');
            }

        } else {
            if (idx >= 0) chart.data.datasets.splice(idx, 1);
            delete chart.options.scales.yMM;
            chart.update();
        }
    }

    // ===== Comparativa interanual — gráficos (barras agrupadas + líneas) =====
    const MONTH_NAMES  = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

    var _tableFullData     = null;
    var _selectedYears     = new Set();
    var _selectedMonths    = new Set([1,2,3,4,5,6,7,8,9,10,11,12]);
    var _allAvailableYears = [];
    var _selectedMetric    = 'ingresos'; // 'ingresos' | 'gastos' | 'ahorro'
    var _chartCompBar      = null;
    var _chartCompLine     = null;

    function injectMonthlyTable() {
        const grid = document.querySelector('.dashboard-grid');
        if (!grid || document.getElementById('dashCompSection')) return;
        const wrapper = document.createElement('div');
        wrapper.id = 'dashCompSection';
        wrapper.className = 'chart-card full-width dash-comp';
        // Plegada por defecto: con sus 42 controles y dos gráficos ocupaba unos
        // 700px al final de un Dashboard que ya medía 2000px. Quien la quiera
        // la abre, y el estado se recuerda entre visitas.
        wrapper.innerHTML =
            '<button type="button" id="dashCompToggle" class="dash-comp-toggle" aria-expanded="false" aria-controls="dashCompBody">' +
                '<i class="fas fa-chart-bar icon-primary" aria-hidden="true"></i>' +
                '<span>Comparativa interanual</span>' +
                '<i class="fas fa-chevron-down dash-comp-chevron" aria-hidden="true"></i>' +
            '</button>' +
            '<div id="dashCompBody" class="dash-comp-body" hidden>' +
                '<div id="dashCompMetricSel" class="fila fila--estrecha fila--fin dash-comp-metricas"></div>' +
                '<div id="dashTablaFiltros" class="dash-comp-filtros"></div>' +
                '<div class="rejilla-2">' +
                    '<div>' +
                        '<p class="rotulo">Barras agrupadas por año</p>' +
                        '<div class="grafico"><canvas id="dashCompBar"></canvas></div>' +
                    '</div>' +
                    '<div>' +
                        '<p class="rotulo">Líneas por año</p>' +
                        '<div class="grafico"><canvas id="dashCompLine"></canvas></div>' +
                    '</div>' +
                '</div>' +
            '</div>';
        grid.appendChild(wrapper);

        const toggle = wrapper.querySelector('#dashCompToggle');
        const body = wrapper.querySelector('#dashCompBody');
        const abrirGuardado = localStorage.getItem('dashCompAbierta') === '1';

        function aplicarEstado(abierta) {
            body.hidden = !abierta;
            toggle.setAttribute('aria-expanded', String(abierta));
            wrapper.classList.toggle('is-open', abierta);
            // Los gráficos se dibujan ocultos con tamaño 0; al abrir hay que
            // decirles que se remidan.
            if (abierta) {
                [_chartCompBar, _chartCompLine].forEach((c) => { try { c && c.resize(); } catch (_) { /* ya destruido */ } });
            }
        }

        toggle.addEventListener('click', () => {
            const abierta = body.hidden;
            localStorage.setItem('dashCompAbierta', abierta ? '1' : '0');
            aplicarEstado(abierta);
        });

        aplicarEstado(abrirGuardado);
    }

    function renderMonthlyTable(meses, ingresos, gastos, ahorros) {
        if (!meses || !meses.length) return;
        _tableFullData = { meses: meses, ingresos: ingresos, gastos: gastos, ahorros: ahorros };

        meses.forEach(function (m) {
            const y = String(m).split('-')[0];
            if (!_allAvailableYears.includes(y)) {
                _allAvailableYears.push(y);
                _selectedYears.add(y);
            }
        });
        _allAvailableYears.sort();

        _renderMetricSelector();
        renderTableFilters();
        renderMonthlyTableFiltered();
    }

    function _renderMetricSelector() {
        const el = document.getElementById('dashCompMetricSel');
        if (!el) return;
        function mBtn(key, label, tono) {
            return window.UI.pildora(label, { tono, activa: _selectedMetric === key, atributos: { 'data-metric': key } });
        }
        el.innerHTML =
            mBtn('ingresos', 'Ingresos', 'exito') +
            mBtn('gastos',   'Gastos',   'peligro') +
            mBtn('ahorro',   'Ahorro',   'info');
        el.querySelectorAll('button[data-metric]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                _selectedMetric = btn.dataset.metric;
                _renderMetricSelector();
                renderMonthlyTableFiltered();
            });
        });
    }

    function renderTableFilters() {
        const container = document.getElementById('dashTablaFiltros');
        if (!container) return;

        // Con 20-30 años seleccionados, pintar cada píldora del color primario
        // creaba un muro de color que pesaba más que los propios gráficos.
        // Seleccionado = relleno neutro oscuro; sin seleccionar = apagado.
        // El color queda libre para lo que sí significa algo.
        const pill = (texto, activa, filtro, valor) =>
            window.UI.pildora(texto, { activa, atributos: { 'data-filter': filtro, 'data-value': valor } });
        const bulk = (texto, accion) => window.UI.pildora(texto, { atributos: { 'data-bulk': accion } });

        var html = '<div class="fila fila--estrecha dash-comp-filtro">';
        html += '<span class="rotulo dash-comp-filtro__etiqueta">Años:</span>';
        _allAvailableYears.forEach(function (y) {
            html += pill(y, _selectedYears.has(y), 'year', y);
        });
        html += bulk('Todos', 'year-all') + bulk('Ninguno', 'year-none');
        html += '</div>';

        html += '<div class="fila fila--estrecha dash-comp-filtro">';
        html += '<span class="rotulo dash-comp-filtro__etiqueta">Meses:</span>';
        MONTH_NAMES.forEach(function (name, i) {
            const m = i + 1;
            html += pill(name, _selectedMonths.has(m), 'month', m);
        });
        html += bulk('Todos', 'month-all') + bulk('Ninguno', 'month-none');
        html += '</div>';

        container.innerHTML = html;

        container.querySelectorAll('button[data-filter]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const type = this.dataset.filter;
                const val  = type === 'year' ? this.dataset.value : parseInt(this.dataset.value, 10);
                const set  = type === 'year' ? _selectedYears : _selectedMonths;
                set.has(val) ? set.delete(val) : set.add(val);
                renderTableFilters();
                renderMonthlyTableFiltered();
            });
        });

        container.querySelectorAll('button[data-bulk]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const action = this.dataset.bulk;
                if (action === 'year-all')   _allAvailableYears.forEach(function (y) { _selectedYears.add(y); });
                else if (action === 'year-none')  _selectedYears.clear();
                else if (action === 'month-all')  [1,2,3,4,5,6,7,8,9,10,11,12].forEach(function (m) { _selectedMonths.add(m); });
                else if (action === 'month-none') _selectedMonths.clear();
                renderTableFilters();
                renderMonthlyTableFiltered();
            });
        });
    }

    function renderMonthlyTableFiltered() {
        if (!_tableFullData) return;

        const meses    = _tableFullData.meses;
        const ingresos = _tableFullData.ingresos;
        const gastos   = _tableFullData.gastos;
        const ahorros  = _tableFullData.ahorros;

        // ── Construir mapa filtrado ─────────────────────────────────────────
        const dataMap   = {};
        const monthsSet = new Set();
        meses.forEach(function (m, i) {
            const parts    = String(m).split('-');
            const year     = parts[0];
            const monthNum = parseInt(parts[1], 10);
            if (!_selectedYears.has(year) || !_selectedMonths.has(monthNum)) return;
            if (!dataMap[year]) dataMap[year] = {};
            dataMap[year][monthNum] = { ing: ingresos[i] || 0, gas: gastos[i] || 0, aho: ahorros[i] || 0 };
            monthsSet.add(monthNum);
        });

        const years  = Array.from(_selectedYears).filter(function (y) { return dataMap[y]; }).sort();
        const months = [1,2,3,4,5,6,7,8,9,10,11,12].filter(function (n) { return monthsSet.has(n); });
        const labels = months.map(function (n) { return MONTH_NAMES[n - 1]; });

        function getVal(c) {
            if (!c) return null;
            return _selectedMetric === 'gastos' ? c.gas
                 : _selectedMetric === 'ahorro' ? c.aho
                 : c.ing;
        }

        // ── Datasets: un color por año ─────────────────────────────────────
        const paleta = window.UI.paleta();
        var datasets = years.map(function (y, yi) {
            const color = paleta[yi % paleta.length];
            const data  = months.map(function (m) { return getVal(dataMap[y] && dataMap[y][m]); });
            return { label: y, data: data, backgroundColor: color, borderColor: color };
        });

        // ── Opciones comunes ───────────────────────────────────────────────
        var ticksFmt = function (v) { return fmt(v, 0); };
        var tooltipFmt = function (ctx) { return ' ' + ctx.dataset.label + ': ' + fmt(ctx.parsed.y); };
        const textoEjes = window.UI.token('--text-secondary');
        const rejilla = window.UI.token('--border-light');
        var commonScales = {
            x: {
                grid: { color: rejilla },
                ticks: { color: textoEjes, autoSkip: false, maxRotation: 0 }
            },
            y: {
                grid: { color: rejilla },
                ticks: { color: textoEjes, callback: ticksFmt }
            }
        };
        var commonPlugins = {
            datalabels: { display: false },
            tooltip: { callbacks: { label: tooltipFmt } }
        };

        // ── Gráfico de barras agrupadas ────────────────────────────────────
        var barCanvas = document.getElementById('dashCompBar');
        if (barCanvas) {
            if (_chartCompBar) { try { _chartCompBar.destroy(); } catch (_) { /* ya destruido */ } }
            _chartCompBar = new Chart(barCanvas, {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: datasets.map(function (d) {
                        return Object.assign({}, d, {
                            backgroundColor: window.UI.conAlfa(d.backgroundColor, 0.8),
                            borderWidth: 0,
                            borderRadius: 3
                        });
                    })
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: Object.assign({}, commonPlugins, {
                        legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
                    }),
                    scales: commonScales,
                    interaction: { mode: 'index', intersect: false }
                }
            });
        }

        // ── Gráfico de líneas ──────────────────────────────────────────────
        var lineCanvas = document.getElementById('dashCompLine');
        if (lineCanvas) {
            if (_chartCompLine) { try { _chartCompLine.destroy(); } catch (_) { /* ya destruido */ } }
            _chartCompLine = new Chart(lineCanvas, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: datasets.map(function (d) {
                        return Object.assign({}, d, {
                            borderWidth: 2.5,
                            backgroundColor: window.UI.conAlfa(d.backgroundColor, 0.13),
                            fill: false,
                            tension: 0.35,
                            pointRadius: 4,
                            pointHoverRadius: 6
                        });
                    })
                },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    plugins: Object.assign({}, commonPlugins, {
                        legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } }
                    }),
                    scales: commonScales,
                    interaction: { mode: 'index', intersect: false }
                }
            });
        }
    }

    // ===== Anomaly badge =====
    let lastAnomalias = [];

    function injectAnomalyBadge() {
        const header = document.querySelector('.filtros-dashboard');
        if (!header || document.getElementById('dashAnomaliaBadge')) return;
        const badge = document.createElement('button');
        badge.id = 'dashAnomaliaBadge';
        badge.className = 'btn-secondary btn-compacto dash-anomalias';
        badge.hidden = true;
        badge.title = 'Ver anomalías de gasto';
        header.appendChild(badge);
        badge.addEventListener('click', showAnomaliesDetail);
    }

    async function checkAnomalias() {
        try {
            const res = await fetch('/dashboard/anomalias?meses=6');
            if (!res.ok) return;
            lastAnomalias = (await res.json()) || [];
            const badge = document.getElementById('dashAnomaliaBadge');
            if (!badge) return;
            if (lastAnomalias.length > 0) {
                badge.textContent = '⚠️ ' + lastAnomalias.length + ' anomalía' + (lastAnomalias.length > 1 ? 's' : '');
                badge.hidden = false;
            } else {
                badge.hidden = true;
            }
        } catch (err) {
            console.warn('[dashboard] anomalías no disponibles', err);
        }
    }

    function showAnomaliesDetail() {
        if (!lastAnomalias.length) return;
        const rows = lastAnomalias.map(function (a) {
            return '<tr>' +
                '<td>' + esc(a.categoria || '') + '</td>' +
                '<td class="num">' + fmt(a.promedio_mensual) + '</td>' +
                '<td class="num text-red">' + fmt(a.gasto_actual) + '</td>' +
                '<td class="num text-red"><strong>+' +
                    (a.desviacion_pct != null ? a.desviacion_pct.toFixed(0) : '?') + '%</strong></td>' +
                '</tr>';
        }).join('');
        const html =
            '<table class="tabla-compacta">' +
            '<thead><tr>' +
            '<th>Categoría</th>' +
            '<th class="num">Media 6M</th>' +
            '<th class="num">Mes actual</th>' +
            '<th class="num">Desv.</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table>';
        window.UI.abrirPanel('Anomalías de gasto detectadas', html);
    }

    // ===== Presupuestos editor (inline panel) =====
    async function openPresupuestosEditor() {
        try {
            const [resPresp, resCat] = await Promise.all([
                fetch('/presupuestos'),
                fetch('/categorias')
            ]);
            const presupuestos = resPresp.ok ? await resPresp.json() : [];
            const catRaw       = resCat.ok  ? await resCat.json()   : [];
            // get-categorias devuelve { gastos, ingresos, impuestos } — los presupuestos son de gastos
            const categorias   = Array.isArray(catRaw)
                ? catRaw
                : (catRaw.gastos || catRaw.categorias || []);
            renderPresupuestosEditor(presupuestos, categorias);
        } catch (_) {
            if (typeof notifyError === 'function') notifyError('Error al cargar presupuestos');
        }
    }

    function renderPresupuestosEditor(presupuestos, categorias) {
        const byId = {};
        presupuestos.forEach(function (p) { byId[p.categoria_id] = p; });

        function makeRow(cat) {
            const ex     = byId[cat.id];
            const nombre = cat.nombre || cat.name || cat.categoria || '';
            return '<tr' + (ex ? ' class="is-destacada"' : '') + '>' +
                '<td>' +
                    (ex ? '<strong><span class="punto presup-marca" aria-hidden="true"></span>' + esc(nombre) + '</strong>' : esc(nombre)) +
                '</td>' +
                '<td>' +
                    '<input type="number" step="0.01" min="0" class="w-120" value="' + (ex ? ex.limite_mensual : '') + '" ' +
                    'data-cat-id="' + cat.id + '" data-presup-id="' + (ex ? ex.id : '') + '" ' +
                    'placeholder="Sin límite">' +
                '</td>' +
                '<td class="nowrap">' +
                    (ex ? '<button type="button" data-accion="quitar-presupuesto" data-id="' + ex.id + '" class="btn-eliminar btn-compacto">✕ Quitar</button>' : '') +
                '</td></tr>';
        }

        // Categorías con presupuesto primero, luego las demás
        const withBudget    = categorias.filter(function (c) { return !!byId[c.id]; });
        const withoutBudget = categorias.filter(function (c) { return !byId[c.id]; });

        var rows = '';
        if (withBudget.length) {
            rows += '<tr class="fila-grupo"><td colspan="3">Con límite (' + withBudget.length + ')</td></tr>';
            rows += withBudget.map(makeRow).join('');
            rows += '<tr class="fila-grupo"><td colspan="3">Sin límite (' + withoutBudget.length + ')</td></tr>';
        }
        rows += withoutBudget.map(makeRow).join('');

        const html =
            '<p class="nota">Introduce el gasto máximo mensual por categoría. Deja vacío para sin límite.</p>' +
            '<div class="desplazable">' +
            '<table class="tabla-compacta">' +
            '<thead class="fija"><tr>' +
            '<th>Categoría</th>' +
            '<th>Límite/mes (€)</th>' +
            '<th></th></tr></thead>' +
            '<tbody id="_prEditorBody">' + rows + '</tbody></table></div>' +
            '<div class="pie-acciones pie-acciones--entre">' +
            '<span class="nota nota--suelta">' + presupuestos.length + ' límite(s) activo(s)</span>' +
            '<button type="button" data-accion="guardar-presupuestos" class="btn-primary">Guardar cambios</button>' +
            '</div>';

        window.UI.abrirPanel('Gestionar límites de presupuesto', html, {
            acciones: {
                'quitar-presupuesto': (btn) => delPresp(Number(btn.dataset.id), btn),
                'guardar-presupuestos': () => savePresupuestos()
            }
        });
    }

    async function savePresupuestos() {
        const inputs = document.querySelectorAll('#_prEditorBody input[data-cat-id]');
        const ops = [];
        inputs.forEach(function (inp) {
            const val       = parseFloat(inp.value);
            const catId     = parseInt(inp.dataset.catId, 10);
            const presupId  = inp.dataset.presupId;
            if (!isNaN(val) && val > 0) {
                ops.push(fetch('/presupuestos', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ categoria_id: catId, limite_mensual: val })
                }));
            } else if (presupId && (inp.value === '' || val <= 0)) {
                // Input cleared or set to 0 for an existing budget → delete it
                ops.push(fetch('/presupuestos/' + presupId, { method: 'DELETE' }));
            }
        });
        const respuestas = await Promise.all(ops);
        const fallo = respuestas.find(r => !r.ok);
        if (fallo) {
            // BUG-33: no cerrar ni decir 'guardados' si el servidor rechazó alguno
            if (typeof showAlert === 'function') showAlert(`No se pudieron guardar los presupuestos (HTTP ${fallo.status})`, 'Error');
            return;
        }
        window.UI.cerrarPanel();
        if (typeof renderInicioInsights === 'function') renderInicioInsights();
        if (typeof notifySuccess === 'function') notifySuccess('Presupuestos guardados');
    }

    async function delPresp(id, btn) {
        const res = await fetch('/presupuestos/' + id, { method: 'DELETE' });
        if (res.ok) {
            const row = btn.closest('tr');
            // Clear presupId so savePresupuestos won't try to delete it again
            const inp = row.querySelector('input[data-presup-id]');
            if (inp) { inp.value = ''; inp.dataset.presupId = ''; }
            btn.remove();
            if (typeof notifySuccess === 'function') notifySuccess('Límite eliminado');
        }
    }

    window._dashExt = {
        closePanel: () => window.UI.cerrarPanel(),
        openPresupuestosEditor: openPresupuestosEditor,
        delPresp: delPresp
    };

    // ===== Event listeners =====
    // Inject + refresh on every dashboardUpdated (tab may not exist until first click)
    window.addEventListener('dashboardUpdated', function () {
        // Destruir charts comparativos al re-inyectar para evitar memory leaks
        if (_chartCompBar)  { try { _chartCompBar.destroy();  } catch (_) { /* ya destruido */ } _chartCompBar  = null; }
        if (_chartCompLine) { try { _chartCompLine.destroy(); } catch (_) { /* ya destruido */ } _chartCompLine = null; }

        injectRollingToggle();
        injectMonthlyTable();
        injectAnomalyBadge();

        const d = window._dashData || {};
        renderMonthlyTable(d.meses, d.ingresosMes, d.gastosMes, d.ahorrosMes);
        checkAnomalias();
        if (rollingActive) applyRollingAvg();
    });
})();
