// ===== USUARIOS =====
let activeUser = null;
let switchingUser = false;

// Error de la API de usuarios con el código del servidor (PIN_INVALID, PIN_LOCKED…)
async function _userApiError(r, fallback) {
    const e = await r.json().catch(() => ({}));
    const err = new Error(e.error || fallback);
    err.code = e.code;
    err.status = r.status;
    return err;
}

function _esPinIncorrecto(err) {
    return err?.code === 'PIN_INVALID' || /PIN incorrecto/.test(err?.message || '');
}

// API de usuarios por fetch en los dos runtimes: en Electron, apiConfig.js
// lleva estas rutas a IPC (ARQ-03).
const webUserAPI = {
    listUsers: async () => {
        const r = await fetch('/users');
        if (!r.ok) throw new Error('Error listando usuarios');
        return r.json();
    },
    getCurrentUser: async () => {
        const r = await fetch('/users/current');
        if (!r.ok) throw new Error('Error obteniendo usuario actual');
        return r.json();
    },
    createUser: async ({ name }) => {
        const r = await fetch('/users/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name }),
        });
        if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || 'Error creando usuario'); }
        return r.json();
    },
    setCurrentUser: async ({ name, pin }) => {
        const r = await fetch('/users/select', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, pin }),
        });
        if (!r.ok) throw await _userApiError(r, 'Error seleccionando usuario');
        return r.json();
    },
    getUserProfile: async ({ name }) => {
        const r = await fetch(`/users/profile?name=${encodeURIComponent(name)}`);
        if (!r.ok) throw new Error('Error obteniendo perfil');
        return r.json();
    },
    setUserIcon: async ({ name, icon }) => {
        const r = await fetch('/users/icon', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, icon }),
        });
        if (!r.ok) throw await _userApiError(r, 'Error guardando icono');
        return r.json();
    },
    verifyUserPin: async ({ name, pin }) => {
        const r = await fetch('/users/verify-pin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, pin }),
        });
        if (!r.ok) throw new Error('Error verificando PIN');
        return r.json();
    },
    setUserPin: async ({ name, pin, currentPin }) => {
        const r = await fetch('/users/set-pin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, pin, currentPin }),
        });
        if (!r.ok) throw await _userApiError(r, 'Error guardando PIN');
        return r.json();
    },
    removeUserPin: async ({ name, currentPin }) => {
        const r = await fetch('/users/remove-pin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, currentPin }),
        });
        if (!r.ok) throw await _userApiError(r, 'Error eliminando PIN');
        return r.json();
    },
};

function getUserAPI() {
    return webUserAPI;
}

const DEFAULT_USER_ICON = '🐱';
const USER_ICON_OPTIONS = [
    // Animales
    { value: '🐱', label: 'Gato' },
    { value: '🐻', label: 'Oso' },
    { value: '🦊', label: 'Zorro' },
    { value: '🐼', label: 'Panda' },
    { value: '🦁', label: 'León' },
    { value: '🐸', label: 'Rana' },
    { value: '🐯', label: 'Tigre' },
    { value: '🐺', label: 'Lobo' },
    { value: '🦋', label: 'Mariposa' },
    { value: '🐧', label: 'Pingüino' },
    // Personajes
    { value: '🦸', label: 'Superhéroe' },
    { value: '🧙', label: 'Mago' },
    { value: '🥷', label: 'Ninja' },
    { value: '🧑‍🚀', label: 'Astronauta' },
    { value: '👑', label: 'Rey/Reina' },
    { value: '🤖', label: 'Robot' },
    { value: '👽', label: 'Alien' },
    { value: '🎭', label: 'Actor' },
    { value: '🧛', label: 'Vampiro' },
    { value: '🧟', label: 'Zombi' },
];

// Colores de avatar: --avatar-1 … --avatar-12 en styles/00-tokens.css. Se
// aplican con data-color (js/ui/componentes.js), no con un atributo style.
const N_COLORES_AVATAR = 12;
function _colorAvatar(idx) {
    return 'var(--avatar-' + ((Number(idx) || 0) % N_COLORES_AVATAR + 1) + ')';
}

