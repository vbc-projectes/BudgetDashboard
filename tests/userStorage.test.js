/**
 * CAL-11: lo que se guarda en localStorage es de cada usuario.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

function ventana(retencionPorUsuario) {
    const { window } = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'http://localhost/' });
    window.traducir = (k, f) => f || k;
    window.fetch = jest.fn(async () => ({
        ok: true,
        json: async () => ({ value: retencionPorUsuario[window.usuarioActual()] ?? null })
    }));
    // Un solo eval: activeUser y UserStorage son let/const de nivel superior.
    window.eval(['let activeUser = "Ana";', leer('public/js/userStorage.js'), ...['moneda', 'inicio', 'ajustes', 'pwa-ui'].map(n => leer(`public/js/main/${n}.js`)),
        'window.cambiarUsuario = n => { activeUser = n; }; window.usuarioActual = () => activeUser; window.US = UserStorage;'].join('\n;\n'));
    return window;
}

test('la retención de dividendos de un usuario no la hereda otro', async () => {
    const window = ventana({ Ana: 15 }); // Bea no tiene valor en el servidor
    await window.hydrateRetencionDividendos();
    expect(window.getRetencionDividendosPct()).toBe(15);

    window.cambiarUsuario('Bea');
    await window.hydrateRetencionDividendos();
    expect(window.getRetencionDividendosPct()).toBe(0);

    window.cambiarUsuario('Ana');
    expect(window.getRetencionDividendosPct()).toBe(15);
    window.close();
});

test('un valor guardado sin usuario pasa al primero que lo lee, no a los demás', () => {
    const window = ventana({});
    window.localStorage.setItem('importacionBancaria.presets.v1', '[{"id":"1"}]');
    window.US.adoptarLegado('importacionBancaria.presets.v1');
    expect(window.US.get('importacionBancaria.presets.v1')).toBe('[{"id":"1"}]');
    expect(window.localStorage.getItem('importacionBancaria.presets.v1')).toBeNull();

    window.cambiarUsuario('Bea');
    window.US.adoptarLegado('importacionBancaria.presets.v1');
    expect(window.US.get('importacionBancaria.presets.v1')).toBeNull();
    window.close();
});
