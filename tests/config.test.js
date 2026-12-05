/**
 * CAL-13: la configuración sale de config.js (único lector de process.env).
 */
const path = require('path');

function conEntorno(env, fn) {
    const antes = { ...process.env };
    Object.assign(process.env, env);
    try {
        let resultado;
        jest.isolateModules(() => { resultado = fn(); });
        return resultado;
    } finally {
        for (const k of Object.keys(process.env)) if (!(k in antes)) delete process.env[k];
        Object.assign(process.env, antes);
    }
}

test('USERS_ROOT relativo se resuelve una vez, contra el directorio de trabajo', () => {
    const { config, userManager } = conEntorno({ USERS_ROOT: 'datos/usuarios' }, () => ({
        config: require('../src/config/config'),
        userManager: require('../src/config/userManager')
    }));
    expect(config.USERS_ROOT).toBe(path.resolve(process.cwd(), 'datos/usuarios'));
    expect(userManager.USERS_ROOT).toBe(config.USERS_ROOT);
});

test('LOG_LEVEL=silent no emite nada (antes caía a info)', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
        const logger = conEntorno({ LOG_LEVEL: 'silent' }, () => require('../src/utils/logger'));
        logger.info('x');
        logger.error('y');
        expect(log).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
        expect(logger.enabled('error')).toBe(false);
    } finally {
        log.mockRestore();
        error.mockRestore();
    }
});

test('WIDGET_TOKEN y VAPID_* están en config', () => {
    const config = conEntorno({ WIDGET_TOKEN: 't', VAPID_SUBJECT: 'mailto:a@b.c' }, () => require('../src/config/config'));
    expect(config.WIDGET_TOKEN).toBe('t');
    expect(config.VAPID_SUBJECT).toBe('mailto:a@b.c');
});