// Renderiza el interior de un avatar: emoji o icono FA legacy.
// tam: 'grande' (selector de perfil), 'pin', 'opcion' (selector de icono) o 'fila'.
// SEG-03: el icono viene del perfil (editable por API); nunca se inserta sin escapar.
const TAMANOS_AVATAR = ['grande', 'pin', 'opcion', 'fila', 'barra'];
function _renderAvatarInner(icon, tam) {
    if (typeof icon !== 'string' || !icon) icon = DEFAULT_USER_ICON;
    const clase = 'nf-avatar-icono nf-avatar-icono--' + (TAMANOS_AVATAR.includes(tam) ? tam : 'grande');
    if (/^fa-[a-z0-9-]+$/.test(icon)) {
        return '<i class="fas ' + icon + ' ' + clase + '"></i>';
    }
    return '<span class="' + clase + '">' + window.TabTextUtils.escapeHtml(icon) + '</span>';
}

// Capa "✏️" que aparece al pasar por encima del avatar de una fila
const PISTA_CAMBIAR_AVATAR = '<div class="nf-av-pick-hint" aria-hidden="true">✏️</div>';

function setMaximizeButtonState(isMaximized) {
    const maximizeBtn = document.getElementById('windowMaximizeBtn');
    if (!maximizeBtn) return;

    if (isMaximized) {
        maximizeBtn.innerHTML = '<i class="far fa-clone"></i>';
        maximizeBtn.title = 'Restaurar';
        maximizeBtn.setAttribute('aria-label', 'Restaurar');
    } else {
        maximizeBtn.innerHTML = '<i class="far fa-square"></i>';
        maximizeBtn.title = 'Maximizar';
        maximizeBtn.setAttribute('aria-label', 'Maximizar');
    }
}

async function initWindowControls() {
    const titlebar = document.getElementById('windowTitlebar');
    const minimizeBtn = document.getElementById('windowMinimizeBtn');
    const maximizeBtn = document.getElementById('windowMaximizeBtn');
    const closeBtn = document.getElementById('windowCloseBtn');
    const api = window.electronAPI;

    if (!titlebar || !minimizeBtn || !maximizeBtn || !closeBtn) return;
    if (!api || !api.windowMinimize || !api.windowMaximizeToggle || !api.windowClose) {
        titlebar.hidden = true;
        document.body.classList.add('no-titlebar');
        return;
    }

    if (api.platform === 'darwin') {
        titlebar.hidden = true;
        document.body.classList.add('no-titlebar');
        return;
    }

    // Show titlebar for Electron on Windows / Linux
    titlebar.hidden = false;

    minimizeBtn.addEventListener('click', async () => {
        try {
            await api.windowMinimize();
        } catch (error) {
            console.error('Error minimizando ventana:', error);
        }
    });

    maximizeBtn.addEventListener('click', async () => {
        try {
            const result = await api.windowMaximizeToggle();
            setMaximizeButtonState(!!result?.isMaximized);
        } catch (error) {
            console.error('Error maximizando/restaurando ventana:', error);
        }
    });

    closeBtn.addEventListener('click', async () => {
        try {
            await api.windowClose();
        } catch (error) {
            console.error('Error cerrando ventana:', error);
        }
    });

    titlebar.addEventListener('dblclick', async () => {
        try {
            const result = await api.windowMaximizeToggle();
            setMaximizeButtonState(!!result?.isMaximized);
        } catch (error) {
            console.error('Error alternando maximize con doble click:', error);
        }
    });

    if (api.windowIsMaximized) {
        try {
            const state = await api.windowIsMaximized();
            setMaximizeButtonState(!!state?.isMaximized);
        } catch (error) {
            setMaximizeButtonState(false);
        }
    }

    if (api.onWindowMaximizedChanged) {
        api.onWindowMaximizedChanged((isMaximized) => {
            setMaximizeButtonState(!!isMaximized);
        });
    }
}

function setUserLabel(name) {
    const label = document.getElementById('currentUserLabel');
    if (label) {
        label.textContent = name || traducir('usuarios.sinUsuario', 'Sin usuario');
    }
}

