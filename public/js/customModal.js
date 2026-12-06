/**
 * Sistema de modales personalizados
 * Reemplaza alert(), confirm() y prompt() nativos sin perder foco
 */

// Referencias al modal
const modal = document.getElementById('customModal');
const modalTitle = document.getElementById('customModalTitle');
const modalMessage = document.getElementById('customModalMessage');
const modalConfirm = document.getElementById('customModalConfirm');
const modalCancel = document.getElementById('customModalCancel');
const modalInput = document.getElementById('customModalInput');

let modalResolve = null;
let modalEsPrompt = false;
let toastContainer = null;

function ensureToastContainer() {
    if (toastContainer && document.body.contains(toastContainer)) return toastContainer;

    toastContainer = document.getElementById('toastContainer');
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'toastContainer';
        toastContainer.className = 'toast-container';
        toastContainer.setAttribute('role', 'status');
        toastContainer.setAttribute('aria-live', 'polite');
        toastContainer.setAttribute('aria-atomic', 'false');
        document.body.appendChild(toastContainer);
    }
    return toastContainer;
}

/**
 * Aviso breve. Con { accion: { texto, alPulsar } } lleva un botón (p. ej.
 * «Deshacer») que ejecuta alPulsar y cierra el aviso.
 */
window.showToast = function(message, type = 'info', duration = 2600, { accion } = {}) {
    if (!message) return;

    const container = ensureToastContainer();
    const toast = document.createElement('div');
    const safeType = ['success', 'error', 'warning', 'info', 'tema'].includes(type) ? type : 'info';
    toast.className = `toast toast-${safeType}`;
    toast.setAttribute('role', safeType === 'error' ? 'alert' : 'status');
    toast.setAttribute('aria-live', safeType === 'error' ? 'assertive' : 'polite');

    const iconMap = {
        success: 'fa-circle-check',
        error: 'fa-circle-xmark',
        warning: 'fa-triangle-exclamation',
        info: 'fa-circle-info',
        tema: 'fa-palette'
    };

    toast.innerHTML = `
        <i class="fas ${iconMap[safeType]}" aria-hidden="true"></i>
        <span class="toast-message"></span>
        <button type="button" class="toast-close" aria-label="Cerrar">
            <i class="fas fa-xmark" aria-hidden="true"></i>
        </button>
    `;

    // SEG-11: el mensaje puede llevar err.message o datos del usuario: texto, no HTML.
    toast.querySelector('.toast-message').textContent = String(message);

    const closeToast = () => {
        toast.classList.add('is-leaving');
        setTimeout(() => {
            toast.remove();
        }, 180);
    };

    toast.querySelector('.toast-close')?.addEventListener('click', closeToast);

    if (accion) {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'toast-accion';
        boton.textContent = accion.texto;
        boton.addEventListener('click', () => { closeToast(); accion.alPulsar(); });
        toast.querySelector('.toast-close').before(boton);
    }

    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('is-visible'));
    setTimeout(closeToast, Math.max(1200, Number(duration) || 2600));
};

window.notifySuccess = function(message) {
    window.showToast(message, 'success');
};

window.notifyError = function(message) {
    window.showToast(message, 'error', 3200);
};

window.notifyInfo = function(message) {
    window.showToast(message, 'info');
};

/**
 * Fallo al cargar los datos de una pantalla (CAL-01): queda en la consola con su
 * contexto y el usuario ve un aviso en lugar de una pantalla vacía sin más.
 */
window.notifyLoadError = function(contexto, err) {
    console.warn(`[${contexto}]`, err);
    const texto = typeof traducir === 'function'
        ? traducir('mensajes.errorCargando', 'Error al cargar los datos')
        : 'Error al cargar los datos';
    window.notifyError(texto);
};

if (modal) {
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'customModalTitle');
    modal.setAttribute('aria-describedby', 'customModalMessage');
}

/**
 * Función para mostrar alertas personalizadas
 * @param {string} message - Mensaje a mostrar
 * @param {string} title - Título del modal (opcional)
 * @returns {Promise<void>}
 */
