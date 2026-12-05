/**
 * Inversiones — pestaña unificada: Activos, Cartera, Operaciones, Dividendos
 *
 * Activos:     posiciones abiertas computadas desde operaciones (no editable aquí)
 * Cartera:     KPIs + gráfica distribución + gráfica P&L por activo + evolución histórica
 * Operaciones: registro de compras/ventas (aquí se crean/borran posiciones)
 * Dividendos:  auto-sincronizados desde Yahoo Finance para posiciones activas
 */

// ── State (persiste en window para sobrevivir reconstrucciones del DOM) ─
function _estadoInicialInv() {
    return {
        operaciones: [],
        dividendos:  [],
        posiciones:  [],
        resumen:     {},
        chartAlloc:  null,
        chartPnl:    null,
        chartEvol:   null,
        chartCR:     null,
        crData:      null,
        evolPeriod:  '3mo',
        dataTs:      0      // timestamp del último fetch completo
    };
}
if (!window._inv) window._inv = _estadoInicialInv();
const _inv = window._inv;

// BUG-11: al cambiar de usuario se vacía la cartera del anterior. Se reinicia
// en el sitio porque todo el módulo usa esta misma referencia.
window.addEventListener('dbe:user-changed', () => {
    ['chartAlloc', 'chartPnl', 'chartEvol', 'chartCR'].forEach(k => _inv[k]?.destroy?.());
    Object.assign(_inv, _estadoInicialInv());
    _importPendingRows = [];
});

// ── Format helpers ─────────────────────────────────────────────────────
// SEG-05: ticker, empresa, notas, ISIN… vienen del usuario o de un CSV de broker.
function _esc(v) { return window.TabTextUtils.escapeHtml(v); }

function _fmt(val, decimals = 2) {
    const n = Number(val);
    if (!Number.isFinite(n)) return '—';
    return n.toLocaleString('es-ES', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + ' €';
}
function _fmtNum(val, decimals = 4) {
    const n = Number(val);
    return Number.isFinite(n) ? n.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: decimals }) : '—';
}
function _fmtPct(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return '—';
    return (n >= 0 ? '+' : '') + n.toFixed(2) + ' %';
}

// ── Precio actual: el mismo PreciosStore que Inicio y Hucha (DUP-15) ───
const _getPrice = ticker => window.PreciosStore.obtener(ticker);

// ── Load bolsa data (reutiliza cache si tiene < 60 s) ────────────────
async function _loadBolsaData(force = false) {
    if (!force && _inv.dataTs && Date.now() - _inv.dataTs < 60_000) return;
    try {
        const [opRes, divRes, posRes, resRes] = await Promise.all([
            fetch('/bolsa/operaciones').then(r => r.json()),
            fetch('/bolsa/dividendos').then(r => r.json()),
            window.PosicionesStore.obtener(),
            fetch('/bolsa/resumen').then(r => r.json())
        ]);
        _inv.operaciones = opRes || [];
        _inv.dividendos  = divRes || [];
        _inv.posiciones  = posRes || [];
        _inv.resumen     = resRes || {};
        _inv.dataTs      = Date.now();
    } catch (err) {
        window.notifyLoadError('inversiones: datos', err);
    }
}