function updateUserIconUI(iconClass) {
    const icon = iconClass || DEFAULT_USER_ICON;
    const button = document.getElementById('changeUserBtn');
    const html = _renderAvatarInner(icon, 'barra');
    if (button)  button.innerHTML  = html;
}

async function loadUserIcon(name) {
    if (!name) { updateUserIconUI(DEFAULT_USER_ICON); return DEFAULT_USER_ICON; }
    try {
        const result = await getUserAPI().getUserProfile({ name });
        const icon = result?.profile?.icon || DEFAULT_USER_ICON;
        updateUserIconUI(icon);
        return icon;
    } catch (_) {
        updateUserIconUI(DEFAULT_USER_ICON);
        return DEFAULT_USER_ICON;
    }
}

// ─── Netflix overlay ───────────────────────────────────────────────────────
let _nfProfiles = {};   // { name: { icon, hasPin, colorIdx } }
// Qué hacer con el perfil elegido (y su PIN). La versión móvil pone el suyo
// con initUserSelection({ alElegir }).
let _alElegirUsuario = (name, opciones) => applyUserSelection(name, opciones);

function toggleUserOverlay(show) {
    const overlay = document.getElementById('userOverlay');
    if (!overlay) return;
    overlay.hidden = !show;
    if (show) _nfShowScreen('nfPickerScreen');
}

function _nfShowScreen(id) {
    ['nfPickerScreen', 'nfPinScreen', 'nfManageScreen'].forEach(function (sid) {
        const el = document.getElementById(sid);
        if (el) el.hidden = sid !== id;
    });
}

async function _nfRenderPicker() {
    const grid = document.getElementById('nfProfilesGrid');
    if (!grid) return;
    grid.innerHTML = '<p class="nf-mensaje">' + traducir('usuarios.cargandoUsuarios', 'Cargando...') + '</p>';
    try {
        const result = await getUserAPI().listUsers();
        const users  = result?.users || [];

        await Promise.all(users.map(async function (name, idx) {
            try {
                const r = await getUserAPI().getUserProfile({ name });
                _nfProfiles[name] = {
                    icon:     r?.profile?.icon    || DEFAULT_USER_ICON,
                    hasPin:   !!r?.profile?.hasPin,
                    colorIdx: idx % N_COLORES_AVATAR,
                };
            } catch (_) {
                _nfProfiles[name] = { icon: DEFAULT_USER_ICON, hasPin: false, colorIdx: idx % N_COLORES_AVATAR };
            }
        }));

        grid.innerHTML = users.map(function (name) {
            const p   = _nfProfiles[name];
            return '<button class="nf-profile-card" data-user="' + name + '" tabindex="0">' +
                '<div class="nf-profile-avatar" data-color="' + _colorAvatar(p.colorIdx) + '">' +
                _renderAvatarInner(p.icon, 'grande') +
                (p.hasPin ? '<span class="nf-avatar-candado" aria-label="PIN">🔒</span>' : '') +
                '</div>' +
                '<span class="nf-profile-name">' + name + '</span>' +
                '</button>';
        }).join('') || '<p class="nf-mensaje">' + traducir('usuarios.sinUsuarios', 'No hay usuarios. Crea uno desde "Gestionar perfiles".') + '</p>';

        grid.querySelectorAll('.nf-profile-card').forEach(function (card) {
            card.addEventListener('click', function () { _nfOnCardClick(card.dataset.user); });
            card.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); _nfOnCardClick(card.dataset.user); }
            });
        });
    } catch (err) {
        grid.innerHTML = '<p class="nf-mensaje nf-mensaje--error">Error cargando usuarios</p>';
    }
}

function _nfOnCardClick(name) {
    const p = _nfProfiles[name] || { icon: DEFAULT_USER_ICON, hasPin: false, colorIdx: 0 };
    if (p.hasPin) {
        _nfShowPinScreen(name, p.icon, p.colorIdx);
    } else {
        _alElegirUsuario(name);
    }
}

