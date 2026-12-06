'use strict';
/**
 * Adaptador común de las rutas finas (ARQ-01): responde con el JSON que devuelve
 * el servicio o pasa el error a errorHandler, que usa err.status (400, 404...).
 *
 *   router.get('/x', responder(req => servicio.leer(req.query)));
 */
module.exports = fn => async (req, res, next) => {
    try { res.json(await fn(req)); } catch (err) { next(err); }
};