// ── Sub-tab switching helper ───────────────────────────────────────────
function _showSubtab(targetId) {
    document.querySelectorAll('#inversiones .subtab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('#inversiones .subtab').forEach(s => s.classList.add('display-none'));
    const btn = document.querySelector(`#inversiones .subtab-btn[data-target="${targetId}"]`);
    if (btn) btn.classList.add('active');
    const panel = document.getElementById(targetId);
    if (panel) panel.classList.remove('display-none');
    // Resize charts after panel becomes visible (display:none causes 0×0 render)
    requestAnimationFrame(() => {
        if (_inv.chartAlloc) _inv.chartAlloc.resize();
        if (_inv.chartPnl)   _inv.chartPnl.resize();
        if (_inv.chartEvol)  _inv.chartEvol.resize();
        if (_inv.chartCR)    _inv.chartCR.resize();
    });
}

// ── Sub-tab ACTIVOS: render open positions (read-only) ─────────────────
async function _renderActivos() {
    const tbody = document.getElementById('tbodyActivos');
    if (!tbody) return;
    if (!_inv.posiciones.length) {
        tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">${gestorIdiomas?.obtenerTexto('inversiones.sinPosicionesAbiertas') || 'Sin posiciones abiertas. Añade operaciones de compra.'}</td></tr>`;
        return;
    }
    tbody.innerHTML = `<tr><td colspan="11" class="text-center text-muted">${gestorIdiomas?.obtenerTexto('inversiones.cargando') || 'Cargando precios…'}</td></tr>`;

    const rows = await Promise.all(_inv.posiciones.map(async pos => {
        const precio  = await _getPrice(pos.ticker);
        const valor   = precio !== null ? precio * pos.cantidad : null;
        const pnl     = valor !== null ? valor - pos.coste_total : null;
        const pnlPct  = pnl !== null && pos.coste_total > 0 ? (pnl / pos.coste_total) * 100 : null;
        const cls     = pnl === null ? '' : (pnl >= 0 ? 'text-green' : 'text-red');

        return `<tr>
            <td class="${cls}"><strong>${_esc(pos.ticker)}</strong></td>
            <td>${_esc(pos.empresa || '—')}</td>
            <td class="num">${_fmtNum(pos.cantidad)}</td>
            <td class="num">${_fmt(pos.precio_medio)}</td>
            <td class="num">${_fmt(pos.coste_total)}</td>
            <td class="num">${precio !== null ? _fmt(precio) : '<span style="color:#888">—</span>'}</td>
            <td class="num">${valor  !== null ? _fmt(valor)  : '—'}</td>
            <td class="num ${cls}">${pnl    !== null ? _fmt(pnl)    : '—'}</td>
            <td class="num ${cls}">${pnlPct !== null ? _fmtPct(pnlPct) : '—'}</td>
            <td class="num">${_fmt(pos.dividendos_netos)}</td>
            <td>
                <button class="btn-icon btn-cerrar-posicion"
                    data-ticker="${_esc(pos.ticker)}"
                    data-empresa="${_esc(pos.empresa || '')}"
                    data-cantidad="${_esc(pos.cantidad)}"
                    data-precio="${precio !== null ? precio : ''}"
                    title="Cerrar posición"
                    style="color:var(--color-gasto,#ef4444);">
                    <i class="fas fa-sign-out-alt"></i>
                </button>
            </td>
        </tr>`;
    }));

    tbody.innerHTML = rows.join('');
}

// ── Sub-tab CARTERA: KPIs + charts ────────────────────────────────────
async function _renderCartera() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

    // KPIs that don't need live price
    set('invTotalInvertido',  _fmt(_inv.resumen.total_invertido));
    set('invDividendosTotal', _fmt(_inv.resumen.total_dividendos));
    set('invComisiones',      _fmt(_inv.resumen.total_comisiones));
    const gpRealEl = document.getElementById('invGananciaRealizada');
    if (gpRealEl) {
        const gr = _inv.resumen.ganancia_realizada ?? 0;
        gpRealEl.textContent = _fmt(gr);
        gpRealEl.style.color = gr >= 0 ? 'var(--color-ingreso,#22c55e)' : 'var(--color-gasto,#ef4444)';
    }

    // Compute live values + P&L for charts
    const allocData = {};
    const pnlData   = {};
    let   totalValor = 0;

    await Promise.all(_inv.posiciones.map(async pos => {
        const precio = await _getPrice(pos.ticker);
        // BUG-13: sin precio la posición vale su coste (como en Hucha y el widget);
        // si se omitía, su coste seguía en "invertido" y salía una pérdida falsa.
        const valor = precio === null ? Number(pos.coste_total) || 0 : precio * pos.cantidad;
        totalValor          += valor;
        allocData[pos.ticker] = valor;
        if (precio !== null) pnlData[pos.ticker] = valor - pos.coste_total;
    }));

    // Coste base de posiciones abiertas (lo que está actualmente en mercado)
    const invested = Number(_inv.resumen.total_invertido) || 0;
    // G/P latente = valor actual − coste base posiciones abiertas
    const pnlLatente = totalValor - invested;
    // Capital total histórico (todas las compras, aunque luego se vendiera)
    const capitalTotal = Number(_inv.resumen.capital_total_desplegado) || invested;
    // G/P realizado de ventas pasadas
    const grReal  = Number(_inv.resumen.ganancia_realizada) || 0;
    // Dividendos cobrados
    const divNetos = Number(_inv.resumen.total_dividendos) || 0;

    // Rendimiento total € = latente + realizado + dividendos
    const rendTotalEur = pnlLatente + grReal + divNetos;
    // Rentabilidad % = rendimiento total € / capital total histórico desplegado
    const rentPct = capitalTotal > 0 ? (rendTotalEur / capitalTotal) * 100 : 0;

    set('invValorActual',  _fmt(totalValor));
    const pnlEl = document.getElementById('invPnl');
    if (pnlEl) { pnlEl.textContent = _fmt(pnlLatente); pnlEl.style.color = pnlLatente >= 0 ? 'var(--color-ingreso,#22c55e)' : 'var(--color-gasto,#ef4444)'; }

    const rentEl = document.getElementById('invRentabilidad');
    if (rentEl) { rentEl.textContent = _fmtPct(rentPct); rentEl.style.color = rentPct >= 0 ? 'var(--color-ingreso,#22c55e)' : 'var(--color-gasto,#ef4444)'; }

    const rendTotalEl = document.getElementById('invRendimientoTotalEur');
    if (rendTotalEl) { rendTotalEl.textContent = _fmt(rendTotalEur); rendTotalEl.style.color = rendTotalEur >= 0 ? 'var(--color-ingreso,#22c55e)' : 'var(--color-gasto,#ef4444)'; }

    _renderAllocationChart(allocData);
    _renderPnlChart(pnlData);
    await _renderEvolutionChart(_inv.evolPeriod);
}

