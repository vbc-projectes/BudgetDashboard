const config = require('../config/config');
const { CSP } = require('../config/csp');

/**
 * Middleware de seguridad y CORS
 */
function securityMiddleware(req, res, next) {
    res.header('Access-Control-Allow-Origin', config.CORS_ORIGIN);
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    // La misma política va en el <meta> de index.html para Electron (src/config/csp.js)
    res.header('Content-Security-Policy', CSP);

    if (req.method === 'OPTIONS') {
        res.sendStatus(200);
    } else {
        next();
    }
}

/**
 * Middleware de timeout
 */
function timeoutMiddleware(req, res, next) {
    // Rutas que dependen de proveedores externos lentos (Yahoo Finance con varios
    // sufijos de ticker candidatos) pueden seguir trabajando después de que este
    // timeout ya haya respondido. Sin este guard, esa respuesta tardía lanza
    // ERR_HTTP_HEADERS_SENT (visible en logs como ruido constante) en vez de
    // simplemente descartarse — la conexión al cliente ya se cerró de todos modos.
    const originalJson = res.json.bind(res);
    res.json = (body) => (res.headersSent ? res : originalJson(body));
    const originalSend = res.send.bind(res);
    res.send = (body) => (res.headersSent ? res : originalSend(body));

    res.setTimeout(config.REQUEST_TIMEOUT, () => {
        if (res.headersSent) return;
        res.status(408).json({ error: 'Request timeout' });
    });
    next();
}

/**
 * Middleware de manejo de errores global
 */
function errorHandler(err, req, res, next) {
    const logger = require('../utils/logger');
    logger.error(`${req.method} ${req.path} — ${err.message}`);
    if (config.NODE_ENV !== 'production') logger.debug(err.stack);
    if (res.headersSent) {
        // Response already sent (e.g. the request timeout already replied with 408).
        // Delegate to Express's default handler instead of trying to send again.
        return next(err);
    }
    // Los errores de validación llevan err.status (4xx); el resto es un 500.
    const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
    res.status(status).json({
        error: err.message || 'Internal server error',
        code: typeof err.code === 'string' && /^[A-Z_]+$/.test(err.code) ? err.code : undefined,
        details: config.NODE_ENV === 'development' ? err.stack : undefined
    });
}

/**
 * Middleware para rutas no encontradas
 */
function notFoundHandler(req, res) {
    res.status(404).json({ error: 'Ruta no encontrada' });
}

module.exports = {
    securityMiddleware,
    timeoutMiddleware,
    errorHandler,
    notFoundHandler
};