window.showAlert = function(message, title = 'Información') {
    return new Promise((resolve) => {
        modalResolve = resolve;
        
        // Traducir los títulos por defecto
        if (title === 'Información') {
            title = traducir('modal.informacion', 'Información');
        } else if (title === 'Error') {
            title = traducir('modal.error', 'Error');
        } else if (title === 'Advertencia') {
            title = traducir('modal.advertencia', 'Advertencia');
        }
        
        modalTitle.textContent = title;
        modalMessage.textContent = message;
        modalConfirm.textContent = traducir('formularios.aceptar', 'Aceptar');
        modalCancel.hidden = true;
        mostrarCampo(false);
        
        modal.classList.add('show');
        modalConfirm.focus();
    });
};

/**
 * Función para mostrar confirmaciones personalizadas
 * @param {string} message - Mensaje a mostrar
 * @param {string} title - Título del modal (opcional)
 * @returns {Promise<boolean>} true si acepta, false si cancela
 */
window.showConfirm = function(message, title = 'Confirmar') {
    return new Promise((resolve) => {
        modalResolve = resolve;
        
        if (title === 'Confirmar') {
            title = traducir('modal.confirmar', 'Confirmar');
        }
        
        modalTitle.textContent = title;
        modalMessage.textContent = message;
        modalConfirm.textContent = traducir('formularios.si', 'Sí');
        modalCancel.textContent = traducir('formularios.no', 'No');
        modalCancel.hidden = false;
        mostrarCampo(false);
        
        modal.classList.add('show');
        modalConfirm.focus();
    });
};

/**
 * Pide un texto (sustituye a prompt()).
 * @param {string} message - Pregunta
 * @param {string} [valorInicial]
 * @param {string} [title]
 * @returns {Promise<string|null>} el texto, o null si cancela
 */
window.showPrompt = function(message, valorInicial = '', title = 'Confirmar') {
    return new Promise((resolve) => {
        modalResolve = resolve;
        modalTitle.textContent = title === 'Confirmar' ? traducir('modal.confirmar', 'Confirmar') : title;
        modalMessage.textContent = message;
        modalConfirm.textContent = traducir('formularios.aceptar', 'Aceptar');
        modalCancel.textContent = traducir('formularios.cancelar', 'Cancelar');
        modalCancel.hidden = false;
        mostrarCampo(true, valorInicial);

        modal.classList.add('show');
        modalInput.focus();
        modalInput.select();
    });
};

function mostrarCampo(visible, valor = '') {
    modalEsPrompt = visible;
    if (!modalInput) return;
    modalInput.hidden = !visible;
    modalInput.value = visible ? String(valor ?? '') : '';
}

// Cerrar el modal y resolver la promesa pendiente (una sola vez).
function closeModal() {
    modal.classList.remove('show');
}

function responder(valor) {
    closeModal();
    if (modalResolve) {
        // En un prompt: aceptar → el texto; cancelar → null.
        if (modalEsPrompt) valor = valor ? modalInput.value : null;
        modalResolve(valor);
        modalResolve = null;
    }
}

modalConfirm.addEventListener('click', () => responder(true));
modalCancel.addEventListener('click', () => responder(false));

// Cerrar al hacer click fuera del modal
modal.addEventListener('click', (e) => {
    if (e.target === modal) responder(false);
});

// Escape cancela. Enter confirma salvo que el foco esté en un botón del modal:
// entonces actúa ese botón (BUG-17: Enter sobre "No" confirmaba un borrado).
document.addEventListener('keydown', (e) => {
    if (!modal.classList.contains('show')) return;
    if (e.key === 'Escape') {
        responder(false);
    } else if (e.key === 'Enter') {
        if (e.target instanceof HTMLButtonElement && modal.contains(e.target)) return;
        e.preventDefault();
        responder(true);
    }
});

console.debug('✅ Sistema de modales personalizados cargado');