// ── Sub-tab OPERACIONES ────────────────────────────────────────────────
function _renderOperaciones() {
    const tbody = document.getElementById('tbodyOperaciones');
    if (!tbody) return;
    if (!_inv.operaciones.length) {
        tbody.innerHTML = `<tr><td colspan="10" class="text-center text-muted">${gestorIdiomas?.obtenerTexto('inversiones.sinOperaciones') || 'Sin operaciones registradas'}</td></tr>`;
        return;
    }
    tbody.innerHTML = _inv.operaciones.map(op => {
        const total = op.cantidad * op.precio_unitario + (op.comision || 0);
        const cls   = op.tipo === 'compra' ? 'text-green' : 'text-red';
        return `<tr data-id="${op.id}">
            <td class="editable-op" data-field="tipo"><span class="${cls}">${op.tipo === 'compra' ? `▲ ${gestorIdiomas?.obtenerTexto('inversiones.compra') || 'Compra'}` : `▼ ${gestorIdiomas?.obtenerTexto('inversiones.venta') || 'Venta'}`}</span></td>
            <td class="editable-op" data-field="ticker"><strong>${_esc(op.ticker)}</strong></td>
            <td class="editable-op" data-field="empresa">${_esc(op.empresa || '—')}</td>
            <td class="editable-op" data-field="fecha">${_esc(op.fecha)}</td>
            <td class="editable-op" data-field="cantidad">${_fmtNum(op.cantidad)}</td>
            <td class="editable-op" data-field="precio_unitario">${_fmt(op.precio_unitario)}</td>
            <td class="editable-op" data-field="comision">${_fmt(op.comision || 0)}</td>
            <td>${_fmt(total)}</td>
            <td class="editable-op" data-field="notas">${_esc(op.notas || '—')}</td>
            <td>
                <button class="btn-icon btn-edit-op" data-id="${op.id}" title="Editar" style="margin-right:4px;"><i class="fas fa-edit"></i></button>
                <button class="btn-icon btn-delete-op" data-id="${op.id}" title="Eliminar"><i class="fas fa-trash"></i></button>
            </td>
        </tr>`;
    }).join('');
}

