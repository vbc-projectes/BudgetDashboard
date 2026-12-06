/**
 * BolsaService — operaciones de bolsa, dividendos y posiciones de cartera
 */
'use strict';

const db = require('../config/database');
const { dbRun, dbGet, dbAll } = require('../utils/dbHelpers');
const { withTransaction, currentConnection } = require('../utils/transaction');
const CuentaRemuneradaService = require('./CuentaRemuneradaService');
const yahooFinanceService = require('./yahooFinanceService');
const { fechaLocal } = require('../utils/dates');
const { badRequest } = require('../utils/validation');
const logger = require('../utils/logger');

/** Los rellenos de metadatos en segundo plano no deben tumbar nada, pero sí dejar rastro. */
const avisarMetadatos = ticker => err => logger.warn(`bolsa: metadatos de ${ticker} no guardados:`, err.message);

/** Valida una operación de compra/venta y devuelve el ticker normalizado (400 si no es válida). */
function validarOperacion({ ticker, tipo, fecha, cantidad, precio_unitario }) {
    if (!ticker || typeof ticker !== 'string' || !ticker.trim() || !tipo || !fecha || !cantidad || !precio_unitario) {
        throw badRequest('ticker, tipo, fecha, cantidad y precio_unitario son requeridos');
    }
    if (!['compra', 'venta'].includes(tipo)) throw badRequest('tipo debe ser "compra" o "venta"');
    if (!(parseFloat(cantidad) > 0)) throw badRequest('La cantidad debe ser mayor que cero');
    if (!(parseFloat(precio_unitario) > 0)) throw badRequest('El precio debe ser mayor que cero');
    return ticker.trim().toUpperCase();
}

/** Valida un dividendo y devuelve el ticker normalizado (400 si no es válido). */
function validarDividendo({ ticker, fecha, importe_bruto }) {
    if (!ticker || typeof ticker !== 'string' || !ticker.trim() || !fecha || !importe_bruto) {
        throw badRequest('ticker, fecha e importe_bruto son requeridos');
    }
    if (!Number.isFinite(parseFloat(importe_bruto))) throw badRequest('importe_bruto no es un número');
    return ticker.trim().toUpperCase();
}

class BolsaService {

    // ── Operaciones ────────────────────────────────────────────────────

    /**
     * Operaciones de compra y venta, de la más reciente a la más antigua.
     * @param {number} [limit=500]
     * @returns {Promise<Array>} filas de operaciones_bolsa
     */
    async getOperaciones(limit = 500) {
        return await dbAll(db, `
            SELECT id, ticker, empresa, tipo, fecha, cantidad, precio_unitario, comision, notas, sector, tipo_activo, created_at
            FROM operaciones_bolsa ORDER BY fecha DESC, created_at DESC LIMIT ?
        `, [limit]);
    }

