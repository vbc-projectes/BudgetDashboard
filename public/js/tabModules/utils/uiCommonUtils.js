(function initTabUiCommonUtils(global) {
    if (global.TabUiCommonUtils) return;

    function getText(key, fallback) {
        return typeof global.traducir === 'function' ? global.traducir(key, fallback || key) : (fallback || key);
    }

    function formatCurrencyNoConvert(monto) {
        return global.formatCurrency(monto, { convert: false });
    }

    function parseLocaleAmount(str) {
        if (!str) return 0;
        let cleaned = String(str).replace(/[^\d.,-]/g, '');
        const lastComma = cleaned.lastIndexOf(',');
        const lastDot = cleaned.lastIndexOf('.');
        if (lastComma > lastDot) {
            cleaned = cleaned.replace(/\./g, '').replace(',', '.');
        } else {
            cleaned = cleaned.replace(/,/g, '');
        }
        return parseFloat(cleaned) || 0;
    }

    /**
     * Sub-pestañas de una pestaña: botones `.subtab-btn[data-target]` que muestran
     * el panel `.subtab` con ese id y ocultan los demás. Activa el primer botón.
     */
    function initSubtabs(rootSelector) {
        const botones = document.querySelectorAll(`${rootSelector} .subtab-btn`);
        const paneles = document.querySelectorAll(`${rootSelector} .subtab`);
        botones.forEach(btn => {
            btn.addEventListener('click', () => {
                botones.forEach(b => b.classList.remove('active'));
                paneles.forEach(p => { p.style.display = 'none'; });
                btn.classList.add('active');
                document.getElementById(btn.dataset.target).style.display = 'block';
            });
        });
        if (botones.length > 0) botones[0].classList.add('active');
    }

    // Un único listener de idioma para todos los interruptores "mostrar antiguos";
    // cada pestaña registra (y sustituye al volver a cargarse) su función de refresco.
    const refrescosIdioma = new Map();
    let escuchandoIdioma = false;

    /**
     * Interruptor "Mostrar/Ocultar antiguos" compartido por varias tablas.
     * @param {Object} cfg
     * @param {string}   cfg.flag      nombre de la variable global (window[flag]) que leen los managers
     * @param {string[]} cfg.checkIds  ids de los checkbox
     * @param {string[]} cfg.labelIds  ids de las etiquetas
     * @param {{loadData: Function}} cfg.manager  se recarga al cambiar
     * @param {string}   cfg.i18nPrefix  sección de traducciones con mostrarAntiguos/ocultarAntiguos
     */
    function initOldToggle({ flag, checkIds, labelIds, manager, i18nPrefix }) {
        global[flag] = false;
        const checks = checkIds.map(id => document.getElementById(id)).filter(Boolean);
        const labels = labelIds.map(id => document.getElementById(id)).filter(Boolean);
        if (!checks.length) return;

        const refrescar = () => {
            const mostrar = getText(`${i18nPrefix}.mostrarAntiguos`, 'Mostrar antiguos');
            const ocultar = getText(`${i18nPrefix}.ocultarAntiguos`, 'Ocultar antiguos');
            checks.forEach(chk => { chk.checked = global[flag]; });
            labels.forEach(lbl => { lbl.textContent = global[flag] ? ocultar : mostrar; });
        };
        checks.forEach(chk => {
            chk.addEventListener('change', () => {
                global[flag] = chk.checked;
                refrescar();
                manager.loadData();
            });
        });
        refrescar();

        refrescosIdioma.set(flag, refrescar);
        if (!escuchandoIdioma) {
            escuchandoIdioma = true;
            document.addEventListener('idiomaActualizado', () => refrescosIdioma.forEach(fn => fn()));
        }
    }

    global.TabUiCommonUtils = {
        getText,
        initSubtabs,
        initOldToggle,
        formatCurrencyNoConvert,
        parseLocaleAmount
    };
}(window));