async function _editOperacion(id) {
    const tr = document.querySelector(`#tbodyOperaciones tr[data-id="${id}"]`);
    if (!tr) return;
    const op = _inv.operaciones.find(o => String(o.id) === String(id));
    if (!op) return;

    const cells = tr.querySelectorAll('td.editable-op');
    cells.forEach(cell => {
        const field = cell.dataset.field;
        let input;
        if (field === 'tipo') {
            input = document.createElement('select');
            input.style.width = '90px';
            ['compra','venta'].forEach(v => {
                const opt = document.createElement('option');
                opt.value = v; opt.textContent = v.charAt(0).toUpperCase() + v.slice(1);
                if (op.tipo === v) opt.selected = true;
                input.appendChild(opt);
            });
        } else if (field === 'fecha') {
            input = document.createElement('input');
            input.type = 'date'; input.value = op.fecha || ''; input.style.width = '130px';
        } else if (field === 'cantidad' || field === 'precio_unitario' || field === 'comision') {
            input = document.createElement('input');
            input.type = 'number'; input.step = '0.0001'; input.min = '0';
            input.value = op[field] || 0; input.style.width = '90px';
        } else {
            input = document.createElement('input');
            input.type = 'text';
            const raw = field === 'ticker' ? op.ticker : (op[field] || '');
            input.value = raw;
            if (field === 'ticker') { input.style.width = '70px'; input.style.textTransform = 'uppercase'; }
        }
        cell.innerHTML = '';
        cell.appendChild(input);
    });

    // Replace action buttons
    const actCell = tr.querySelector('td:last-child');
    actCell.innerHTML = `
        <button class="btn-icon btn-save-op" data-id="${id}" title="Guardar" style="margin-right:4px;"><i class="fas fa-check"></i></button>
        <button class="btn-icon btn-cancel-op" data-id="${id}" title="Cancelar"><i class="fas fa-times"></i></button>
    `;
    actCell.querySelector('.btn-save-op').onclick = () => _saveOperacion(id);
    actCell.querySelector('.btn-cancel-op').onclick = () => _renderOperaciones();
}

async function _saveOperacion(id) {
    const tr = document.querySelector(`#tbodyOperaciones tr[data-id="${id}"]`);
    if (!tr) return;
    const op = _inv.operaciones.find(o => String(o.id) === String(id));
    if (!op) return;

    const data = { id: Number(id) };
    tr.querySelectorAll('td.editable-op').forEach(cell => {
        const field = cell.dataset.field;
        const input = cell.querySelector('input, select');
        if (!input) return;
        let val = input.value;
        if (field === 'ticker') val = val.trim().toUpperCase();
        else if (field === 'cantidad' || field === 'precio_unitario' || field === 'comision') val = parseFloat(val) || 0;
        data[field] = val;
    });
    if (!data.ticker) data.ticker = op.ticker;

    if (!data.ticker || !data.fecha || !data.cantidad || !data.precio_unitario) {
        showAlert(traducir('inversiones.camposObligatorios', 'Ticker, fecha, cantidad y precio son obligatorios.'));
        return;
    }
    try {
        const res = await fetch(`/bolsa/operaciones/${id}`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'Error desconocido'); }
        window.PreciosStore.invalidar(data.ticker);
        await _refreshAll(true);
    } catch (err) { showAlert(`${traducir('mensajes.errorGuardando', 'Error guardando datos')}: ${err.message}`); }
}