    /**
     * Da de alta una compra o venta. El ticker se guarda en mayúsculas. Si
     * faltan sector o tipo de activo, se piden a Yahoo en segundo plano y se
     * guardan cuando llegan (un fallo solo deja un aviso en el log).
     * @param {{ticker:string, tipo:'compra'|'venta', fecha:string, cantidad:number, precio_unitario:number,
     *   comision?:number, empresa?:string, notas?:string, sector?:string, tipo_activo?:string}} data
     * @throws 400 si faltan datos o no son válidos
     */
    async addOperacion(data) {
        const { empresa, tipo, fecha, cantidad, precio_unitario, comision, notas, sector, tipo_activo } = data;
        const normalizedTicker = validarOperacion(data);
        const conn = currentConnection();
        const result = await dbRun(conn,
            `INSERT INTO operaciones_bolsa (ticker, empresa, tipo, fecha, cantidad, precio_unitario, comision, notas, sector, tipo_activo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                normalizedTicker,
                empresa || null,
                tipo,
                fecha,
                parseFloat(cantidad),
                parseFloat(precio_unitario),
                parseFloat(comision) || 0,
                notas || null,
                sector || null,
                tipo_activo || null
            ]
        );

        // Auto-detectar sector/tipo_activo si no se proporcionaron
        if (!sector || !tipo_activo) {
            const insertedId = result?.lastID;
            if (insertedId) {
                yahooFinanceService.getAssetMetadata(normalizedTicker).then(meta => {
                    const updates = [];
                    const params = [];
                    if (!sector && meta.sector) { updates.push('sector=?'); params.push(meta.sector); }
                    if (!tipo_activo && meta.tipo_activo) { updates.push('tipo_activo=?'); params.push(meta.tipo_activo); }
                    if (updates.length > 0) {
                        params.push(insertedId);
                        dbRun(conn, `UPDATE operaciones_bolsa SET ${updates.join(',')} WHERE id=?`, params).catch(avisarMetadatos(normalizedTicker));
                    }
                }).catch(avisarMetadatos(normalizedTicker));
            }
        }
    }

    /**
     * Modifica una operación (mismos campos que addOperacion más `id`). Si a la
     * fila le faltan sector o tipo de activo, se vuelven a pedir a Yahoo.
     * @param {Object} data
     * @throws 400 si falta el id o los datos no son válidos
     */
    async updateOperacion(data) {
        const { id, empresa, tipo, fecha, cantidad, precio_unitario, comision, notas, sector, tipo_activo } = data;
        if (!id) throw badRequest('ID es requerido');
        const normalizedTicker = validarOperacion(data);
        const conn = currentConnection();
        await dbRun(conn,
            `UPDATE operaciones_bolsa SET ticker=?, empresa=?, tipo=?, fecha=?, cantidad=?, precio_unitario=?, comision=?, notas=?, sector=?, tipo_activo=? WHERE id=?`,
            [
                normalizedTicker,
                empresa || null,
                tipo,
                fecha,
                parseFloat(cantidad),
                parseFloat(precio_unitario),
                parseFloat(comision) || 0,
                notas || null,
                sector || null,
                tipo_activo || null,
                id
            ]
        );

        // Re-detectar metadatos si cambia el ticker
        const existing = await dbGet(conn, `SELECT sector, tipo_activo FROM operaciones_bolsa WHERE id=?`, [id]);
        if (!existing?.sector || !existing?.tipo_activo) {
            yahooFinanceService.getAssetMetadata(normalizedTicker).then(meta => {
                const updates = [];
                const params = [];
                if (!existing?.sector && meta.sector) { updates.push('sector=?'); params.push(meta.sector); }
                if (!existing?.tipo_activo && meta.tipo_activo) { updates.push('tipo_activo=?'); params.push(meta.tipo_activo); }
                if (updates.length > 0) {
                    params.push(id);
                    dbRun(conn, `UPDATE operaciones_bolsa SET ${updates.join(',')} WHERE id=?`, params).catch(avisarMetadatos(normalizedTicker));
                }
            }).catch(avisarMetadatos(normalizedTicker));
        }
    }

    /**
     * @param {number} id
     * @throws 400 si falta el id
     */
    async deleteOperacion(id) {
        if (!id) throw badRequest('ID es requerido');
        await dbRun(db, `DELETE FROM operaciones_bolsa WHERE id = ?`, [id]);
    }

    // ── Dividendos ─────────────────────────────────────────────────────

    /**
     * Dividendos cobrados, del más reciente al más antiguo.
     * @param {number} [limit=500]
     * @returns {Promise<Array>} filas de dividendos
     */
    async getDividendos(limit = 500) {
        return await dbAll(db, `
            SELECT id, ticker, empresa, fecha, importe_bruto, retencion, notas, source, importe_por_accion, created_at
            FROM dividendos ORDER BY fecha DESC, created_at DESC LIMIT ?
        `, [limit]);
    }

    /**
     * @param {{ticker:string, fecha:string, importe_bruto:number, retencion?:number, empresa?:string, notas?:string}} data
     * @throws 400 si faltan datos o el importe no es un número
     */
    async addDividendo(data) {
        const { empresa, fecha, importe_bruto, retencion, notas } = data;
        const normalizedTicker = validarDividendo(data);
        await dbRun(db,
            `INSERT INTO dividendos (ticker, empresa, fecha, importe_bruto, retencion, notas) VALUES (?, ?, ?, ?, ?, ?)`,
            [
                normalizedTicker,
                empresa || null,
                fecha,
                parseFloat(importe_bruto),
                parseFloat(retencion) || 0,
                notas || null
            ]
        );
    }

    /**
     * @param {Object} data mismos campos que addDividendo más `id`
     * @throws 400 si falta el id o los datos no son válidos
     */
    async updateDividendo(data) {
        const { id, empresa, fecha, importe_bruto, retencion, notas } = data;
        if (!id) throw badRequest('ID es requerido');
        const normalizedTicker = validarDividendo(data);
        await dbRun(db,
            `UPDATE dividendos SET ticker=?, empresa=?, fecha=?, importe_bruto=?, retencion=?, notas=? WHERE id=?`,
            [normalizedTicker, empresa || null, fecha, parseFloat(importe_bruto), parseFloat(retencion) || 0, notas || null, id]
        );
    }

    /**
     * @param {number} id
     * @throws 400 si falta el id
     */
    async deleteDividendo(id) {
        if (!id) throw badRequest('ID es requerido');
        await dbRun(db, `DELETE FROM dividendos WHERE id = ?`, [id]);
    }

    // ── Posiciones (cartera actual) ────────────────────────────────────

    /**
     * Recorre todas las operaciones en orden y calcula la posición de cada
     * ticker con coste medio ponderado: una venta reduce la base de coste en
     * proporción al precio medio, no al de venta, y su diferencia es ganancia
     * realizada. Lo usan getPosiciones() y getResumen().
     * @private
     * @returns {Promise<{map:Object, posicionesAbiertas:Array, divMap:Object}>}
     */
    async _replayOperaciones() {
        const operaciones = await dbAll(db, `
            SELECT ticker, empresa, tipo, cantidad, precio_unitario, comision, fecha, sector, tipo_activo
            FROM operaciones_bolsa ORDER BY ticker, fecha ASC, id ASC
        `);

        const map = {};
        const today = fechaLocal();
        for (const op of operaciones) {
            if (!map[op.ticker]) {
                map[op.ticker] = { ticker: op.ticker, empresa: op.empresa, cantidad: 0, base_coste: 0, precio_base: 0, comisiones: 0, ganancia_realizada: 0, primera_compra: null, sector: op.sector || null, tipo_activo: op.tipo_activo || null };
            }
            const pos = map[op.ticker];
            if (op.empresa) pos.empresa = op.empresa;
            if (op.sector && !pos.sector) pos.sector = op.sector;
            if (op.tipo_activo && !pos.tipo_activo) pos.tipo_activo = op.tipo_activo;
            pos.comisiones += op.comision || 0;

            if (op.tipo === 'compra') {
                if (!pos.primera_compra) pos.primera_compra = op.fecha;
                pos.base_coste  += op.cantidad * op.precio_unitario + (op.comision || 0);
                pos.precio_base += op.cantidad * op.precio_unitario;
                pos.cantidad    += op.cantidad;
            } else {
                if (pos.cantidad > 0) {
                    const costeRatio  = pos.base_coste  / pos.cantidad;
                    const precioRatio = pos.precio_base / pos.cantidad;
                    const costeBase   = op.cantidad * costeRatio;
                    const ingresoNeto = op.cantidad * op.precio_unitario - (op.comision || 0);
                    pos.ganancia_realizada += ingresoNeto - costeBase;
                    pos.base_coste  -= costeBase;
                    pos.precio_base -= op.cantidad * precioRatio;
                }
                pos.cantidad -= op.cantidad;
                if (pos.cantidad < 0.0001) { pos.cantidad = 0; pos.base_coste = 0; pos.precio_base = 0; }
            }
        }

        const dividendos = await dbAll(db, `
            SELECT ticker, SUM(importe_bruto - retencion) AS neto FROM dividendos GROUP BY ticker
        `);
        const divMap = {};
        for (const d of dividendos) divMap[d.ticker] = d.neto;

        const posicionesAbiertas = Object.values(map)
            .filter(p => p.cantidad > 0.0001)
            .map(p => {
                const dias_en_posicion = p.primera_compra
                    ? Math.floor((new Date(today) - new Date(p.primera_compra)) / 86400000)
                    : null;
                return {
                    ticker:           p.ticker,
                    empresa:          p.empresa || p.ticker,
                    cantidad:         Math.round(p.cantidad   * 10000) / 10000,
                    coste_total:      Math.round(p.base_coste * 100)   / 100,
                    precio_medio:     p.cantidad > 0 ? Math.round((p.base_coste / p.cantidad) * 100) / 100 : 0,
                    comisiones:       Math.round(p.comisiones * 100)   / 100,
                    dividendos_netos: Math.round((divMap[p.ticker] || 0) * 100) / 100,
                    primera_compra:   p.primera_compra,
                    dias_en_posicion: dias_en_posicion,
                    sector:           p.sector,
                    tipo_activo:      p.tipo_activo
                };
            });

        return { map, posicionesAbiertas, divMap };
    }

    /**
     * Posiciones abiertas (cantidad > 0).
     * @returns {Promise<Array<{ticker:string, empresa:string, cantidad:number, coste_total:number,
     *   precio_medio:number, comisiones:number, dividendos_netos:number, primera_compra:string,
     *   dias_en_posicion:number, sector:string|null, tipo_activo:string|null}>>}
     */
    async getPosiciones() {
        const { posicionesAbiertas } = await this._replayOperaciones();
        return posicionesAbiertas;
    }

    /**
     * Valor de mercado de las posiciones abiertas, con las mismas posiciones que
     * la pestaña Hucha. Sin precio, una posición vale su coste.
     * @param {{ getAssetPrice: (t: string) => Promise<{currentPrice:number}> }} yahooFinanceService
     */
    async getValorMercado(yahooFinanceService) {
        const posiciones = await this.getPosiciones();
        const valores = await Promise.all(posiciones.map(async (p) => {
            try {
                const precio = Number((await yahooFinanceService.getAssetPrice(p.ticker))?.currentPrice);
                if (Number.isFinite(precio) && precio > 0) return p.cantidad * precio;
            } catch (_) { /* sin precio: a coste */ }
            return p.coste_total;
        }));
        return valores.reduce((s, v) => s + v, 0);
    }

    // ── Resumen global ─────────────────────────────────────────────────

    /**
     * Totales de la cartera (GET /bolsa/resumen). total_invertido es el coste
     * de las posiciones abiertas; capital_total_desplegado, todo lo comprado.
     * @returns {Promise<{posiciones:Array, total_invertido:number, total_dividendos:number,
     *   total_comisiones:number, ganancia_realizada:number, capital_total_desplegado:number,
     *   num_operaciones:number, num_posiciones:number}>}
     */
    async getResumen() {
        const { map, posicionesAbiertas } = await this._replayOperaciones();

        const totalInvertido    = posicionesAbiertas.reduce((s, p) => s + p.coste_total, 0);
        const [divTotalRow]     = await dbAll(db, `SELECT SUM(importe_bruto - retencion) AS neto FROM dividendos`);
        const totalDividendos   = divTotalRow?.neto || 0;
        const totalGananciaReal = Object.values(map).reduce((s, p) => s + p.ganancia_realizada, 0);

        const [capitalRow]     = await dbAll(db, `
            SELECT SUM(cantidad * precio_unitario + comision) AS total
            FROM operaciones_bolsa WHERE tipo = 'compra'
        `);
        const capitalTotalDesplegado = capitalRow?.total || 0;

        const [totalComisiones] = await dbAll(db, `SELECT SUM(comision) AS total FROM operaciones_bolsa`);
        const [numOperaciones]  = await dbAll(db, `SELECT COUNT(*) AS total FROM operaciones_bolsa`);

        return {
            posiciones:               posicionesAbiertas,
            total_invertido:          Math.round(totalInvertido         * 100) / 100,
            total_dividendos:         Math.round(totalDividendos        * 100) / 100,
            total_comisiones:         Math.round((totalComisiones?.total || 0) * 100) / 100,
            ganancia_realizada:       Math.round(totalGananciaReal      * 100) / 100,
            capital_total_desplegado: Math.round(capitalTotalDesplegado * 100) / 100,
            num_operaciones:          numOperaciones?.total || 0,
            num_posiciones:           posicionesAbiertas.length
        };
    }
    // ── Estadísticas de operaciones ────────────────────────────────────

    /**
     * Ranking de operaciones de venta: top/bottom por % y por €,
     * más tickers ordenados por actividad y volumen.
     */
    async getEstadisticasOperaciones() {
        const operaciones = await dbAll(db, `
            SELECT id, ticker, empresa, tipo, fecha, cantidad, precio_unitario, comision
            FROM operaciones_bolsa ORDER BY ticker, fecha ASC, id ASC
        `);

        // Por ticker: coste ponderado y métricas de actividad
        const map = {};
        // Array de cada venta con su P&L calculado con FIFO de coste ponderado
        const ventas = [];

        for (const op of operaciones) {
            if (!map[op.ticker]) {
                map[op.ticker] = { ticker: op.ticker, empresa: op.empresa || op.ticker, cantidad: 0, base_coste: 0, num_ops: 0, vol_eur: 0 };
            }
            const pos = map[op.ticker];
            if (op.empresa) pos.empresa = op.empresa;
            pos.num_ops++;
            pos.vol_eur += op.cantidad * op.precio_unitario;

            if (op.tipo === 'compra') {
                pos.base_coste += op.cantidad * op.precio_unitario + (op.comision || 0);
                pos.cantidad   += op.cantidad;
            } else {
                if (pos.cantidad > 0) {
                    const costePorAccion = pos.base_coste / pos.cantidad;
                    const costeBase      = op.cantidad * costePorAccion;
                    const ingreso        = op.cantidad * op.precio_unitario - (op.comision || 0);
                    const ganancia_eur   = ingreso - costeBase;
                    const ganancia_pct   = costeBase > 0 ? (ganancia_eur / costeBase) * 100 : 0;
                    ventas.push({
                        ticker:       op.ticker,
                        empresa:      pos.empresa,
                        fecha:        op.fecha,
                        cantidad:     parseFloat(op.cantidad.toFixed(6)),
                        precio_venta: parseFloat(op.precio_unitario.toFixed(4)),
                        precio_coste: parseFloat(costePorAccion.toFixed(4)),
                        ganancia_eur: parseFloat(ganancia_eur.toFixed(2)),
                        ganancia_pct: parseFloat(ganancia_pct.toFixed(2))
                    });
                    pos.base_coste -= costeBase;
                }
                pos.cantidad -= op.cantidad;
                if (pos.cantidad < 0.0001) { pos.cantidad = 0; pos.base_coste = 0; }
            }
        }

        const N = 5;
        const byPct = [...ventas].sort((a, b) => b.ganancia_pct - a.ganancia_pct);
        const byEur = [...ventas].sort((a, b) => b.ganancia_eur - a.ganancia_eur);

        const tickerStats = Object.values(map)
            .map(t => ({ ticker: t.ticker, empresa: t.empresa, num_ops: t.num_ops, vol_eur: parseFloat(t.vol_eur.toFixed(2)) }))
            .sort((a, b) => b.num_ops - a.num_ops);

        const numCompras = operaciones.filter(o => o.tipo === 'compra').length;
        const numVentas  = operaciones.filter(o => o.tipo === 'venta').length;

        return {
            num_operaciones:      operaciones.length,
            num_compras:          numCompras,
            num_ventas:           numVentas,
            num_tickers:          Object.keys(map).length,
            num_ventas_con_pnl:   ventas.length,
            ganancia_total_ventas: parseFloat(ventas.reduce((s, v) => s + v.ganancia_eur, 0).toFixed(2)),
            top_pct:    byPct.slice(0, N),
            bottom_pct: byPct.slice(-N).reverse(),
            top_eur:    byEur.slice(0, N),
            bottom_eur: byEur.slice(-N).reverse(),
            mas_movidos: tickerStats.slice(0, 10)
        };
    }

    // ── Histórico de precios (ticker_history) ──────────────────────────

    /**
     * Upsert a batch of {date, price} rows for a ticker.
     * Called after fetching historical data from Yahoo Finance / stooq.
     */
    async cacheTickerHistory(ticker, rows) {
        const norm = String(ticker || '').trim().toUpperCase();
        if (!norm || !Array.isArray(rows) || rows.length === 0) return;
        const validRows = rows.filter(row => row.date && row.price != null);
        if (validRows.length === 0) return;

        // Envolver en una única transacción: evita cientos de commits individuales
        // (uno por fila) en el camino síncrono que el usuario está esperando.
        await withTransaction(async (conn) => {
            for (const row of validRows) {
                await dbRun(conn,
                    `INSERT OR REPLACE INTO ticker_history (ticker, fecha, precio_cierre, updated_at)
                     VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
                    [norm, row.date, parseFloat(row.price)]
                );
            }
        });
    }

    /**
     * Descarga de Yahoo/stooq y guarda el histórico de un ticker si falta o no llega a hoy
     * (2 años la primera vez; 3 meses para ponerlo al día).
     */
    async refreshTickerHistory(ticker) {
        const norm = String(ticker || '').trim().toUpperCase();
        if (!norm) return;
        const lastDate = await this.getTickerLastDate(norm);
        const today = fechaLocal();
        if (lastDate && lastDate >= today) return;
        const result = await yahooFinanceService.getHistoricalData(norm, lastDate ? '3mo' : '2y');
        if (result?.data?.length) await this.cacheTickerHistory(norm, result.data);
    }

    /**
     * Histórico guardado de un ticker, refrescándolo antes si hace falta.
     * Si la descarga falla se devuelve lo que haya en la BD.
     */
    async getTickerHistory(ticker) {
        const norm = String(ticker || '').trim().toUpperCase();
        try { await this.refreshTickerHistory(norm); } catch (_) { /* sin red: se sirve la caché */ }
        return { ticker: norm, data: await this.getTickerHistoryFromDb(norm) };
    }

    /**
     * Save a single current price point for today.
     */
    async cacheTodayPrice(ticker, price) {
        const norm = String(ticker || '').trim().toUpperCase();
        if (!norm || price == null) return;
        const today = fechaLocal();
        await dbRun(db,
            `INSERT OR REPLACE INTO ticker_history (ticker, fecha, precio_cierre, updated_at)
             VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
            [norm, today, parseFloat(price)]
        );
    }

    /**
     * Get all cached history for a ticker, ordered by date ascending.
     */
    async getTickerHistoryFromDb(ticker) {
        const norm = String(ticker || '').trim().toUpperCase();
        return await dbAll(db,
            `SELECT fecha, precio_cierre FROM ticker_history WHERE ticker = ? ORDER BY fecha ASC`,
            [norm]
        );
    }

    /**
     * Get the most recent date stored for a ticker (or null if none).
     */
    async getTickerLastDate(ticker) {
        const norm = String(ticker || '').trim().toUpperCase();
        const row = await dbGet(db,
            `SELECT MAX(fecha) AS last_date FROM ticker_history WHERE ticker = ?`,
            [norm]
        );
        return row?.last_date || null;
    }

    // ── Dividendos automáticos ─────────────────────────────────────────

    /**
     * Returns how many shares of a ticker the user held at a given date.
     * Uses FIFO: sum of compras - ventas up to and including that date.
     */
    async getSharesHeldAtDate(ticker, date) {
        const norm = String(ticker || '').trim().toUpperCase();
        const row = await dbGet(db,
            `SELECT SUM(CASE WHEN tipo='compra' THEN cantidad ELSE -cantidad END) AS held
             FROM operaciones_bolsa WHERE ticker = ? AND fecha <= ?`,
            [norm, date]
        );
        const held = Number(row?.held || 0);
        return held > 0.0001 ? held : 0;
    }

    /**
     * Igual que getSharesHeldAtDate pero calculado en memoria a partir de una lista
     * de operaciones ya cargada — evita una query SQL por evento de dividendo.
     */
    static _sharesHeldFromOps(ops, date) {
        let held = 0;
        for (const op of ops) {
            if (op.fecha > date) continue;
            held += op.tipo === 'compra' ? parseFloat(op.cantidad) : -parseFloat(op.cantidad);
        }
        return held > 0.0001 ? held : 0;
    }

    /**
     * Sync dividends from Yahoo Finance for ALL tickers that ever had a compra.
     * Re-calculates shares held at each ex-dividend date and upserts existing auto
     * records (so changing operations retroactively updates dividend amounts).
     * Deletes auto records where shares held was 0.
     * Returns { stats, totalAdded, totalUpdated }.
     */
    async syncDividendosAuto(yahooFinanceService) {
        // Include ALL tickers that ever had a compra, not just open positions
        const allTickers = await dbAll(db,
            `SELECT DISTINCT ticker FROM operaciones_bolsa WHERE tipo = 'compra'`
        );
        const stats = [];
        let totalAdded = 0, totalUpdated = 0;
        // Ticker de Yahoo → primer ticker de la app que lo usó en esta sincronización.
        // Los alias (p. ej. AAA y AAA.DE) suman sus acciones a la fila de ese ticker.
        const tickerPrincipal = new Map();
        // Filas "ticker|fecha" escritas en esta sincronización (base para sumar alias).
        const escritasEnEsteSync = new Set();

        for (const { ticker } of allTickers) {
            // Todas las operaciones de este ticker en una única consulta — se reutiliza
            // para first-buy date, empresa y el cálculo de acciones en tenencia por evento
            // (antes: 1 query extra por evento de dividendo vía getSharesHeldAtDate).
            const tickerOps = await dbAll(db,
                `SELECT fecha, tipo, cantidad, empresa FROM operaciones_bolsa WHERE ticker = ? ORDER BY fecha ASC`,
                [ticker]
            );

            const compras = tickerOps.filter(o => o.tipo === 'compra');
            const since = compras.length > 0 ? new Date(compras[0].fecha) : new Date('2000-01-01');

            const latestConEmpresa = [...tickerOps].reverse().find(o => o.empresa);
            const empresa = latestConEmpresa?.empresa || ticker;

            let result;
            try {
                result = await yahooFinanceService.getDividendEvents(ticker, since);
            } catch (_) {
                stats.push({ ticker, added: 0, updated: 0, skipped: 0, error: 'fetch_failed' });
                continue;
            }
            const events         = result.events || [];
            const resolvedTicker = (result.resolvedTicker || ticker).toUpperCase();

            if (!tickerPrincipal.has(resolvedTicker)) tickerPrincipal.set(resolvedTicker, ticker);
            const principal = tickerPrincipal.get(resolvedTicker);

            let added = 0, updated = 0, skipped = 0;
            for (const ev of events) {
                const sharesHeld = BolsaService._sharesHeldFromOps(tickerOps, ev.date);
                if (sharesHeld <= 0) { skipped++; continue; }

                const importeBruto = parseFloat((ev.dividendPerShare * sharesHeld).toFixed(2));

                // BUG-21: un alias suma a la fila del ticker principal (no a cualquier
                // dividendo de esa fecha) y solo si esta misma sincronización la acaba
                // de escribir; si no, cada sincronización volvería a sumar.
                if (principal !== ticker && escritasEnEsteSync.has(`${principal}|${ev.date}`)) {
                    await dbRun(db,
                        `UPDATE dividendos SET importe_bruto = importe_bruto + ? WHERE ticker = ? AND fecha = ? AND source = 'auto'`,
                        [importeBruto, principal, ev.date]
                    );
                    updated++;
                    continue;
                }

                // Check existence before UPSERT to correctly track add vs update
                const prevRow = await dbGet(db,
                    `SELECT id FROM dividendos WHERE ticker = ? AND fecha = ?`,
                    [ticker, ev.date]
                );
                // UPSERT: insert or update existing row for the same (ticker, fecha)
                await dbRun(db,
                    `INSERT INTO dividendos (ticker, empresa, fecha, importe_bruto, retencion, notas, source, importe_por_accion)
                     VALUES (?, ?, ?, ?, 0, 'Auto-sincronizado', 'auto', ?)
                     ON CONFLICT(ticker, fecha) DO UPDATE SET
                         importe_bruto       = excluded.importe_bruto,
                         empresa             = excluded.empresa,
                         notas               = excluded.notas,
                         source              = excluded.source,
                         importe_por_accion  = excluded.importe_por_accion`,
                    [ticker, empresa, ev.date, importeBruto, ev.dividendPerShare]
                );
                escritasEnEsteSync.add(`${ticker}|${ev.date}`);
                if (prevRow) updated++; else added++;
            }
            stats.push({ ticker, added, updated, skipped });
            totalAdded   += added;
            totalUpdated += updated;
        }
        return { stats, totalAdded, totalUpdated };
    }

    // ── Cuenta Remunerada — saldo diario vinculado a bolsa ─────────────

    /**
     * Delegado a CuentaRemuneradaService.getSaldoDiario().
     * Mantenido por compatibilidad con código existente.
     */
    /** @param {number|string} retencionDivPct 0-100; llega de la query o del IPC */
    async getSaldoDiarioCR(retencionDivPct = 0) {
        const pct = Math.max(0, Math.min(100, parseFloat(retencionDivPct) || 0));
        return new CuentaRemuneradaService().getSaldoDiario(pct);
    }
}

module.exports = BolsaService;