// ─── PIN screen ────────────────────────────────────────────────────────────
let _pin = { user: null, value: '' };

function _nfShowPinScreen(name, icon, colorIdx) {
    _pin = { user: name, value: '' };
    const avatar = document.getElementById('nfPinAvatar');
    const nameEl = document.getElementById('nfPinName');
    const errEl  = document.getElementById('nfPinError');
    if (avatar) { avatar.dataset.color = _colorAvatar(colorIdx); avatar.innerHTML = _renderAvatarInner(icon, 'pin'); }
    if (nameEl) nameEl.textContent = name;
    if (errEl)  errEl.hidden = true;
    _nfUpdateDots();
    _nfShowScreen('nfPinScreen');
}

function _nfUpdateDots() {
    document.querySelectorAll('.nf-pin-dot').forEach(function (dot, i) {
        dot.classList.toggle('filled', i < _pin.value.length);
    });
}

async function _nfHandlePinKey(key) {
    if (key === 'del') {
        _pin.value = _pin.value.slice(0, -1);
        _nfUpdateDots();
        return;
    }
    if (_pin.value.length >= 4) return;
    _pin.value += key;
    _nfUpdateDots();
    if (_pin.value.length === 4) await _nfVerifyPin();
}

async function _nfVerifyPin() {
    try {
        await _alElegirUsuario(_pin.user, { pin: _pin.value, rethrow: true });
    } catch (err) {
        if (!_esPinIncorrecto(err)) {
            showUserError(err.message || 'No se pudo seleccionar el usuario');
            _pin.value = '';
            _nfUpdateDots();
        } else {
            const errEl  = document.getElementById('nfPinError');
            const dotsEl = document.getElementById('nfPinDots');
            if (errEl)  errEl.hidden = false;
            if (dotsEl) { dotsEl.classList.add('is-agitando'); setTimeout(function () { dotsEl.classList.remove('is-agitando'); }, 420); }
            setTimeout(function () { _pin.value = ''; _nfUpdateDots(); }, 620);
        }
    }
}

// ─── Manage screen ─────────────────────────────────────────────────────────
async function _nfRenderManage() {
    const listEl = document.getElementById('nfManageList');
    if (!listEl) return;
    try {
        const result = await getUserAPI().listUsers();
        const users  = result?.users || [];

        listEl.innerHTML = users.map(function (name, idx) {
            const p   = _nfProfiles[name] || { icon: DEFAULT_USER_ICON, hasPin: false, colorIdx: idx % N_COLORES_AVATAR };
            return '<div class="nf-manage-item" data-manage-name="' + name + '">' +
                '<div class="nf-manage-item-avatar nf-av-pick" data-color="' + _colorAvatar(p.colorIdx) + '" ' +
                'title="Cambiar avatar" data-pick-user="' + name + '">' +
                _renderAvatarInner(p.icon, 'fila') + PISTA_CAMBIAR_AVATAR +
                '</div>' +
                '<span class="nf-manage-item-name">' + name + '</span>' +
                '<div class="nf-manage-item-actions">' +
                '<button class="nf-pin-btn' + (p.hasPin ? ' has-pin' : '') + '" data-manage-user="' + name + '">' +
                (p.hasPin ? traducir('usuarios.quitarPIN','🔒 Quitar PIN') : traducir('usuarios.anadirPIN','+ PIN')) + '</button>' +
                '</div></div>';
        }).join('') || '<p class="nf-mensaje">' + traducir('usuarios.sinUsuarios','Sin usuarios.') + '</p>';

        // Avatar clickable → abre selector de icono
        listEl.querySelectorAll('.nf-av-pick').forEach(function (av) {
            av.addEventListener('click', function (e) {
                e.stopPropagation();
                _nfShowIconPicker(av.dataset.pickUser, av);
            });
        });

        listEl.querySelectorAll('.nf-pin-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const uname  = btn.dataset.manageUser;
                const hasPin = btn.classList.contains('has-pin');
                if (hasPin) {
                    _nfRemovePin(uname, btn);
                } else {
                    _nfShowPinSetup(uname, btn);
                }
            });
        });
    } catch (err) {
        listEl.innerHTML = '<p class="nf-mensaje nf-mensaje--error">Error cargando usuarios</p>';
    }
}