async function _addOperacion() {
    const tipo     = document.getElementById('tipoOperacion')?.value;
    const ticker   = document.getElementById('tickerOperacion')?.value.trim().toUpperCase();
    const empresa  = document.getElementById('empresaOperacion')?.value.trim();
    const fecha    = document.getElementById('fechaOperacion')?.value;
    const cantidad = parseFloat(document.getElementById('cantidadOperacion')?.value);
    const precio   = parseFloat(document.getElementById('precioOperacion')?.value);
    const comision = parseFloat(document.getElementById('comisionOperacion')?.value) || 0;
    const notas    = document.getElementById('notasOperacion')?.value.trim();

    if (!ticker || !fecha || isNaN(cantidad) || isNaN(precio)) {
        showAlert(traducir('inversiones.camposObligatorios', 'Ticker, fecha, cantidad y precio son obligatorios.'));
        return;
    }
    try {
        const res = await fetch('/bolsa/operaciones', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tipo, ticker, empresa, fecha, cantidad, precio_unitario: precio, comision, notas })
        });
        if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'Error desconocido'); }
        ['tickerOperacion','empresaOperacion','cantidadOperacion','precioOperacion','comisionOperacion','notasOperacion']
            .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        // Precio al día del ticker recién operado
        window.PreciosStore.invalidar(ticker);
        await _refreshAll(true);
    } catch (err) { showAlert(`${traducir('mensajes.errorGuardando', 'Error guardando datos')}: ${err.message}`); }
}

