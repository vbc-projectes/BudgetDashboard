'use strict';

/**
 * Minimal structured logger.
 * El nivel sale de config.LOG_LEVEL (silent|error|warn|info|debug; por defecto info).
 */

const { LOG_LEVEL } = require('../config/config');

const LEVELS = { silent: -1, error: 0, warn: 1, info: 2, debug: 3 };
const currentLevel = LEVELS[LOG_LEVEL] ?? LEVELS.info;

function stamp(level) {
    return `[${level.toUpperCase().padEnd(5)}] ${new Date().toISOString()}`;
}

function emit(level, args) {
    if (LEVELS[level] > currentLevel) return;
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    fn(stamp(level), ...args);
}

const logger = {
    error: (...a) => emit('error', a),
    warn:  (...a) => emit('warn',  a),
    info:  (...a) => emit('info',  a),
    debug: (...a) => emit('debug', a),
    /** ¿Se emiten los mensajes de este nivel? */
    enabled: (level) => (LEVELS[level] ?? LEVELS.debug) <= currentLevel,
};

module.exports = logger;