function _nfShowIconPicker(userName, triggerEl) {
    // Cerrar cualquier picker abierto
    var existing = document.getElementById('_nfIconPicker');
    if (existing) {
        var wasUser = existing.dataset.user;
        existing.remove();
        if (wasUser === userName) return; // toggle: misma fila → cerrar
    }

    var item = document.querySelector('[data-manage-name="' + userName + '"]');
    if (!item) return;

    var currentIcon = (_nfProfiles[userName] || {}).icon || DEFAULT_USER_ICON;

    var picker = document.createElement('div');
    picker.id = '_nfIconPicker';
    picker.dataset.user = userName;
    picker.className = 'nf-icon-picker';

    var label = document.createElement('p');
    label.textContent = traducir('usuarios.eligeAvatar', 'Elige un avatar');
    label.className = 'nf-icon-picker__rotulo';
    picker.appendChild(label);

    var grid = document.createElement('div');
    grid.className = 'nf-icon-picker__rejilla';

    USER_ICON_OPTIONS.forEach(function (opt) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'nf-icon-opcion' + (opt.value === currentIcon ? ' is-seleccionada' : '');
        b.title = opt.label;
        b.innerHTML = _renderAvatarInner(opt.value, 'opcion');

        b.addEventListener('click', async function (e) {
            e.stopPropagation();
            try {
                await getUserAPI().setUserIcon({ name: userName, icon: opt.value });
                if (_nfProfiles[userName]) _nfProfiles[userName].icon = opt.value;
                // Actualizar avatar en la fila
                var av = item.querySelector('.nf-av-pick');
                if (av) {
                    av.innerHTML = _renderAvatarInner(opt.value, 'fila') + PISTA_CAMBIAR_AVATAR;
                }
                picker.remove();
                if (typeof notifySuccess === 'function') notifySuccess(traducir('usuarios.avatarActualizado','Avatar actualizado'));
            } catch (err) { showUserError(err.message || traducir('usuarios.errorCargandoUsuarios','Error guardando avatar')); }
        });
        grid.appendChild(b);
    });

    picker.appendChild(grid);
    item.after(picker);
}

// Formulario de PIN bajo la fila de un perfil (poner o quitar PIN)
function _nfFormularioPin({ aviso = '', textoBoton, claseBoton }) {
    const existing = document.getElementById('_nfPinSetup');
    if (existing) existing.remove();

    const form = document.createElement('div');
    form.id = '_nfPinSetup';
    form.className = 'nf-pin-setup-form';
    form.innerHTML =
        (aviso ? '<span class="nf-pin-aviso">' + aviso + '</span>' : '') +
        '<input type="password" maxlength="4" inputmode="numeric" pattern="[0-9]*" placeholder="4 dígitos" class="nf-input nf-input--pin" id="_nfPinInput"/>' +
        '<button type="button" class="' + claseBoton + ' nf-pin-guardar" id="_nfPinSave">' + textoBoton + '</button>' +
        '<button type="button" class="nf-pin-cancelar" id="_nfPinCancel" aria-label="Cancelar">✕</button>';
    return form;
}

function _nfRemovePin(name, btn) {
    const form = _nfFormularioPin({ aviso: 'Confirma tu PIN actual:', textoBoton: 'Eliminar', claseBoton: 'nf-pin-btn has-pin' });

    btn.closest('.nf-manage-item').after(form);
    document.getElementById('_nfPinInput').focus();

    document.getElementById('_nfPinCancel').addEventListener('click', function () { form.remove(); });

    document.getElementById('_nfPinSave').addEventListener('click', async function () {
        const pin = document.getElementById('_nfPinInput').value;
        if (!/^\d{4}$/.test(pin)) {
            if (typeof notifyError === 'function') notifyError('Introduce los 4 dígitos del PIN actual');
            return;
        }
        try {
            try {
                await getUserAPI().removeUserPin({ name, currentPin: pin });
            } catch (err) {
                if (!_esPinIncorrecto(err)) throw err;
                const inp = document.getElementById('_nfPinInput');
                if (inp) { inp.value = ''; inp.classList.add('is-error'); inp.placeholder = 'PIN incorrecto'; inp.focus(); }
                return;
            }
            if (_nfProfiles[name]) _nfProfiles[name].hasPin = false;
            btn.classList.remove('has-pin');
            btn.textContent = traducir('usuarios.anadirPIN', '+ PIN');
            form.remove();
            if (typeof notifySuccess === 'function') notifySuccess(traducir('usuarios.pinEliminado','PIN eliminado'));
        } catch (e) { showUserError(e.message || traducir('usuarios.pinEliminado','Error eliminando PIN')); }
    });
}