async function _deleteOperacion(id) {
    const msg = traducir('inversiones.confirmarEliminarOp', '¿Eliminar esta operación?');
    if (!await showConfirm(msg)) return;
    try {
        const res = await fetch(`/bolsa/operaciones/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
        await _refreshAll(true);
    } catch (err) { showAlert(`${traducir('mensajes.errorEliminando', 'Error eliminando datos')}: ${err.message}`); }
}

// ── Sub-tab DIVIDENDOS ─────────────────────────────────────────────────
function _renderDividendos() {
    const tbody = document.getElementById('tbodyDividendos');
    if (!tbody) return;
    if (!_inv.dividendos.length) {
        tbody.innerHTML = `<tr><td colspan="9" class="text-center text-muted">${gestorIdiomas?.obtenerTexto('inversiones.sinDividendos') || 'Sin dividendos. Pulsa "Sincronizar" para obtenerlos de Yahoo Finance.'}</td></tr>`;
        return;
    }

    // Sort by date desc
    const sorted = [..._inv.dividendos].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));

    const retencionGlobal = getRetencionDividendosPct();

    tbody.innerHTML = sorted.map(d => {
        const bruto     = d.importe_bruto || 0;
        const retencion = (d.retencion || 0) !== 0 ? (d.retencion || 0) : bruto * retencionGlobal / 100;
        const neto      = bruto - retencion;
        const badge = d.source === 'auto'
            ? '<span style="font-size:10px;background:#6366f120;color:#818cf8;padding:2px 6px;border-radius:4px;">Auto</span>'
            : '<span style="font-size:10px;background:#f59e0b20;color:#f59e0b;padding:2px 6px;border-radius:4px;">Manual</span>';
        // Estimate shares held: importe_bruto / importe_por_accion (if available)
        const acciones = d.importe_por_accion > 0
            ? _fmtNum(d.importe_bruto / d.importe_por_accion, 0)
            : '—';
        return `<tr>
            <td><strong>${_esc(d.ticker)}</strong></td>
            <td>${_esc(d.empresa || '—')}</td>
            <td>${_esc(d.fecha)}</td>
            <td>${d.importe_por_accion ? _fmt(d.importe_por_accion, 4) : '—'}</td>
            <td>${acciones}</td>
            <td>${_fmt(bruto)}</td>
            <td>${_fmt(retencion)}</td>
            <td>${_fmt(neto)}</td>
            <td>${badge}</td>
        </tr>`;
    }).join('');
}

async function _syncDividendos() {
    const btn    = document.getElementById('btnSyncDividendos');
    const status = document.getElementById('invDivSyncStatus');
    if (btn) { btn.disabled = true; btn.querySelector('i').className = 'fas fa-spinner fa-spin'; }
    if (status) status.textContent = gestorIdiomas?.obtenerTexto('inversiones.sincronizando') || 'Sincronizando…';
    try {
        const res = await fetch('/bolsa/sync-dividendos', { method: 'POST' });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Error desconocido');
        const added = json.totalAdded || 0;
        if (status) status.textContent = added > 0 ? `${added} dividendo${added !== 1 ? 's' : ''} importado${added !== 1 ? 's' : ''}` : (gestorIdiomas?.obtenerTexto('inversiones.sinDividendosEncontrados') || 'Sin dividendos encontrados');
        // Full reload of all data so every KPI and table reflects the new state
        await _refreshAll(true);
    } catch (err) {
        if (status) status.textContent = 'Error: ' + err.message;
    } finally {
        if (btn) { btn.disabled = false; btn.querySelector('i').className = 'fas fa-sync-alt'; }
        setTimeout(() => { if (status) status.textContent = ''; }, 4000);
    }
}

// ── Refresh all data ───────────────────────────────────────────────────
async function _refreshAll(force = false) {
    await _loadBolsaData(force);
    _renderOperaciones();
    _renderDividendos();
    const active = document.querySelector('#inversiones .subtab:not(.display-none)');
    if (!active) return;
    if (active.id === 'tabInvActivos') await _renderActivos();
    if (active.id === 'tabInvCartera') await _renderCartera();
    if (active.id === 'tabInvResumen') await _renderResumen();
    if (active.id === 'tabInvCuentaRemunerada') await loadCuentaRemuneradaTab();
}

// ── Cerrar posición ────────────────────────────────────────────────────
function _openClosePositionModal(ticker, empresa, cantidad, precioActual) {
    const modal = document.getElementById('invClosePositionModal');
    if (!modal) return;
    document.getElementById('cpTicker').value   = ticker;
    document.getElementById('cpEmpresa').value  = empresa || ticker;
    document.getElementById('cpCantidad').value = cantidad;
    document.getElementById('cpPrecio').value   = precioActual !== '' ? Number(precioActual).toFixed(4) : '';
    document.getElementById('cpComision').value = '0';
    document.getElementById('cpNotas').value    = '';
    document.getElementById('cpFecha').value    = window.Fechas.fechaLocal();
    modal.style.display = 'flex';
    document.getElementById('cpPrecio').focus();
}

async function _confirmClosePosition() {
    const ticker   = document.getElementById('cpTicker').value.trim().toUpperCase();
    const empresa  = document.getElementById('cpEmpresa').value.trim();
    const cantidad = parseFloat(document.getElementById('cpCantidad').value);
    const precio   = parseFloat(document.getElementById('cpPrecio').value);
    const fecha    = document.getElementById('cpFecha').value;
    const comision = parseFloat(document.getElementById('cpComision').value) || 0;
    const notas    = document.getElementById('cpNotas').value.trim();

    if (!ticker || !cantidad || cantidad <= 0 || !precio || precio <= 0 || !fecha) {
        window.showToast?.(gestorIdiomas?.obtenerTexto('formularios.completaCampos') || 'Completa todos los campos obligatorios.', 'warning');
        return;
    }

    const btn = document.getElementById('invClosePositionConfirm');
    if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${gestorIdiomas?.obtenerTexto('formularios.guardando') || 'Guardando…'}`; }

    try {
        const res = await fetch('/bolsa/operaciones', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tipo: 'venta', ticker, empresa, fecha, cantidad, precio_unitario: precio, comision, notas })
        });
        if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'Error'); }
        document.getElementById('invClosePositionModal').style.display = 'none';
        window.showToast?.(`Posición de ${ticker} cerrada`, 'success');
        window.PreciosStore.invalidar();
        await _refreshAll(true);
    } catch (err) {
        window.showToast?.('Error: ' + err.message, 'error');
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = `<i class="fas fa-sign-out-alt"></i> ${gestorIdiomas?.obtenerTexto('inversiones.confirmarVenta') || 'Confirmar venta'}`; }
    }
}

