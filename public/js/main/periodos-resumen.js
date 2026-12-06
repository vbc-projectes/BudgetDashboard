// ===== MANEJO DE PERÍODOS Y RESUMEN =====
let periodoActual = '1mes';
let cargandoResumen = false;
// CAL-08: tras un fallo se reintenta con espera creciente (5 s, 10 s, 20 s) y
// luego se para; el refresco periódico o el botón ⟳ vuelven a empezar.
const RESUMEN_REINTENTO_BASE_MS = 5000;
const RESUMEN_REINTENTOS_MAX = 3;
const RESUMEN_REFRESCO_MS = 5 * 60 * 1000;
let reintentosResumen = 0;
let _actualizarResumenController = null; // AbortController for inner detail fetches

async function cargarResumenPeriodos() {
    if (switchingUser || !activeUser) return;
    if (cargandoResumen) return; // Evitar solicitudes múltiples simultáneas
    cargandoResumen = true;

    try {
            async function actualizarResumen(periodo) {
            // Cancel any in-flight detail fetches from a previous period/user
            if (_actualizarResumenController) {
                _actualizarResumenController.abort();
            }
            _actualizarResumenController = new AbortController();
            const signal = _actualizarResumenController.signal;

            // BUG-16: ingresos, gastos, ahorro e impuestos los pinta solo
            // renderInicioInsights (mismos meses naturales que el gráfico y los
            // deltas). Antes también se pintaban aquí con /resumen-periodos, con
            // otra definición de periodo, y la cifra cambiaba al terminar la otra.
                const hucha = document.getElementById('total-hucha');

            // Etiqueta de período en las notas (los deltas se añaden luego en renderInicioDeltas)
            const periodLabel = getPeriodLabel(periodo);
            ['inicio-note-saldo', 'inicio-note-ingresos', 'inicio-note-gastos', 'inicio-note-taxes'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.textContent = periodLabel;
            });

                // Obtener total hucha
                if (hucha) {
                    try {
                        const retencionPct = getRetencionDividendosPct();
                        // Solo proyectar CR a fecha futura en períodos futuros.
                        // Para período actual/pasados usar hoy (coherente con pestaña Hucha).
                        const isFuturePeriodo = ['proximo1mes', 'proximos3meses', 'proximos6meses'].includes(periodo);
                        const { hasta: hastaRef } = getInicioDateRange(periodo);
                        // ARQ-06/07: total y saldos de sub-huchas, calculados en el servidor
                        const params = new URLSearchParams({ mes: getReferenceMonthForPeriod(periodo), retencionDivPct: String(retencionPct) });
                        if (isFuturePeriodo && hastaRef) params.set('fecha', hastaRef);
                        const res = await fetch(`/hucha/resumen?${params}`, { signal });
                        if (!res.ok) throw new Error(`HTTP ${res.status}`);
                        const resumen = await res.json();

                        hucha.textContent = formatearEuro(resumen.total);

                        // Sub-huchas: cada una con su nombre y su saldo
                        const subHuchasListEl = document.getElementById('sub-huchas-list');
                        if (subHuchasListEl) {
                            subHuchasListEl.innerHTML = '';
                            for (const sh of resumen.sub_huchas || []) {
                                const row = document.createElement('div');
                                row.className = 'inicio-sub-hucha-row';
                                const nameSpan = document.createElement('span');
                                nameSpan.className = 'inicio-sub-hucha-name';
                                nameSpan.textContent = sh.nombre;
                                const amountSpan = document.createElement('span');
                                amountSpan.className = 'inicio-sub-hucha-amount';
                                amountSpan.textContent = formatearEuro(sh.saldo);
                                row.appendChild(nameSpan);
                                row.appendChild(amountSpan);
                                subHuchasListEl.appendChild(row);
                            }
                        }
                    } catch {
                        hucha.textContent = formatearEuro(0);
                        const subHuchasListEl = document.getElementById('sub-huchas-list');
                        if (subHuchasListEl) subHuchasListEl.innerHTML = '';
                    }
                }
                
                // Calcular rendimiento del portfolio (con caché de 20 minutos)
                const portfolio = document.getElementById('portfolio-rendimiento');
                const portfolioTotalValue = document.getElementById('portfolio-valor-total');
                if (portfolio) {
                    const portfolioTotalLabel = traducir('resumen.portfolioValorTotal', 'Valor total');

                    // signo: el rendimiento (verde si ≥ 0, rojo si < 0) o null si no hay cartera
                    const updatePortfolioCard = (textContent, signo = null, totalValue = 0) => {
                        portfolio.textContent = textContent;
                        if (signo === null) portfolio.classList.remove('text-green', 'text-red');
                        else window.UI.marcarSigno(portfolio, signo);
                        if (portfolioTotalValue) {
                            portfolioTotalValue.textContent = `${portfolioTotalLabel}: ${formatearEuro(totalValue)}`;
                        }
                    };

                    const now = Date.now();
                    const portfolioCacheKey = `${activeUser || 'anon'}`;
                    if (portfolioResultCache && portfolioResultCache.key === portfolioCacheKey && (now - portfolioResultCache.timestamp) < PORTFOLIO_CACHE_TTL) {
                        updatePortfolioCard(
                            portfolioResultCache.textContent,
                            portfolioResultCache.signo,
                            Number(portfolioResultCache.totalValue) || 0
                        );
                    } else {
                        try {
                            const [posiciones, resResumen] = await Promise.all([
                                window.PosicionesStore.obtener().catch(() => []),
                                fetch('/bolsa/resumen')
                            ]);
                            const resumen = resResumen.ok ? await resResumen.json() : {};

                            if (!posiciones.length && !resumen.ganancia_realizada && !resumen.total_dividendos) {
                                portfolioResultCache = { key: portfolioCacheKey, textContent: '€0 (0%)', signo: null, totalValue: 0, timestamp: now };
                                updatePortfolioCard('€0 (0%)', null, 0);
                            } else {
                                // Calcular valor actual de posiciones abiertas
                                const totalValor = await valorMercadoPosiciones(posiciones);

                                const invested = Number(resumen.total_invertido) || 0;

                                // P&L latente: valor de mercado actual vs coste de posiciones abiertas
                                const pnlLatente = totalValor - invested;
                                const rendTotal  = pnlLatente;
                                const rentPct    = invested > 0 ? (pnlLatente / invested) * 100 : 0;

                                const sign = rendTotal >= 0 ? '+' : '';
                                const textContent = `${sign}${formatearEuro(rendTotal)} (${(rentPct >= 0 ? '+' : '')}${rentPct.toFixed(2)}%)`;
                                portfolioResultCache = { key: portfolioCacheKey, textContent, signo: rendTotal, totalValue: totalValor, timestamp: now };
                                updatePortfolioCard(textContent, rendTotal, totalValor);
                            }
                        } catch (e) {
                            console.error('Error calculando rendimiento del portfolio:', e);
                            updatePortfolioCard('€0 (0%)', null, 0);
                        }
                    }
                }
        }
        
        // Botones de período (solo agregar listeners si no existen)
        const btnsPeriodo = document.querySelectorAll('.btn-periodo');
        if (btnsPeriodo.length > 0 && !btnsPeriodo[0].dataset.listenerAdded) {
            btnsPeriodo.forEach(btn => {
                btn.addEventListener('click', () => {
                    btnsPeriodo.forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');
                    periodoActual = btn.dataset.periodo;
                    actualizarResumen(periodoActual);
                    renderInicioInsights();
                    console.debug(`📊 Período actualizado a: ${periodoActual}`);
                });
                btn.dataset.listenerAdded = 'true';
            });
        }

        // Sincronizar estado visual del botón activo con el período persistido
        if (btnsPeriodo.length > 0) {
            let btnActivo = document.querySelector(`.btn-periodo[data-periodo="${periodoActual}"]`);
            if (!btnActivo) {
                btnActivo = btnsPeriodo[0];
                periodoActual = btnActivo.dataset.periodo || '1mes';
            }
            btnsPeriodo.forEach(b => b.classList.remove('active'));
            btnActivo.classList.add('active');
        }

        // Botón de refresh
        const btnRefresh = document.getElementById('btn-refresh-resumen');
        if (btnRefresh && !btnRefresh.dataset.listenerAdded) {
            btnRefresh.addEventListener('click', async () => {
                btnRefresh.classList.add('spinning');
                portfolioResultCache = null; // invalidar caché al refrescar manualmente
                const periodoGuardado = periodoActual;
                await cargarResumenPeriodos();
                // Asegurar que el botón activo y el período actual coincidan
                const btnActivo = document.querySelector(`[data-periodo="${periodoGuardado}"]`);
                if (btnActivo) {
                    document.querySelectorAll('.btn-periodo').forEach(b => b.classList.remove('active'));
                    btnActivo.classList.add('active');
                    periodoActual = periodoGuardado;
                    actualizarResumen(periodoGuardado);
                } else {
                    // Si no encuentra el botón, actualiza con el período actual guardado
                    actualizarResumen(periodoGuardado);
                }
                renderInicioInsights();
                setTimeout(() => btnRefresh.classList.remove('spinning'), 600);
            });
            btnRefresh.dataset.listenerAdded = 'true';
        }

        // Cargar con el período sincronizado
        actualizarResumen(periodoActual);
        renderInicioInsights();
        console.debug('✅ Resumen de períodos cargado con período:', periodoActual);
        reintentosResumen = 0;

    } catch (error) {

        if (error && error.name === 'AbortError') return; // cancelled — do not show error
        console.error('❌ Error cargando resumen de períodos:', error);

        // Notify the user that data could not be loaded
        const reintentar = reintentosResumen < RESUMEN_REINTENTOS_MAX;
        const esperaMs = RESUMEN_REINTENTO_BASE_MS * 2 ** reintentosResumen;
        const banner = document.getElementById('resumen-error-banner');
        if (banner) {
            banner.textContent = reintentar
                ? `Error cargando datos. Reintentando en ${Math.round(esperaMs / 1000)} s…`
                : 'Error cargando datos.';
            banner.hidden = false;
            setTimeout(() => { banner.hidden = true; }, RESUMEN_REINTENTO_BASE_MS);
        }

        // Mostrar valores por defecto si hay error
        const ingresos = document.getElementById('total-ingresos');
        const gastos = document.getElementById('total-gastos');
        const saldo = document.getElementById('saldo');
        const taxes = document.getElementById('total-taxes');
        const hucha = document.getElementById('total-hucha');

        if (typeof formatearEuro !== 'function') {
            window.formatearEuro = function(monto) {
                if (monto === null || monto === undefined) return '€0,00';
                return '€' + parseFloat(monto).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            };
        }
        if (ingresos) ingresos.textContent = formatearEuro(0);
        if (gastos) gastos.textContent = formatearEuro(0);
        if (saldo) saldo.textContent = formatearEuro(0);
        if (taxes) taxes.textContent = formatearEuro(0);
        if (hucha) hucha.textContent = formatearEuro(0);
        const subHuchasListErr = document.getElementById('sub-huchas-list');
        if (subHuchasListErr) subHuchasListErr.innerHTML = '';

        if (reintentar) {
            reintentosResumen++;
            setTimeout(() => {
                cargandoResumen = false;
                cargarResumenPeriodos();
            }, esperaMs);
        } else {
            reintentosResumen = 0;
        }
    } finally {
        cargandoResumen = false;
    }
}

// Recargar resumen cada 5 minutos automáticamente
setInterval(() => {
    if (!cargandoResumen && document.getElementById('total-ingresos')) {
        cargarResumenPeriodos();
    }
}, RESUMEN_REFRESCO_MS);

