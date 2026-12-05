function initCategorias() {
    // Inputs y botones de cada subtab
    const inputGasto = document.getElementById('nuevoNombreCategoriaGasto');
    const btnAgregarGasto = document.getElementById('btnAgregarCategoriaGasto');
    const tbodyGasto = document.querySelector('#tablaCategoriasGasto tbody');

    const inputIngreso = document.getElementById('nuevoNombreCategoriaIngreso');
    const btnAgregarIngreso = document.getElementById('btnAgregarCategoriaIngreso');
    const tbodyIngreso = document.querySelector('#tablaCategoriasIngreso tbody');

    const inputImpuestos = document.getElementById('nuevoNombreCategoriaImpuestos');
    const btnAgregarImpuestos = document.getElementById('btnAgregarCategoriaImpuestos');
    const tbodyImpuestos = document.querySelector('#tablaCategoriasImpuestos tbody');

    // ===== Cargar categorías y distribuir por subtab =====
    async function cargarCategorias() {
        const service = window.TabCategoryService;
        service?.invalidar?.(); // en esta pestaña, siempre datos frescos
        const data = (service && typeof service.fetchCategorias === 'function')
            ? await service.fetchCategorias()
            : await fetch('/categorias').then((res) => res.json());

        tbodyGasto.innerHTML = '';
        tbodyIngreso.innerHTML = '';
        tbodyImpuestos.innerHTML = '';

        data.gastos.forEach(cat => {
            // Ocultar categoría Assets
            if (cat.nombre !== 'Assets') {
                crearFilaCategoria(cat, 'gasto', tbodyGasto);
            }
        });

        data.ingresos.forEach(cat => {
            // Ocultar categoría Assets
            if (cat.nombre !== 'Assets') {
                crearFilaCategoria(cat, 'ingreso', tbodyIngreso);
            }
        });

        data.impuestos.forEach(cat => {
            // Ocultar categoría Assets
            if (cat.nombre !== 'Assets') {
                crearFilaCategoria(cat, 'impuestos', tbodyImpuestos);
            }
        });

        agregarEventosEdicion();
    }

    // ===== Crear fila de categoría con botones =====
    function crearFilaCategoria(cat, tipo, tbody) {
        const tr = document.createElement('tr');
        const tituloEditar = traducir('formularios.editar', 'Editar');
        const tituloEliminar = traducir('formularios.eliminar', 'Eliminar');
        tr.dataset.id = cat.id;
        tr.dataset.tipo = tipo;
        tr.innerHTML = `
            <td class="nombre-categoria">${window.TabTextUtils.escapeHtml(cat.nombre)}</td>
            <td class="acciones-categoria">
                <button class="btn-editar" title="${tituloEditar}">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="btn-eliminar" title="${tituloEliminar}">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    }

    // ===== Agregar eventos de edición =====
    function agregarEventosEdicion() {
        // Botones editar
        document.querySelectorAll('.btn-editar').forEach(btn => {
            btn.addEventListener('click', async () => {
                const tr = btn.closest('tr');
                const tdNombre = tr.querySelector('.nombre-categoria');
                const nombreActual = tdNombre.textContent;
                const id = tr.dataset.id;

                // Crear input editable
                const input = document.createElement('input');
                input.type = 'text';
                input.value = nombreActual;
                input.className = 'input-editar-categoria';

                tdNombre.innerHTML = '';
                tdNombre.appendChild(input);
                input.focus();
                input.select();

                // Función para guardar
                const guardar = async () => {
                    const nuevoNombre = input.value.trim();
                    if (!nuevoNombre) {
                        cargarCategorias();
                        return;
                    }
                    if (nuevoNombre === nombreActual) {
                        tdNombre.textContent = nombreActual;
                        return;
                    }

                    const res = await fetch('/update/categoria', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id, nombre: nuevoNombre })
                    });

                    if (res.ok) {
                        window.TabCategoryService.invalidar();
                        tdNombre.textContent = nuevoNombre;
                    } else {
                        showAlert(traducir('categorias.errorActualizar', 'Error al actualizar la categoría'));
                        tdNombre.textContent = nombreActual;
                    }
                };

                // Guardar al presionar Enter
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        guardar();
                    }
                    if (e.key === 'Escape') {
                        tdNombre.textContent = nombreActual;
                    }
                });

                // Guardar al perder el foco
                input.addEventListener('blur', guardar);
            });
        });

        // Botones eliminar
        document.querySelectorAll('.btn-eliminar').forEach(btn => {
            btn.addEventListener('click', async () => {
                const tr = btn.closest('tr');
                const nombre = tr.querySelector('.nombre-categoria').textContent;
                
                const textoConfirmar = traducir('categorias.confirmarEliminar', '¿Eliminar categoría "{nombre}"?').replace('{nombre}', nombre);
                const confirmed = await showConfirm(textoConfirmar);
                if (!confirmed) {
                    return;
                }

                const id = tr.dataset.id;
                const res = await fetch('/delete/categoria', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id })
                });

                if (res.ok) {
                    window.TabCategoryService.invalidar();
                    tr.style.animation = 'slideOut 0.3s ease forwards';
                    setTimeout(() => cargarCategorias(), 300);
                } else {
                    const errorData = await res.json().catch(() => ({ error: 'Error desconocido' }));
                    const mensaje = errorData.error || 'Error al eliminar la categoría';
                    showAlert(traducir('categorias.errorEliminar', 'Error al eliminar') + ': ' + mensaje);
                }
            });
        });
    }

    // ===== Agregar categoría (gasto / ingreso / impuestos) =====
    async function agregarCategoria(input, tipo) {
        const nombre = input.value.trim();
        if (!nombre) {
            input.focus();
            return;
        }

        try {
            const res = await fetch('/add/categoria', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nombre, tipo })
            });

            if (res.ok) {
                window.TabCategoryService.invalidar();
                input.value = '';
                cargarCategorias();
            } else {
                const error = await res.json();
                const detalle = error.error || traducir('categorias.noPudoAgregar', 'No se pudo agregar la categoría');
                showAlert(traducir('categorias.errorAgregar', 'Error: {error}').replace('{error}', detalle));
                console.error('Error agregando categoría:', error);
            }
        } catch (err) {
            console.error('Error en fetch:', err);
            showAlert(traducir('categorias.errorConexion', 'Error de conexión: {error}').replace('{error}', err.message));
        }
    }

    btnAgregarGasto.addEventListener('click', () => agregarCategoria(inputGasto, 'gasto'));
    btnAgregarIngreso.addEventListener('click', () => agregarCategoria(inputIngreso, 'ingreso'));
    btnAgregarImpuestos.addEventListener('click', () => agregarCategoria(inputImpuestos, 'impuestos'));

    // Permitir agregar con Enter
    inputGasto.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') btnAgregarGasto.click();
    });

    inputIngreso.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') btnAgregarIngreso.click();
    });

    inputImpuestos.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') btnAgregarImpuestos.click();
    });

    // ===== SUBPESTAÑAS =====
    window.TabUiCommonUtils.initSubtabs('#categorias');

    // ===== Inicializar =====
    cargarCategorias();
}