// ── Sub-tab RESUMEN OPERACIONES ─────────────────────────────────────
async function _renderResumen() {
    // Show loading state
    ['resTopPct','resBottomPct','resTopEur','resBottomEur','resMasMovidasBody'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Cargando\u2026</td></tr>';
    });

    let stats;
    try {
        const res = await fetch('/bolsa/estadisticas');
        if (!res.ok) throw new Error('fetch failed');
        stats = await res.json();
    } catch (_) {
        ['resTopPct','resBottomPct','resTopEur','resBottomEur','resMasMovidasBody'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Error al cargar</td></tr>';
        });
        return;
    }

    // KPIs
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('resOpsTotal',    stats.num_operaciones ?? '\u2014');
    set('resOpsCompras',  stats.num_compras     ?? '\u2014');
    set('resOpsVentas',   stats.num_ventas      ?? '\u2014');
    set('resOpsTickers',  stats.num_tickers     ?? '\u2014');
    const ganTotalEl = document.getElementById('resOpsGanTotal');
    if (ganTotalEl) {
        const g = stats.ganancia_total_ventas ?? 0;
        ganTotalEl.textContent = _fmt(g);
        ganTotalEl.style.color = g >= 0 ? 'var(--color-ingreso,#22c55e)' : 'var(--color-gasto,#ef4444)';
    }

    // Render a ranking table body
    function _rankRows(list, eurFirst) {
        if (!list || !list.length) return '<tr><td colspan="7" class="text-center text-muted">Sin ventas registradas</td></tr>';
        return list.map(v => {
            const pct = v.ganancia_pct;
            const eur = v.ganancia_eur;
            const pctCls = pct >= 0 ? 'style="color:var(--color-ingreso,#22c55e);font-weight:600"' : 'style="color:var(--color-gasto,#ef4444);font-weight:600"';
            const eurCls = eur >= 0 ? 'style="color:var(--color-ingreso,#22c55e);font-weight:600"' : 'style="color:var(--color-gasto,#ef4444);font-weight:600"';
            const col1 = eurFirst
                ? `<td ${eurCls}>${_fmt(eur)}</td><td ${pctCls}>${_fmtPct(pct)}</td>`
                : `<td ${pctCls}>${_fmtPct(pct)}</td><td ${eurCls}>${_fmt(eur)}</td>`;
            return `<tr>
                <td><strong>${_esc(v.ticker)}</strong><br><span style="font-size:11px;color:#888">${_esc(v.empresa || '')}</span></td>
                <td style="white-space:nowrap">${_esc(v.fecha)}</td>
                <td>${_fmtNum(v.cantidad, 4)}</td>
                <td>${_fmt(v.precio_venta, 4)}</td>
                <td>${_fmt(v.precio_coste, 4)}</td>
                ${col1}
            </tr>`;
        }).join('');
    }

    document.getElementById('resTopPct').innerHTML    = _rankRows(stats.top_pct,    false);
    document.getElementById('resBottomPct').innerHTML = _rankRows(stats.bottom_pct, false);
    document.getElementById('resTopEur').innerHTML    = _rankRows(stats.top_eur,    true);
    document.getElementById('resBottomEur').innerHTML = _rankRows(stats.bottom_eur, true);

    // Most moved tickers
    const movBody = document.getElementById('resMasMovidasBody');
    if (movBody) {
        if (!stats.mas_movidos || !stats.mas_movidos.length) {
            movBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Sin operaciones</td></tr>';
        } else {
            movBody.innerHTML = stats.mas_movidos.map((t, i) => `<tr>
                <td style="color:#888;font-size:12px">${i + 1}</td>
                <td><strong>${_esc(t.ticker)}</strong></td>
                <td>${_esc(t.empresa || '\u2014')}</td>
                <td style="text-align:center;font-weight:600">${t.num_ops}</td>
                <td style="text-align:right">${_fmt(t.vol_eur)}</td>
            </tr>`).join('');
        }
    }
}

