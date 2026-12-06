/**
 * Versión móvil (public/movil/): el mes en curso, alta rápida de gastos e
 * ingresos y los últimos movimientos.
 *
 * - Usa las rutas de siempre: /ahorros-mes(-real) para el resumen (la misma
 *   fuente que Inicio), /add/* y /delete/* para apuntar y borrar,
 *   /movimientos/recientes para la lista y /categorias.
 * - «Previsto» o «Real» arriba elige qué resumen se ve y con qué tipo empieza
 *   cada alta; en la hoja de alta se puede cambiar para ese apunte.
 * - Sin red: las altas esperan en ColaMovil (movil.cola.js) y lo último que se
 *   vio se guarda en el dispositivo para poder abrir la página sin conexión.
 * - El selector de perfiles y el PIN son los de la app (users-window.js).
 */
(function () {
    const $ = id => document.getElementById(id);
    const t = (clave, respaldo) => traducir('movil.' + clave, respaldo);
    const esc = s => window.TabTextUtils.escapeHtml(s);
    const { fechaLocal } = window.Fechas;

    const CATEGORIAS_VISIBLES = 8;
    const ESPERA_BORRADO_MS = 5000;
    const PREFERENCIA_CLASE = 'movil.clase'; // del dispositivo, no del usuario

    const estado = {
        clase: localStorage.getItem(PREFERENCIA_CLASE) === 'real' ? 'real' : 'previsto',
        categorias: { gastos: [], ingresos: [] },
        movimientos: [],
        uso: {},
        borrando: new Map(), // clave de fila → { temporizador, enviar }
        alta: null
    };

    // ---------- Datos (con copia en el dispositivo para abrir sin red) ----------

    function recordar(clave, valor) {
        UserStorage.set('movil.' + clave, JSON.stringify(valor));
    }

    function recuperar(clave) {
        try { return JSON.parse(UserStorage.get('movil.' + clave)); } catch (_) { return null; }
    }

    function marcarSinRed(sinRed) {
        $('movilSinRed').hidden = !sinRed;
    }

    /** GET con copia local: sin red devuelve lo último que se vio. */
    async function pedir(url, claveCopia) {
        let respuesta;
        try {
            respuesta = await fetch(url);
        } catch (err) {
            marcarSinRed(true);
            const copia = recuperar(claveCopia);
            if (copia === null) throw err;
            return copia;
        }
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        const datos = await respuesta.json();
        recordar(claveCopia, datos);
        return datos;
    }

    function mesActual() {
        const hoy = new Date();
        return {
            hoy,
            desde: fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 1)),
            hasta: fechaLocal(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0))
        };
    }

    const idioma = () => (window.gestorIdiomas && window.gestorIdiomas.getIdioma()) || 'es';

    // ---------- Resumen del mes ----------

    async function cargarResumen() {
        const { hoy, desde, hasta } = mesActual();
        const mes = new Intl.DateTimeFormat(idioma(), { month: 'long', year: 'numeric' }).format(hoy);
        $('movilMes').textContent = mes.charAt(0).toUpperCase() + mes.slice(1);

        const ruta = estado.clase === 'real' ? '/ahorros-mes-real' : '/ahorros-mes';
        const filas = await pedir(`${ruta}?desde=${desde}&hasta=${hasta}`, 'resumen.' + estado.clase);
        const m = (Array.isArray(filas) && filas[0]) || {};
        $('movilIngresado').textContent = formatCurrency(m.ingresos_netos);
        $('movilGastado').textContent = formatCurrency((m.total_gastos || 0) + (m.impuesto_otros || 0));
        $('movilAhorro').textContent = formatCurrency(m.ahorros);
        UI.marcarSigno($('movilAhorro'), m.ahorros || 0);
    }

    function marcarVista() {
        marcar($('movilVista'), estado.clase);
    }

    // ---------- Últimos movimientos ----------

    async function cargarCategorias() {
        estado.categorias = await pedir('/categorias', 'categorias');
    }

    async function cargarMovimientos() {
        const datos = await pedir('/movimientos/recientes?limite=15', 'recientes');
        estado.movimientos = datos.movimientos || [];
        estado.uso = datos.uso || {};
        pintarLista();
    }

    function nombreCategoria(id) {
        const todas = [...(estado.categorias.gastos || []), ...(estado.categorias.ingresos || [])];
        return (todas.find(c => c.id === Number(id)) || {}).nombre || '';
    }

    /** Las altas que esperan a la red, como movimientos (las más nuevas primero). */
    function movimientosPendientes() {
        return ColaMovil.pendientes().reverse().map((p) => {
            const origen = p.url.replace('/add/', '');
            return {
                pendiente: p.id,
                origen,
                tipo: origen.startsWith('ingreso') ? 'ingreso' : 'gasto',
                clase: origen.endsWith('_real') ? 'real' : 'previsto',
                fecha: p.cuerpo.fecha,
                descripcion: p.cuerpo.descripcion,
                monto: p.cuerpo.monto,
                categoria: nombreCategoria(p.cuerpo.categoria_id)
            };
        });
    }

    const claveFila = m => m.pendiente ? `p:${m.pendiente}` : `${m.origen}:${m.id}`;

    function fechaCorta(fecha) {
        const hoy = fechaLocal();
        const ayer = fechaLocal(new Date(Date.now() - 864e5));
        if (fecha === hoy) return t('hoy', 'Hoy');
        if (fecha === ayer) return t('ayer', 'Ayer');
        const [a, m, d] = String(fecha).split('-').map(Number);
        return new Intl.DateTimeFormat(idioma(), { day: 'numeric', month: 'short' }).format(new Date(a, m - 1, d));
    }

    function filaMovimiento(m) {
        const esGasto = m.tipo === 'gasto';
        const detalle = [
            m.categoria,
            fechaCorta(m.fecha),
            m.pendiente ? t('pendiente', 'Pendiente de enviar') : (m.clase === 'real' ? t('real', 'Real') : t('previsto', 'Previsto'))
        ].filter(Boolean).map(esc).join(' · ');
        const importe = (esGasto ? '−' : '+') + formatCurrency(m.monto);
        return `<li class="movimiento ${esGasto ? 'tono-peligro' : 'tono-exito'}${m.pendiente ? ' movimiento--pendiente' : ''}"
                    data-clave="${esc(claveFila(m))}" data-origen="${esc(m.origen)}" data-id="${esc(m.id ?? '')}" data-pendiente="${esc(m.pendiente || '')}">
            <i class="fas fa-trash movimiento__papelera" aria-hidden="true"></i>
            <div class="movimiento__cuerpo">
                <span class="movimiento__icono"><i class="fas ${esGasto ? 'fa-arrow-down' : 'fa-arrow-up'}" aria-hidden="true"></i></span>
                <div class="movimiento__texto">
                    <div class="movimiento__concepto">${esc(m.descripcion)}</div>
                    <div class="movimiento__detalle">${detalle}</div>
                </div>
                <span class="movimiento__importe">${esc(importe)}</span>
            </div>
        </li>`;
    }

    function pintarLista() {
        const filas = [...movimientosPendientes(), ...estado.movimientos]
            .filter(m => !estado.borrando.has(claveFila(m)));
        $('movilLista').innerHTML = filas.map(filaMovimiento).join('');
        $('movilLista').hidden = filas.length === 0;
        $('movilListaVacia').hidden = filas.length > 0;
    }

    // ---------- Borrar deslizando, con «Deshacer» ----------

    async function enviarBorrado(fila, { alSalir = false } = {}) {
        if (fila.dataset.pendiente) {
            ColaMovil.quitar(fila.dataset.pendiente);
            return;
        }
        const respuesta = await fetch(`/delete/${fila.dataset.origen}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: Number(fila.dataset.id) }),
            keepalive: alSalir
        });
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    }

    function borrar(fila) {
        const clave = fila.dataset.clave;
        const deshacer = () => {
            const borrado = estado.borrando.get(clave);
            if (!borrado) return;
            clearTimeout(borrado.temporizador);
            estado.borrando.delete(clave);
            pintarLista();
        };
        const confirmar = async () => {
            if (!estado.borrando.has(clave)) return;
            try {
                await enviarBorrado(fila);
                estado.borrando.delete(clave);
                await recargar();
            } catch (err) {
                console.warn('[movil] borrar', err);
                notifyError(t('errorBorrar', 'No se pudo borrar. Comprueba la conexión.'));
                deshacer();
            }
        };
        estado.borrando.set(clave, {
            temporizador: setTimeout(confirmar, ESPERA_BORRADO_MS),
            alSalir: () => enviarBorrado(fila, { alSalir: true }).catch(() => {})
        });
        setTimeout(pintarLista, 180); // la fila termina de salir y desaparece
        showToast(t('borrado', 'Movimiento borrado'), 'info', ESPERA_BORRADO_MS,
            { accion: { texto: t('deshacer', 'Deshacer'), alPulsar: deshacer } });
    }

    // Si se cierra la página durante la espera, el borrado se envía igualmente
    window.addEventListener('pagehide', () => {
        estado.borrando.forEach(b => { clearTimeout(b.temporizador); b.alSalir(); });
    });

    // ---------- Alta ----------

    /** Marca la opción elegida de un grupo .segmentos. */
    function marcar(grupo, valor) {
        grupo.querySelectorAll('[data-valor]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.valor === valor)));
    }

    function categoriasDelTipo() {
        const lista = (estado.alta.tipo === 'ingreso' ? estado.categorias.ingresos : estado.categorias.gastos) || [];
        return [...lista].sort((a, b) => (estado.uso[b.id] || 0) - (estado.uso[a.id] || 0) || a.nombre.localeCompare(b.nombre));
    }

    function pintarCategorias() {
        const lista = categoriasDelTipo();
        if (!lista.length) {
            $('movilCategorias').innerHTML = `<p class="nota">${esc(t('sinCategorias', 'No hay categorías de este tipo. Créalas en la versión completa.'))}</p>`;
            return;
        }
        const todas = estado.alta.todas || lista.length <= CATEGORIAS_VISIBLES + 1;
        const visibles = todas ? lista : lista.slice(0, CATEGORIAS_VISIBLES);
        $('movilCategorias').innerHTML = visibles.map(c =>
            `<button type="button" class="chip" data-categoria="${c.id}" aria-pressed="${c.id === estado.alta.categoriaId}">${esc(c.nombre)}</button>`
        ).join('') + (todas ? '' : `<button type="button" class="chip" data-mas>${esc(t('masCategorias', 'Más…'))}</button>`);
    }

    function fechaDelAlta() {
        if (estado.alta.fecha === 'hoy') return fechaLocal();
        if (estado.alta.fecha === 'ayer') return fechaLocal(new Date(Date.now() - 864e5));
        return $('movilFechaOtra').value;
    }

    const importeDelAlta = () => Math.abs(window.Importes.parsear($('movilImporte').value));

    function actualizarGuardar() {
        const importe = importeDelAlta();
        $('movilGuardar').disabled = !(importe > 0 && estado.alta.categoriaId && /^\d{4}-\d{2}-\d{2}$/.test(fechaDelAlta()));
    }

    function pintarAlta() {
        const { tipo, clase, fecha } = estado.alta;
        const formulario = $('movilFormulario');
        formulario.classList.toggle('tono-peligro', tipo === 'gasto');
        formulario.classList.toggle('tono-exito', tipo === 'ingreso');
        marcar($('movilTipo'), tipo);
        marcar($('movilClaseAlta'), clase);
        marcar($('movilFecha'), fecha);
        $('movilFechaOtra').hidden = fecha !== 'otra';
        pintarCategorias();
        actualizarGuardar();
    }

    function abrirAlta(tipo) {
        estado.alta = { tipo, clase: estado.clase, categoriaId: null, fecha: 'hoy', todas: false };
        $('movilImporte').value = '';
        $('movilConcepto').value = '';
        $('movilFechaOtra').value = fechaLocal();
        pintarAlta();
        UI.abrirModal($('movilHoja'));
        $('movilImporte').focus(); // en el mismo toque: así el móvil abre el teclado
    }

    async function guardar(e) {
        e.preventDefault();
        if ($('movilGuardar').disabled) return;
        const { tipo, clase, categoriaId } = estado.alta;
        const url = `/add/${tipo}_${clase === 'real' ? 'real' : 'puntual'}`;
        const cuerpo = {
            fecha: fechaDelAlta(),
            descripcion: $('movilConcepto').value.trim() || nombreCategoria(categoriaId),
            monto: importeDelAlta(),
            categoria_id: categoriaId
        };
        if (clase === 'real') cuerpo.archivo_origen = 'manual';

        $('movilGuardar').disabled = true;
        try {
            const resultado = await ColaMovil.enviar(url, cuerpo);
            UI.cerrarModal($('movilHoja'));
            estado.uso[categoriaId] = (estado.uso[categoriaId] || 0) + 1;
            if (resultado === 'en-cola') {
                marcarSinRed(true);
                showToast(t('guardadoSinRed', 'Sin conexión: se enviará al volver la red'), 'warning', 3500);
                pintarLista();
            } else {
                notifySuccess(tipo === 'gasto' ? t('gastoGuardado', 'Gasto guardado') : t('ingresoGuardado', 'Ingreso guardado'));
                await recargar();
            }
        } catch (err) {
            notifyError(err.message || t('errorGuardar', 'No se pudo guardar'));
            actualizarGuardar();
        }
    }

    function enlazarAlta() {
        document.querySelectorAll('[data-alta]').forEach(b => b.addEventListener('click', () => abrirAlta(b.dataset.alta)));

        $('movilTipo').addEventListener('click', (e) => {
            const b = e.target.closest('[data-valor]');
            if (!b || b.dataset.valor === estado.alta.tipo) return;
            Object.assign(estado.alta, { tipo: b.dataset.valor, categoriaId: null, todas: false });
            pintarAlta();
        });
        $('movilClaseAlta').addEventListener('click', (e) => {
            const b = e.target.closest('[data-valor]');
            if (b) { estado.alta.clase = b.dataset.valor; pintarAlta(); }
        });
        $('movilFecha').addEventListener('click', (e) => {
            const b = e.target.closest('[data-valor]');
            if (!b) return;
            estado.alta.fecha = b.dataset.valor;
            pintarAlta();
            if (b.dataset.valor === 'otra') $('movilFechaOtra').focus();
        });
        $('movilCategorias').addEventListener('click', (e) => {
            const b = e.target.closest('.chip');
            if (!b) return;
            if (b.hasAttribute('data-mas')) estado.alta.todas = true;
            else estado.alta.categoriaId = Number(b.dataset.categoria);
            pintarCategorias();
            actualizarGuardar();
        });
        $('movilImporte').addEventListener('input', actualizarGuardar);
        $('movilFechaOtra').addEventListener('change', actualizarGuardar);
        $('movilFormulario').addEventListener('submit', guardar);
    }

    // ---------- Carga, cola y sesión ----------

    async function recargar() {
        try {
            await cargarCategorias();
        } catch (err) {
            console.warn('[movil] categorías', err);
        }
        const resultados = await Promise.allSettled([cargarResumen(), cargarMovimientos()]);
        resultados.filter(r => r.status === 'rejected').forEach(r => console.warn('[movil]', r.reason));
        if (resultados.some(r => r.status === 'fulfilled') && navigator.onLine !== false && !ColaMovil.pendientes().length) {
            marcarSinRed(false);
        }
    }

    async function vaciarCola() {
        if (!ColaMovil.pendientes().length) return;
        const { enviados, rechazados } = await ColaMovil.vaciar();
        if (enviados) notifySuccess(t('colaEnviada', 'Enviados {n} apuntes guardados sin conexión').replace('{n}', enviados));
        rechazados.forEach(r => notifyError(`${r.pendiente.cuerpo.descripcion}: ${r.error.message}`));
    }

    async function empezar(nombre) {
        activeUser = nombre;
        localStorage.setItem('currentUser', nombre);
        toggleUserOverlay(false);
        await loadUserIcon(nombre);
        await vaciarCola();
        await recargar();

        const alta = new URLSearchParams(location.search).get('alta');
        if (alta === 'gasto' || alta === 'ingreso') abrirAlta(alta);
    }

    /** Al elegir perfil en el selector (y su PIN, si tiene). */
    async function entrar(nombre, { pin, rethrow = false } = {}) {
        try {
            await getUserAPI().setCurrentUser({ name: nombre, pin });
        } catch (err) {
            if (rethrow) throw err;
            showUserError(err.message || t('errorUsuario', 'No se pudo abrir el perfil'));
            return;
        }
        await empezar(nombre);
    }

    async function arrancar() {
        enlazarAlta();
        marcarVista();
        UI.deslizable($('movilLista'), { alBorrar: borrar });
        $('movilVista').addEventListener('click', (e) => {
            const b = e.target.closest('[data-valor]');
            if (!b || b.dataset.valor === estado.clase) return;
            estado.clase = b.dataset.valor;
            localStorage.setItem(PREFERENCIA_CLASE, estado.clase);
            marcarVista();
            cargarResumen().catch(err => console.warn('[movil] resumen', err));
        });
        $('movilCompleta').addEventListener('click', () => VersionMovil.preferir('completa'));
        window.addEventListener('online', async () => {
            marcarSinRed(false);
            await vaciarCola();
            await recargar();
        });
        window.addEventListener('offline', () => marcarSinRed(true));

        await initUserSelection({ alElegir: entrar, mostrarAlArrancar: false });

        let nombre = null;
        try {
            nombre = (await getUserAPI().getCurrentUser()).name;
        } catch (_) {
            // Sin red: se abre con el último perfil y lo guardado en el dispositivo
            marcarSinRed(true);
            nombre = localStorage.getItem('currentUser');
        }
        if (nombre) {
            await empezar(nombre);
        } else {
            await _nfRenderPicker();
            toggleUserOverlay(true);
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar);
    else arrancar();
}());