function _nfShowPinSetup(name, btn) {
    const form = _nfFormularioPin({ textoBoton: 'Guardar', claseBoton: 'btn-primary' });

    btn.closest('.nf-manage-item').after(form);
    document.getElementById('_nfPinInput').focus();

    document.getElementById('_nfPinCancel').addEventListener('click', function () { form.remove(); });
    document.getElementById('_nfPinSave').addEventListener('click', async function () {
        const pin = document.getElementById('_nfPinInput').value;
        if (!/^\d{4}$/.test(pin)) {
            if (typeof notifyError === 'function') notifyError('El PIN debe ser de 4 dígitos');
            return;
        }
        try {
            await getUserAPI().setUserPin({ name, pin });
            if (_nfProfiles[name]) _nfProfiles[name].hasPin = true;
            btn.classList.add('has-pin');
            btn.textContent = traducir('usuarios.quitarPIN', '🔒 Quitar PIN');
            form.remove();
            if (typeof notifySuccess === 'function') notifySuccess(traducir('usuarios.pinEstablecido','PIN establecido'));
        } catch (e) { showUserError(e.message || traducir('usuarios.pinEstablecido','Error guardando PIN')); }
    });
}

function toggleMetricsOverlay(show) {
    const overlay = document.getElementById('metricsInfoOverlay');
    if (!overlay) return;

    overlay.hidden = !show;
    overlay.setAttribute('aria-hidden', show ? 'false' : 'true');
    if (show) {
        const closeBtn = document.getElementById('metricsInfoCloseBtn');
        closeBtn?.focus();
    }
}

function initMetricsInfoPanel() {
    if (!document.body || document.body.dataset.metricsPanelReady === 'true') return;
    document.body.dataset.metricsPanelReady = 'true';

    const trigger = document.getElementById('metricsInfoBtn');
    const overlay = document.getElementById('metricsInfoOverlay');
    const closeBtn = document.getElementById('metricsInfoCloseBtn');

    if (!trigger || !overlay || !closeBtn) return;

    trigger.addEventListener('click', () => {
        toggleMetricsOverlay(true);
    });

    closeBtn.addEventListener('click', () => {
        toggleMetricsOverlay(false);
        trigger.focus();
    });

    overlay.addEventListener('click', (event) => {
        if (event.target === overlay) {
            toggleMetricsOverlay(false);
            trigger.focus();
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !overlay.hidden) {
            toggleMetricsOverlay(false);
            trigger.focus();
        }
    });
}

function showUserError(message) {
    window.showAlert(message);
}

function resetUserScopedState() {
    Object.keys(scrollPositions).forEach(key => delete scrollPositions[key]);
    delete window._dashData;
    // Los módulos con estado propio del usuario (importación, inversiones…) se
    // limpian al oír este evento (BUG-04, BUG-11).
    window.dispatchEvent(new CustomEvent('dbe:user-changed'));
    cargandoResumen = false;
    portfolioResultCache = null;
}