// ── Entry point — se llama en cada apertura de la pestaña ────────────
async function initInversiones() {
    // Destroy charts from previous DOM (DOM is fully rebuilt on every tab visit)
    ['chartCR', 'chartAlloc', 'chartPnl', 'chartEvol'].forEach(key => {
        if (_inv[key]) { try { _inv[key].destroy(); } catch (_) { /* ya destruido */ } _inv[key] = null; }
    });

    // (Antes había aquí un POST a /bolsa/ensure-setup que devolvía 404 en cada
    // visita: nunca existió ni la ruta Express ni el handler IPC. Las tablas de
    // bolsa ya las crean las migraciones al arrancar y al cambiar de usuario.)
    // Siempre recarga datos (con caché 60 s) y recablea eventos,
    // porque loadTab() reconstruye el DOM cada visita.
    await _loadBolsaData();

    await _renderActivos();
    _renderOperaciones();
    _renderDividendos();

    const fechaEl = document.getElementById('fechaOperacion');
    if (fechaEl && !fechaEl.value) fechaEl.value = window.Fechas.fechaLocal();

    // ── Sub-tab switching (siempre se recablea — el DOM es nuevo cada visita)
    document.querySelectorAll('#inversiones .subtab-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            _showSubtab(btn.dataset.target);
            if (btn.dataset.target === 'tabInvActivos') await _renderActivos();
            if (btn.dataset.target === 'tabInvCartera') await _renderCartera();
            if (btn.dataset.target === 'tabInvResumen') await _renderResumen();
            if (btn.dataset.target === 'tabInvCuentaRemunerada') await loadCuentaRemuneradaTab();
        });
    });

    // ── Period buttons for evolution chart
    document.querySelectorAll('.inv-period-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            document.querySelectorAll('.inv-period-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            _inv.evolPeriod = btn.dataset.period;
            await _renderEvolutionChart(_inv.evolPeriod);
        });
    });

    // ── Refresh activos prices
    document.getElementById('btnRefreshActivos')?.addEventListener('click', async () => {
        window.PreciosStore.invalidar();
        await _renderActivos();
    });

    // ── Cerrar posición (delegated on activos table)
    document.getElementById('tbodyActivos')?.addEventListener('click', e => {
        const btn = e.target.closest('.btn-cerrar-posicion');
        if (!btn) return;
        _openClosePositionModal(btn.dataset.ticker, btn.dataset.empresa, btn.dataset.cantidad, btn.dataset.precio);
    });
    document.getElementById('invClosePositionClose')?.addEventListener('click',  () => { document.getElementById('invClosePositionModal').style.display = 'none'; });
    document.getElementById('invClosePositionCancel')?.addEventListener('click', () => { document.getElementById('invClosePositionModal').style.display = 'none'; });
    document.getElementById('invClosePositionConfirm')?.addEventListener('click', _confirmClosePosition);

    // ── Add operation
    document.getElementById('btnAgregarOperacion')?.addEventListener('click', _addOperacion);

    // ── Delete operations (delegated)
    document.getElementById('tbodyOperaciones')?.addEventListener('click', e => {
        const delBtn = e.target.closest('.btn-delete-op');
        if (delBtn) _deleteOperacion(delBtn.dataset.id);
        const editBtn = e.target.closest('.btn-edit-op');
        if (editBtn) _editOperacion(editBtn.dataset.id);
    });

    // ── Sync dividends
    document.getElementById('btnSyncDividendos')?.addEventListener('click', _syncDividendos);

    // ── Import CSV
    _initImportEvents();

    // ── Refresh resumen
    document.getElementById('btnRefreshResumen')?.addEventListener('click', _renderResumen);

}

