/**
 * Importación de operaciones desde CSV (ARQ-10, antes en inversiones.js):
 * Trade Republic y formato genérico.
 * Comparte el estado _inv y los formateadores de inversiones.js.
 */

// ── Importación CSV (Trade Republic y formato genérico) ───────────────

// Mapa estático ISIN → ticker estándar (ampliable)
const ISIN_TICKER_MAP = {
    'US67066G1040': 'NVDA',   // NVIDIA
    'US0378331005': 'AAPL',   // Apple
    'KYG9830T1067': '1810.HK',// Xiaomi (HK)
    'US36162J1060': 'GEO',    // GEO Group
    'US0231351067': 'AMZN',   // Amazon
    'US02079K3059': 'GOOGL',  // Alphabet A
    'US0079031078': 'AMD',    // AMD
    'US88160R1014': 'TSLA',   // Tesla
    'US4330001060': 'HIMS',   // Hims & Hers
    'US69608A1088': 'PLTR',   // Palantir
    'US02079K1079': 'GOOG',   // Alphabet C
    'US5949181045': 'MSFT',   // Microsoft
    'US4592001014': 'IBM',    // IBM
    'US4781601046': 'JNJ',    // J&J
    'US46625H1005': 'JPM',    // JPMorgan
    'US30303M1027': 'META',   // Meta
    'US9311421039': 'WMT',    // Walmart
    'US1912161007': 'KO',     // Coca-Cola
    'US7427181091': 'PG',     // P&G
    'US17275R1023': 'CSCO',   // Cisco
    'US0970231058': 'BA',     // Boeing
    'US0605051046': 'BAC',    // Bank of America
    'US2546871060': 'DIS',    // Disney
    'US6541061031': 'NKE',    // Nike
    'US6311031081': 'NDAQ',   // Nasdaq Inc
    'US7170811035': 'PFE',    // Pfizer
    'US57636Q1040': 'MA',     // Mastercard
    'US92343V1044': 'VZ',     // Verizon
    'US92826C8394': 'V',      // Visa
    'US0846707026': 'BRK-B',  // Berkshire B
    'US1255231003': 'CI',     // Cigna
};

/** Parsea un CSV con campos entre comillas, devuelve array de objetos */
function _parseCSV(text) {
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) return [];

    function parseRow(line) {
        const fields = [];
        let cur = '', inQ = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
                else inQ = !inQ;
            } else if (ch === ',' && !inQ) {
                fields.push(cur); cur = '';
            } else {
                cur += ch;
            }
        }
        fields.push(cur);
        return fields;
    }

    const headers = parseRow(lines[0]);
    return lines.slice(1).map(line => {
        const vals = parseRow(line);
        const obj = {};
        headers.forEach((h, i) => { obj[h.trim()] = (vals[i] || '').trim(); });
        return obj;
    });
}

/** Convierte filas CSV de Trade Republic a estructura de operacion_bolsa */
function _mapTradeRepublicRow(row) {
    // Solo BUY y SELL de TRADING con asset_class STOCK
    if (row.category !== 'TRADING') return null;
    if (row.type !== 'BUY' && row.type !== 'SELL') return null;
    if (row.asset_class !== 'STOCK') return null;

    const isin   = (row.symbol || '').trim();
    const name   = (row.name   || '').trim();
    const tipo   = row.type === 'BUY' ? 'compra' : 'venta';
    const fecha  = (row.date || '').slice(0, 10);

    // Ticker: ISIN map → existing ticker in DB (resolved later) → ISIN fallback
    const ticker = ISIN_TICKER_MAP[isin] || isin;

    const cantidad = Math.abs(parseFloat(row.shares) || 0);
    const precio   = Math.abs(parseFloat(row.price)  || 0);
    const comision = Math.abs(parseFloat(row.fee)    || 0);

    if (!fecha || cantidad <= 0 || precio <= 0) return null;

    return { tipo, ticker, empresa: name, fecha, cantidad, precio_unitario: precio, comision, isin, _raw: row };
}

let _importPendingRows = [];

