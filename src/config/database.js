const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { AsyncLocalStorage } = require('async_hooks');
const config = require('./config');
const logger = require('../utils/logger');

/*
 * Conexión SQLite compartida detrás de un Proxy (`db`).
 *
 * - Conexión por defecto (`currentDb`): la que usan Electron, los tests, las
 *   tareas en segundo plano y el widget. `__setDbPath` la cambia y cierra la
 *   anterior (Electron, un usuario a la vez).
 * - Conexión por petición (web, ARQ-05): `__runWithDb(conn, fn)` ejecuta `fn`
 *   con otra conexión activa para todo su flujo asíncrono (AsyncLocalStorage).
 *   Así dos navegadores con usuarios distintos no se pisan la BD.
 * - Las conexiones abiertas con `__openDb` se reutilizan por ruta (una por
 *   fichero) y no se cierran mientras el proceso vive.
 */

let currentDb = null;
let currentDbPath = null;
const scope = new AsyncLocalStorage();
const pool = new Map();          // ruta resuelta -> conexión
const pathOf = new WeakMap();    // conexión -> ruta resuelta

function resolveDbPath(dbPath) {
	if (dbPath === ':memory:') return ':memory:';
	if (path.isAbsolute(dbPath)) return dbPath;
	return path.join(process.cwd(), dbPath);
}

function openConnection(resolvedPath) {
	const conn = new sqlite3.Database(resolvedPath);
	conn.run('PRAGMA foreign_keys = ON');
	// Con varias conexiones (una por usuario y la de segundo plano) sobre el
	// mismo fichero, esperar al bloqueo en vez de fallar con SQLITE_BUSY.
	conn.run('PRAGMA busy_timeout = 5000');
	pathOf.set(conn, resolvedPath);
	if (resolvedPath !== ':memory:') {
		logger.debug(`Database connected: ${path.basename(path.dirname(resolvedPath))}/${path.basename(resolvedPath)}`);
	}
	return conn;
}

function initDb(dbPath) {
	currentDbPath = resolveDbPath(dbPath);
	currentDb = openConnection(currentDbPath);
}

async function setDbPath(dbPath) {
	const nextPath = resolveDbPath(dbPath);
	if (nextPath === currentDbPath && currentDb) return;

	const old = currentDb;
	const oldPath = currentDbPath;
	if (old && pool.get(oldPath) === old) {
		// La comparten sesiones web: no se cierra, solo deja de ser la de por defecto.
		currentDb = null;
	} else {
		await new Promise((resolve, reject) => {
			if (!old) return resolve();
			logger.debug(`Database closing: ${path.basename(oldPath)}`);
			old.close(err => (err ? reject(err) : resolve()));
		});
	}

	initDb(nextPath);
}

/** Conexión de la ruta indicada, abierta una sola vez y reutilizada. */
function openDb(dbPath) {
	const resolved = resolveDbPath(dbPath);
	if (resolved === ':memory:') throw new Error('openDb no admite :memory:');
	let conn = pool.get(resolved);
	if (!conn) {
		conn = resolved === currentDbPath && currentDb ? currentDb : openConnection(resolved);
		pool.set(resolved, conn);
	}
	return conn;
}

/** Hace de `dbPath` la conexión por defecto sin cerrar la anterior si está en uso. */
function setDefaultDb(dbPath) {
	const conn = openDb(dbPath);
	if (currentDb && currentDb !== conn && ![...pool.values()].includes(currentDb)) {
		currentDb.close(() => {});
	}
	currentDb = conn;
	currentDbPath = pathOf.get(conn);
}

/** Cierra las conexiones por sesión salvo la de por defecto (apagado y tests). */
async function closePool() {
	const conns = [...new Set(pool.values())].filter(c => c !== currentDb);
	pool.clear();
	await Promise.all(conns.map(c => new Promise(resolve => c.close(() => resolve()))));
}

function runWithDb(conn, fn) {
	return scope.run({ conn }, fn);
}

function getDb() {
	return scope.getStore()?.conn || currentDb;
}

function getDbPath() {
	const conn = scope.getStore()?.conn;
	return conn ? pathOf.get(conn) : currentDbPath;
}

initDb(config.DB_PATH);

const dbProxy = new Proxy({}, {
	get(_target, prop) {
		if (prop === '__setDbPath') return setDbPath;
		if (prop === '__getDbPath') return getDbPath;
		if (prop === '__getDb') return getDb;
		if (prop === '__openDb') return openDb;
		if (prop === '__setDefaultDb') return setDefaultDb;
		if (prop === '__runWithDb') return runWithDb;
		if (prop === '__closePool') return closePool;

		const active = getDb();
		if (!active) {
			throw new Error('Database not initialized');
		}

		const value = active[prop];
		if (typeof value === 'function') {
			return value.bind(active);
		}
		return value;
	}
});

module.exports = dbProxy;