async function applyUserSelection(name, { auto = false, pin, rethrow = false } = {}) {
    if (!name) return;
    if (name === activeUser && pin === undefined) {
        if (!auto) toggleUserOverlay(false);
        return;
    }
    try {
        switchingUser = true;
        await getUserAPI().setCurrentUser({ name, pin });
        activeUser = name;
        localStorage.setItem('currentUser', name);
        setUserLabel(name);
        await loadUserIcon(name);
        toggleUserOverlay(false);
        resetUserScopedState();
        if (typeof hydrateRetencionDividendos === 'function') await hydrateRetencionDividendos();
        switchingUser = false;
        await loadTab('inicio');
    } catch (err) {
        if (rethrow) throw err;
        showUserError(err.message || 'No se pudo seleccionar el usuario');
        toggleUserOverlay(true);
    } finally {
        switchingUser = false;
    }
}

/**
 * Prepara el selector de perfiles y el teclado del PIN.
 * @param {object} [opciones]
 * @param {Function} [opciones.alElegir] - (nombre, { pin, rethrow }) al elegir perfil; por defecto applyUserSelection
 * @param {boolean} [opciones.mostrarAlArrancar=true] - abrir el selector ya
 */
async function initUserSelection({ alElegir, mostrarAlArrancar = true } = {}) {
    if (alElegir) _alElegirUsuario = alElegir;
    updateUserIconUI(DEFAULT_USER_ICON);

    // ── Botón de cambio de usuario en la barra principal ──
    const changeBtn = document.getElementById('changeUserBtn');
    if (changeBtn) {
        changeBtn.addEventListener('click', function () {
            _nfRenderPicker();
            toggleUserOverlay(true);
        });
    }

    // ── PIN numpad ──
    document.querySelectorAll('.nf-numkey[data-num]').forEach(function (btn) {
        btn.addEventListener('click', function () { _nfHandlePinKey(btn.dataset.num); });
    });
    const pinDel = document.getElementById('nfPinDel');
    if (pinDel) pinDel.addEventListener('click', function () { _nfHandlePinKey('del'); });

    // Teclado físico en pantalla PIN
    document.addEventListener('keydown', function (e) {
        const ps = document.getElementById('nfPinScreen');
        if (!ps || ps.hidden) return;
        if (/^[0-9]$/.test(e.key)) _nfHandlePinKey(e.key);
        if (e.key === 'Backspace') _nfHandlePinKey('del');
    });

    // ── Volver desde PIN ──
    const pinBack = document.getElementById('nfPinBackBtn');
    if (pinBack) pinBack.addEventListener('click', function () {
        _pin = { user: null, value: '' };
        _nfShowScreen('nfPickerScreen');
    });

    // ── Gestionar perfiles ──
    const manageBtn = document.getElementById('nfManageBtn');
    if (manageBtn) manageBtn.addEventListener('click', async function () {
        await _nfRenderManage();
        _nfShowScreen('nfManageScreen');
    });

    // ── Volver desde gestión ──
    const manageBack = document.getElementById('nfManageBackBtn');
    if (manageBack) manageBack.addEventListener('click', async function () {
        await _nfRenderPicker();
        _nfShowScreen('nfPickerScreen');
    });

    // ── Crear nuevo usuario ──
    const createBtn   = document.getElementById('userCreateBtn');
    const newUserInput = document.getElementById('newUserName');
    if (createBtn) {
        createBtn.addEventListener('click', async function () {
            const name = (newUserInput?.value || '').trim();
            if (!name) return;
            try {
                await getUserAPI().createUser({ name });
                newUserInput.value = '';
                await _nfRenderManage();
                if (typeof notifySuccess === 'function') notifySuccess(traducir('usuarios.usuarioCreado','Usuario creado').replace('{name}', name));
            } catch (err) {
                showUserError(err.message || 'No se pudo crear el usuario');
            }
        });
    }

    // ── Sesión caducada (401 de la API en modo web): volver al selector ──
    window.addEventListener('dbe:auth-required', function () {
        if (switchingUser) return;
        const overlay = document.getElementById('userOverlay');
        if (overlay && !overlay.hidden) return;
        activeUser = null;
        _nfRenderPicker();
        toggleUserOverlay(true);
    });

    // ── Mostrar picker al arrancar ──
    if (!mostrarAlArrancar) return;
    await _nfRenderPicker();
    toggleUserOverlay(true);
}