function _openImportModal(rows) {
    _importPendingRows = rows;
    const modal  = document.getElementById('invImportModal');
    const tbody  = document.getElementById('invImportPreviewBody');
    const sumEl  = document.getElementById('invImportSummary');
    const btnLbl = document.getElementById('invImportBtnLabel');
    if (!modal || !tbody) return;

    // Match ISIN against known app tickers by empresa name
    const appTickers = {};
    for (const op of _inv.operaciones) {
        if (op.empresa) appTickers[op.empresa.toLowerCase()] = op.ticker;
        appTickers[op.ticker.toLowerCase()] = op.ticker;
    }

    // Enrich with app ticker if known
    rows.forEach(r => {
        const nameKey = r.empresa.toLowerCase();
        if (appTickers[nameKey]) r.ticker = appTickers[nameKey];
    });

    const compras = rows.filter(r => r.tipo === 'compra').length;
    const ventas  = rows.filter(r => r.tipo === 'venta').length;
    sumEl.textContent = `${rows.length} operaciones encontradas: ${compras} compras, ${ventas} ventas. Puedes editar los tickers antes de importar.`;
    btnLbl.textContent = `Importar ${rows.length}`;

    tbody.innerHTML = rows.map((r, idx) => {
        // Compra: sale dinero (rojo); venta: entra (verde)
        const cls = r.tipo === 'compra' ? 'text-red' : 'text-green';
        return `<tr data-idx="${idx}">
            <td><input type="checkbox" class="imp-chk" data-idx="${idx}" checked></td>
            <td class="cifra-destacada ${cls}">${r.tipo === 'compra' ? '▲' : '▼'} ${_esc(r.tipo)}</td>
            <td class="nowrap">${_esc(r.fecha)}</td>
            <td>${_esc(r.empresa)}</td>
            <td>
                <input type="text" class="imp-ticker w-90 mayusculas" data-idx="${idx}" value="${_esc(r.ticker)}">
                <span class="subdato">${_esc(r.isin)}</span>
            </td>
            <td class="num">${_fmtNum(r.cantidad, 6)}</td>
            <td class="num">${_fmt(r.precio_unitario, 4)}</td>
            <td class="num">${r.comision > 0 ? _fmt(r.comision) : '—'}</td>
            <td class="imp-status-${idx}"></td>
        </tr>`;
    }).join('');

    window.UI.abrirModal(modal);
}

async function _executeImport() {
    const rows    = _importPendingRows;
    const modal   = document.getElementById('invImportModal');
    const confirm = document.getElementById('invImportModalConfirm');
    if (!rows.length) return;

    // Read current ticker values and checkbox state from table
    const checked = new Set();
    document.querySelectorAll('.imp-chk:checked').forEach(cb => checked.add(Number(cb.dataset.idx)));
    document.querySelectorAll('.imp-ticker').forEach(inp => {
        const idx = Number(inp.dataset.idx);
        rows[idx].ticker = inp.value.trim().toUpperCase() || rows[idx].ticker;
    });

    const toImport = rows.filter((_, i) => checked.has(i));
    if (!toImport.length) { showAlert(traducir('inversiones.sinOperacionesSeleccionadas', 'No hay operaciones seleccionadas.')); return; }

    if (confirm) { confirm.disabled = true; confirm.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${gestorIdiomas?.obtenerTexto('formularios.importando') || 'Importando…'}`; }

    let ok = 0, errors = 0;
    for (const r of toImport) {
        // Find original idx for status cell
        const origIdx = rows.indexOf(r);
        const statusEl = document.querySelector(`.imp-status-${origIdx}`);
        try {
            const res = await fetch('/bolsa/operaciones', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tipo: r.tipo, ticker: r.ticker, empresa: r.empresa,
                    fecha: r.fecha, cantidad: r.cantidad,
                    precio_unitario: r.precio_unitario, comision: r.comision,
                    notas: `Importado: ${r.isin}`
                })
            });
            if (!res.ok) { const e = await res.json(); throw new Error(e.error || 'Error'); }
            if (statusEl) statusEl.innerHTML = '<span class="text-green">✓</span>';
            ok++;
        } catch (err) {
            if (statusEl) statusEl.innerHTML = `<span class="text-red" title="${_esc(err.message)}">✗</span>`;
            errors++;
        }
    }

    if (confirm) { confirm.disabled = false; confirm.innerHTML = `<i class="fas fa-check"></i> <span id="invImportBtnLabel">Importar</span>`; }

    if (ok > 0) {
        window.PreciosStore.invalidar();
        await _refreshAll(true);
        window.showToast(`${ok} operación${ok !== 1 ? 'es' : ''} importada${ok !== 1 ? 's' : ''} correctamente`, 'success');
    }
    if (errors > 0) window.showToast(`${errors} operación${errors !== 1 ? 'es' : ''} fallaron al importar`, 'error', 4000);

    if (!errors) window.UI.cerrarModal(modal);
}

function _initImportEvents() {
    const fileInput   = document.getElementById('importOpFile');
    const importBtn   = document.getElementById('btnImportarOperaciones');
    const confirmBtn  = document.getElementById('invImportModalConfirm');

    importBtn?.addEventListener('click', () => fileInput?.click());

    fileInput?.addEventListener('change', e => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
            const rows = _parseCSV(ev.target.result)
                .map(_mapTradeRepublicRow)
                .filter(Boolean);
            fileInput.value = ''; // reset so same file can be re-selected
            if (!rows.length) {
                window.showToast('No se encontraron operaciones de compra/venta en el archivo.', 'warning');
                return;
            }
            _openImportModal(rows);
        };
        reader.readAsText(file, 'utf-8');
    });

    // Cerrar (✕, Cancelar y clic fuera) lo gestiona UI.abrirModal con [data-cerrar-modal]
    confirmBtn?.addEventListener('click', _executeImport);
}
