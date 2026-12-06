/**
 * Importación bancaria: paso de categorías y guardado en la base de datos
 * (ARQ-09, antes dentro de importacion.core.js).
 *
 * Cada concepto (normalizado) lleva una categoría. Con todas elegidas, los
 * movimientos de los conceptos marcados van a /import/gasto_real y
 * /import/ingreso_real.
 *
 * Las funciones reciben el estado de la importación en cada llamada:
 * importacion.core.js lo cambia por otro objeto al reiniciar (BUG-04).
 */
(function (global) {
    if (global.ImportacionCategorias) return;

    const textoConcepto = d => d.concepto || traducir('importacion.sinConcepto', 'Sin concepto');
    const claveConcepto = d => global.TabTextUtils.normalizarTexto(textoConcepto(d)) || 'sin-concepto';

    /** Movimientos de los conceptos marcados en el paso anterior (todos si no se marcó ninguno). */
    function movimientosAImportar(estado) {
        const marcados = estado.conceptosSeleccionados || [];
        return marcados.length
            ? estado.datosMapados.filter(d => marcados.includes(textoConcepto(d)))
            : estado.datosMapados;
    }

    /** ¿Tiene ya categoría cada concepto que se va a importar? */
    function tieneTodas(estado) {
        const claves = new Set(movimientosAImportar(estado).map(claveConcepto));
        const elegidas = estado.categoriasPorConcepto || {};
        return claves.size > 0 && [...claves].every(k => Number.isInteger(Number(elegidas[k])) && Number(elegidas[k]) > 0);
    }

    /** Anota en el estado la categoría de un desplegable de la tabla (o la quita si está vacío). */
    function anotar(estado, select) {
        const clave = select.dataset.concepto;
        if (!clave) return;
        if (!estado.categoriasPorConcepto || typeof estado.categoriasPorConcepto !== 'object') {
            estado.categoriasPorConcepto = {};
        }
        if (select.value) estado.categoriasPorConcepto[clave] = parseInt(select.value, 10);
        else delete estado.categoriasPorConcepto[clave];
    }

    /** Pasa al estado lo elegido en la tabla (borrador al salir de la pestaña). */
    function capturarEnEstado(estado) {
        document.querySelectorAll('.categoria-select').forEach(select => anotar(estado, select));
    }

    /** { categorias: { clave: id }, sinElegir: [clave] } según los desplegables de la tabla. */
    function leerTabla() {
        const categorias = {};
        const sinElegir = [];
        document.querySelectorAll('.categoria-select').forEach((select) => {
            if (select.value) categorias[select.dataset.concepto] = parseInt(select.value, 10);
            else sinElegir.push(select.dataset.concepto);
        });
        return { categorias, sinElegir };
    }

    async function cargarCategorias() {
        const service = global.TabCategoryService;
        return (service && typeof service.fetchCategorias === 'function')
            ? service.fetchCategorias()
            : fetch('/categorias').then(r => r.json());
    }

    function rellenarSelectMasivo(categorias) {
        const select = document.getElementById('categoriaMasivaSelect');
        if (!select) return;
        select.innerHTML = `<option value="">${traducir('importacion.opcionSelecciona', '-- Selecciona --')}</option>`;
        const tipos = [
            [categorias.gastos, traducir('dashboard.gastos', 'Gastos')],
            [categorias.ingresos, traducir('dashboard.ingresos', 'Ingresos')]
        ];
        for (const [lista, tipo] of tipos) {
            (Array.isArray(lista) ? lista : []).forEach((cat) => {
                const option = document.createElement('option');
                option.value = String(cat.id);
                option.textContent = `[${tipo}] ${cat.nombre}`;
                select.appendChild(option);
            });
        }
    }

    /** Un concepto por fila con su total, su tipo y la categoría guardada, única o sugerida. */
    function agruparPorConcepto(estado) {
        const conceptos = {};
        estado.metaConceptosCategorias = {};
        movimientosAImportar(estado).forEach((d) => {
            const clave = claveConcepto(d);
            if (!conceptos[clave]) conceptos[clave] = { concepto: textoConcepto(d), tipo: d.tipo, montoTotal: 0 };
            conceptos[clave].montoTotal += d.importe || 0;
            estado.metaConceptosCategorias[clave] = { tipo: d.tipo, concepto: textoConcepto(d) };
        });
        return conceptos;
    }

    function crearFila(clave, datos, { estado, categorias, revision, mapaGuardados }) {
        const tr = document.createElement('tr');
        const esIngreso = datos.tipo === 'ingreso';

        const tdTipo = document.createElement('td');
        const etiqueta = esIngreso ? traducir('dashboard.ingresos', 'Ingresos') : traducir('dashboard.gastos', 'Gastos');
        tdTipo.innerHTML = `<span class="badge badge-${datos.tipo}">${esIngreso ? '📈' : '📉'} ${etiqueta}</span>`;

        const tdConcepto = document.createElement('td');
        tdConcepto.textContent = datos.concepto;

        const tdCantidad = document.createElement('td');
        tdCantidad.textContent = global.formatCurrency(datos.montoTotal);

        const tdCategoria = document.createElement('td');
        const select = document.createElement('select');
        select.className = 'mapeo-select categoria-select';
        select.dataset.concepto = clave;
        select.add(new Option(traducir('importacion.opcionSelecciona', '-- Selecciona --'), ''));

        const lista = esIngreso ? categorias.ingresos : categorias.gastos;
        if (Array.isArray(lista)) {
            lista.forEach(cat => select.add(new Option(cat.nombre, cat.id)));

            const sugerencia = global.ImportacionCategoriaUtils.resolverCategoriaSugerida(
                datos.concepto, datos.tipo, lista, revision, esIngreso ? mapaGuardados.ingresos : mapaGuardados.gastos
            );
            const guardada = estado.categoriasPorConcepto?.[clave];
            if (guardada && Array.from(select.options).some(opt => opt.value === String(guardada))) {
                select.value = String(guardada);
            } else if (select.options.length === 2) {
                select.value = select.options[1].value; // una sola categoría posible
            } else if (sugerencia.categoriaId) {
                select.value = sugerencia.categoriaId;
            }

            if (select.value) {
                const origen = select.options.length === 2 ? 'categoria_unica' : (sugerencia?.origen || 'manual');
                console.debug(`🧠 Categoría sugerida para "${datos.concepto}" por ${origen}`);
            }
        }
        tdCategoria.appendChild(select);

        tr.append(tdTipo, tdConcepto, tdCantidad, tdCategoria);
        return tr;
    }

    /**
     * Pinta la tabla de categorías por concepto. Devuelve false si la tabla no
     * está en la página. La revisión es lo que el usuario eligió en otras
     * importaciones (ImportacionPersistencia.obtenerRevision()).
     */
    async function pintarTabla(estado, revision) {
        const categorias = await cargarCategorias();
        const dashboardData = await global.DashboardStore.obtener().catch(() => null);
        const utils = global.ImportacionCategoriaUtils;
        const mapaGuardados = {
            gastos: utils.crearMapaConceptosGuardados(dashboardData, 'gasto'),
            ingresos: utils.crearMapaConceptosGuardados(dashboardData, 'ingreso')
        };

        rellenarSelectMasivo(categorias);

        const cuerpo = document.getElementById('tablaCategoriasBodies');
        if (!cuerpo) {
            console.error('❌ Tabla de categorías no encontrada');
            return false;
        }
        cuerpo.innerHTML = '';
        const conceptos = agruparPorConcepto(estado);
        Object.entries(conceptos).forEach(([clave, datos]) => {
            cuerpo.appendChild(crearFila(clave, datos, { estado, categorias, revision, mapaGuardados }));
        });
        console.debug('✅ Selección de categorías mostrada:', Object.keys(conceptos).length, 'conceptos únicos');
        return true;
    }

    /** Pone la categoría del desplegable masivo en cada concepto que la admite. */
    function aplicarMasiva({ showAlert }) {
        const masivo = document.getElementById('categoriaMasivaSelect');
        if (!masivo || !masivo.value) {
            showAlert('Selecciona una categoria masiva antes de aplicar', 'warning');
            return;
        }

        let aplicados = 0;
        document.querySelectorAll('.categoria-select').forEach((select) => {
            if (Array.from(select.options).some(opt => opt.value === masivo.value)) {
                select.value = masivo.value;
                aplicados += 1;
            }
        });

        if (aplicados === 0) {
            showAlert('La categoria seleccionada no aplica a los conceptos visibles', 'warning');
            return;
        }
        if (typeof global.notifyInfo === 'function') global.notifyInfo(`Categoria aplicada en ${aplicados} conceptos`);
    }

    function plural(n, palabra) {
        return `${palabra}${n > 1 ? 's' : ''}`;
    }

    /** Envía los movimientos a /import/*_real y avisa del resultado. */
    async function guardarEnBaseDatos(estado, { showAlert, persistencia }) {
        if (!estado.datosMapados || estado.datosMapados.length === 0) {
            showAlert('No hay datos mapeados para guardar', 'warning');
            return;
        }

        // Lo elegido en la tabla o, si no está en pantalla, lo guardado en el estado
        let { categorias, sinElegir } = leerTabla();
        if (!Object.keys(categorias).length && estado.categoriasPorConcepto) {
            categorias = { ...estado.categoriasPorConcepto };
            sinElegir = [...new Set(movimientosAImportar(estado).map(claveConcepto))].filter(k => !categorias[k]);
        }
        if (sinElegir.length > 0) {
            showAlert('Por favor selecciona categoría para todos los conceptos', 'warning');
            return;
        }

        persistencia.recordarCategorias(categorias, estado.metaConceptosCategorias);

        const archivoOrigen = estado.nombreArchivoOrigen
            || estado.archivoActual?.name
            || estado.archivoId
            || 'importacion_bancaria';
        const fechaLocalISO = global.DashboardCoreUtils.formatearFechaInput;
        const porTipo = { gasto: [], ingreso: [] };

        movimientosAImportar(estado).forEach((d) => {
            const categoriaId = categorias[claveConcepto(d)];
            if (!categoriaId) {
                console.warn(`⚠️ No hay categoría para concepto: ${textoConcepto(d)}`);
                return;
            }
            porTipo[d.tipo]?.push({
                fecha: fechaLocalISO(d.fecha || new Date()),
                descripcion: d.concepto,
                monto: d.importe,
                categoria_id: categoriaId,
                archivo_origen: archivoOrigen
            });
        });

        const enviados = porTipo.gasto.length + porTipo.ingreso.length;
        console.debug(`📊 Guardando ${porTipo.gasto.length} gastos y ${porTipo.ingreso.length} ingresos`);

        try {
            const respuestas = await Promise.all(Object.entries(porTipo)
                .filter(([, datos]) => datos.length > 0)
                .map(([tipo, datos]) => fetch(`/import/${tipo}_real`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ datos })
                })));

            let exitosos = 0;
            let fallidos = 0;
            let duplicados = 0;
            let mensajeError = '';
            for (const res of respuestas) {
                const data = await res.json();
                if (data.success) {
                    exitosos += data.exitosos || 0;
                    fallidos += data.fallidos || 0;
                    duplicados += (data.duplicados || []).length;
                } else {
                    mensajeError = data.error || 'Error desconocido';
                    fallidos += enviados;
                }
            }

            const total = exitosos + fallidos + duplicados;
            let mensaje = `Guardados: ${exitosos}/${total} registros`;
            if (duplicados > 0) mensaje += ` · ${duplicados} ${plural(duplicados, 'duplicado')} ${plural(duplicados, 'omitido')}`;

            if (fallidos > 0) {
                showAlert(`${mensaje}\nFallidos: ${fallidos}\n${mensajeError}`, 'warning');
            } else {
                if (duplicados > 0 && typeof global.notifyInfo === 'function') {
                    global.notifyInfo(`⚠️ ${duplicados} ${plural(duplicados, 'movimiento')} ${plural(duplicados, 'duplicado')} ${plural(duplicados, 'detectado')} y ${plural(duplicados, 'omitido')}`);
                }
                showAlert(mensaje, 'success');
            }
            console.debug(`✅ Importación completada: ${exitosos} exitosos, ${fallidos} fallidos`);

            if (typeof global.cargarResumenPeriodos === 'function') global.cargarResumenPeriodos();
        } catch (error) {
            console.error('❌ Error guardando en BD:', error);
            showAlert(`${error.message || error}`, 'error');
        }
    }

    global.ImportacionCategorias = {
        tieneTodas,
        anotar,
        capturarEnEstado,
        leerTabla,
        pintarTabla,
        aplicarMasiva,
        guardarEnBaseDatos
    };
}(window));
