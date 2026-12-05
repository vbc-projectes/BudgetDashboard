'use strict';
/**
 * tests/routes.test.js
 * Unit tests for route handlers and middleware.
 * Uses jest.doMock + jest.resetModules to isolate each route file.
 */

// ── Helpers ──────────────────────────────────────────────────────────────────

function mockRes() {
    const res = {
        json: jest.fn().mockReturnThis(),
        send: jest.fn().mockReturnThis(),
        status: jest.fn().mockReturnThis(),
        sendStatus: jest.fn().mockReturnThis(),
        header: jest.fn().mockReturnThis(),
        setTimeout: jest.fn(),
        headersSent: false
    };
    return res;
}

/** Build a router mock that captures handlers keyed by "METHOD /path" */
function makeRouterCapture() {
    const captured = {};
    const router = {
        get(path, handler)  { captured[`GET ${path}`]  = handler; return this; },
        post(path, handler) { captured[`POST ${path}`] = handler; return this; },
        put(path, handler)  { captured[`PUT ${path}`]  = handler; return this; },
        delete(path, handler) { captured[`DELETE ${path}`] = handler; return this; },
        use() { return this; }
    };
    return { router, captured };
}

// ── middleware/index.js ───────────────────────────────────────────────────────

describe('middleware', () => {
    afterEach(() => {
        jest.resetModules();
        jest.clearAllMocks();
    });

    function loadMiddleware(nodeEnv = 'test') {
        jest.doMock('../src/config/config', () => ({
            CORS_ORIGIN: '*',
            REQUEST_TIMEOUT: 5000,
            NODE_ENV: nodeEnv
        }));
        return require('../src/middleware/index');
    }

    test('securityMiddleware sets CORS headers and calls next for non-OPTIONS', () => {
        const { securityMiddleware } = loadMiddleware();
        const req = { method: 'GET', secure: false, headers: {} };
        const res = mockRes();
        const next = jest.fn();
        securityMiddleware(req, res, next);
        expect(res.header).toHaveBeenCalled();
        expect(next).toHaveBeenCalled();
        expect(res.sendStatus).not.toHaveBeenCalled();
    });

    test('securityMiddleware sends 200 for OPTIONS and does not call next', () => {
        const { securityMiddleware } = loadMiddleware();
        const req = { method: 'OPTIONS', secure: false, headers: {} };
        const res = mockRes();
        const next = jest.fn();
        securityMiddleware(req, res, next);
        expect(res.sendStatus).toHaveBeenCalledWith(200);
        expect(next).not.toHaveBeenCalled();
    });

    test('timeoutMiddleware calls next and registers a timeout handler', () => {
        const { timeoutMiddleware } = loadMiddleware();
        let timeoutCb;
        const req = {};
        const res = { ...mockRes(), setTimeout: jest.fn((ms, cb) => { timeoutCb = cb; }) };
        const next = jest.fn();
        timeoutMiddleware(req, res, next);
        expect(res.setTimeout).toHaveBeenCalledWith(5000, expect.any(Function));
        expect(next).toHaveBeenCalled();
        // Trigger the timeout callback to cover that branch
        timeoutCb();
        expect(res.status).toHaveBeenCalledWith(408);
    });

    test('errorHandler returns 500 JSON in production (no stack)', () => {
        const { errorHandler } = loadMiddleware('production');
        const err = new Error('something broke');
        const res = mockRes();
        errorHandler(err, {}, res, jest.fn());
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ error: 'something broke' })
        );
    });

    test('notFoundHandler returns 404 JSON', () => {
        const { notFoundHandler } = loadMiddleware();
        const res = mockRes();
        notFoundHandler({}, res);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ error: 'Ruta no encontrada' })
        );
    });
});

// ── routes/dashboard.js ───────────────────────────────────────────────────────

describe('dashboard routes', () => {
    afterEach(() => {
        jest.resetModules();
        jest.clearAllMocks();
    });

    function loadDashboardRoutes(overrides = {}) {
        const { router, captured } = makeRouterCapture();
        jest.doMock('express', () => ({ Router: () => router }));
        jest.doMock('../src/services/dashboardService', () => ({
            getDashboardData:          jest.fn().mockResolvedValue({ total: 0 }),
            getDashboardRealData:      jest.fn().mockResolvedValue({ real: true }),
            getDashboardRangoFechas:   jest.fn().mockResolvedValue({ min: '2025-01', max: '2025-12' }),
            getImpuestosMes:           jest.fn().mockResolvedValue([]),
            getImpuestosMesReal:       jest.fn().mockResolvedValue([]),
            getAhorrosMes:             jest.fn().mockResolvedValue([]),
            getAhorrosMesReal:         jest.fn().mockResolvedValue([]),
            getCategoriasPeriodo:      jest.fn().mockResolvedValue({}),
            getCategoriasPeriodoReal:  jest.fn().mockResolvedValue({}),
            getGastosCategoriaMes:     jest.fn().mockResolvedValue({}),
            getGastosCategoriaMesReal: jest.fn().mockResolvedValue({}),
            getResumenPeriodos:        jest.fn().mockResolvedValue({}),
            ...overrides
        }));
        require('../src/routes/dashboard');
        return captured;
    }

    const q = { query: {}, body: {} };

    test('GET /dashboard returns getDashboardData result', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes(); const next = jest.fn();
        await c['GET /dashboard'](q, res, next);
        expect(res.json).toHaveBeenCalledWith({ total: 0 });
        expect(next).not.toHaveBeenCalled();
    });

    test('GET /dashboard calls next on service error', async () => {
        const err = new Error('db fail');
        const c = loadDashboardRoutes({ getDashboardData: jest.fn().mockRejectedValue(err) });
        const res = mockRes(); const next = jest.fn();
        await c['GET /dashboard'](q, res, next);
        expect(next).toHaveBeenCalledWith(err);
    });

    test('GET /dashboard-real returns getDashboardRealData result', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes();
        await c['GET /dashboard-real'](q, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({ real: true });
    });

    test('GET /dashboard-rango-fechas returns range data', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes();
        await c['GET /dashboard-rango-fechas'](q, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({ min: '2025-01', max: '2025-12' });
    });

    test('GET /impuestos-mes passes query params to service', async () => {
        const c = loadDashboardRoutes();
        const svc = require('../src/services/dashboardService');
        const req = { query: { desde: '2025-01-01', hasta: '2025-03-31' } };
        const res = mockRes();
        await c['GET /impuestos-mes'](req, res, jest.fn());
        expect(svc.getImpuestosMes).toHaveBeenCalledWith('2025-01-01', '2025-03-31');
    });

    test('GET /impuestos-mes-real calls getImpuestosMesReal', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes();
        await c['GET /impuestos-mes-real'](q, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith([]);
    });

    test('GET /ahorros-mes calls getAhorrosMes', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes();
        await c['GET /ahorros-mes'](q, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith([]);
    });

    test('GET /ahorros-mes-real calls getAhorrosMesReal', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes();
        await c['GET /ahorros-mes-real'](q, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith([]);
    });

    test('GET /categorias-periodo calls getCategoriasPeriodo', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes();
        await c['GET /categorias-periodo'](q, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({});
    });

    test('GET /categorias-periodo-real calls getCategoriasPeriodoReal', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes();
        await c['GET /categorias-periodo-real'](q, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({});
    });

    test('GET /gastos-categoria-mes calls getGastosCategoriaMes', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes();
        await c['GET /gastos-categoria-mes'](q, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({});
    });

    test('GET /gastos-categoria-mes-real calls getGastosCategoriaMesReal', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes();
        await c['GET /gastos-categoria-mes-real'](q, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({});
    });

    test('GET /resumen-periodos calls getResumenPeriodos', async () => {
        const c = loadDashboardRoutes();
        const res = mockRes();
        await c['GET /resumen-periodos'](q, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({});
    });
});

// ── routes/categorias.js ──────────────────────────────────────────────────────

describe('categorias routes', () => {
    afterEach(() => {
        jest.resetModules();
        jest.clearAllMocks();
    });

    function loadCategoriasRoutes(dbAllImpl, dbRunImpl) {
        const { router, captured } = makeRouterCapture();
        jest.doMock('express', () => ({ Router: () => router }));
        jest.doMock('../src/config/database', () => ({}));
        jest.doMock('../src/utils/dbHelpers', () => ({
            dbAll: dbAllImpl || jest.fn().mockResolvedValue([]),
            dbRun: dbRunImpl || jest.fn().mockResolvedValue()
        }));
        require('../src/routes/categorias');
        return captured;
    }

    test('GET /categorias returns {gastos, ingresos, impuestos}', async () => {
        const c = loadCategoriasRoutes();
        const res = mockRes();
        await c['GET /categorias']({}, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({ gastos: [], ingresos: [], impuestos: [] });
    });

    test('GET /categorias calls next on error', async () => {
        const err = new Error('db fail');
        const c = loadCategoriasRoutes(jest.fn().mockRejectedValue(err));
        const res = mockRes(); const next = jest.fn();
        await c['GET /categorias']({}, res, next);
        expect(next).toHaveBeenCalledWith(err);
    });

    test('POST /add/categoria rejects missing nombre', async () => {
        const c = loadCategoriasRoutes();
        const res = mockRes(); const next = jest.fn();
        await c['POST /add/categoria']({ body: {} }, res, next);
        // Adaptador fino (D1): el 400 lo pone errorHandler a partir de err.status.
        expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 400, message: 'Nombre y tipo son requeridos' }));
        expect(res.json).not.toHaveBeenCalled();
    });

    test('POST /add/categoria rejects invalid tipo', async () => {
        const c = loadCategoriasRoutes();
        const res = mockRes(); const next = jest.fn();
        await c['POST /add/categoria']({ body: { nombre: 'Test', tipo: 'otro' } }, res, next);
        expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
    });

    test('POST /add/categoria inserts and returns success', async () => {
        const c = loadCategoriasRoutes();
        const res = mockRes();
        await c['POST /add/categoria']({ body: { nombre: 'Electricidad', tipo: 'gasto' } }, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    });

    test('POST /add/categoria returns 400 on UNIQUE constraint', async () => {
        const uniqueErr = new Error('UNIQUE constraint failed');
        const c = loadCategoriasRoutes(undefined, jest.fn().mockRejectedValue(uniqueErr));
        const res = mockRes(); const next = jest.fn();
        await c['POST /add/categoria']({ body: { nombre: 'Luz', tipo: 'gasto' } }, res, next);
        expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 400, message: 'La categoría ya existe para este tipo' }));
    });

    test('POST /update/categoria rejects missing id', async () => {
        const c = loadCategoriasRoutes();
        const res = mockRes(); const next = jest.fn();
        await c['POST /update/categoria']({ body: { nombre: 'Nuevo' } }, res, next);
        expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
    });

    test('POST /update/categoria updates and returns success', async () => {
        const c = loadCategoriasRoutes();
        const res = mockRes();
        await c['POST /update/categoria']({ body: { id: 1, nombre: 'Nuevo' } }, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    });

    test('POST /delete/categoria rejects missing id', async () => {
        const c = loadCategoriasRoutes();
        const res = mockRes(); const next = jest.fn();
        await c['POST /delete/categoria']({ body: {} }, res, next);
        expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
    });

    test('POST /delete/categoria deletes and returns success', async () => {
        const c = loadCategoriasRoutes();
        const res = mockRes();
        await c['POST /delete/categoria']({ body: { id: 5 } }, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    });
});

// ── routes/users.js ──────────────────────────────────────────────────────────

describe('users routes', () => {
    afterEach(() => {
        jest.resetModules();
        jest.clearAllMocks();
    });

    function loadUsersRoutes(overrides = {}) {
        const { router, captured } = makeRouterCapture();
        jest.doMock('express', () => ({ Router: () => router }));
        jest.doMock('../src/config/database', () => ({
            __setDbPath: jest.fn().mockResolvedValue(),
            __setDefaultDb: jest.fn()
        }));
        jest.doMock('../src/database/migrationRunner', () => ({
            runMigrations: jest.fn().mockResolvedValue()
        }));
        jest.doMock('../src/middleware/session', () => ({
            setSessionCookie: jest.fn(),
            clearSessionCookie: jest.fn(),
            bindUserDb: jest.fn().mockResolvedValue({})
        }));
        jest.doMock('../src/services/userAuth', () => ({
            checkPin: jest.fn(),
            assertProfileAccess: jest.fn()
        }));
        jest.doMock('../src/config/userManager', () => ({
            normalizeUserName: jest.fn(n => n || 'TestUser'),
            listUsers:         jest.fn().mockReturnValue(['TestUser']),
            ensureUserFolders: jest.fn().mockReturnValue({ dbPath: '/path/db.sqlite' }),
            readLastUser:      jest.fn().mockReturnValue('TestUser'),
            saveLastUser:      jest.fn(),
            publicProfile:     jest.fn().mockReturnValue({ icon: 'default', hasPin: false }),
            hasUserPin:        jest.fn().mockReturnValue(false),
            setUserIcon:       jest.fn().mockReturnValue({ icon: '⭐' }),
            ...overrides
        }));
        require('../src/routes/users');
        return captured;
    }

    test('GET /users returns users list and currentUser', () => {
        const c = loadUsersRoutes();
        const res = mockRes();
        c['GET /users']({}, res);
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ users: ['TestUser'] })
        );
    });

    test('GET /users/current returns currentUser', () => {
        const c = loadUsersRoutes();
        const res = mockRes();
        c['GET /users/current']({ user: 'TestUser' }, res);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ name: 'TestUser' }));
    });

    test('POST /users/create creates folders and returns success', async () => {
        const c = loadUsersRoutes();
        const res = mockRes();
        await c['POST /users/create']({ body: { name: 'Carlos' } }, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    });

    test('POST /users/create calls next on error', async () => {
        const err = new Error('invalid name');
        const c = loadUsersRoutes({ normalizeUserName: jest.fn().mockImplementation(() => { throw err; }) });
        const res = mockRes(); const next = jest.fn();
        await c['POST /users/create']({ body: {} }, res, next);
        expect(next).toHaveBeenCalledWith(err);
    });

    test('POST /users/select switches DB and sets active user', async () => {
        const c = loadUsersRoutes();
        const res = mockRes();
        await c['POST /users/select']({ body: { name: 'Laura' } }, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    });

    test('GET /users/profile returns user profile', async () => {
        const c = loadUsersRoutes();
        const res = mockRes();
        await c['GET /users/profile']({ query: { name: 'Carlos' } }, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ profile: { icon: 'default', hasPin: false } }));
    });

    test.each(['', '<img src=x onerror=alert(1)>'])('POST /users/icon rechaza %j con un error 400', async (icon) => {
        const c = loadUsersRoutes();
        const res = mockRes();
        const next = jest.fn();
        await c['POST /users/icon']({ body: { name: 'Carlos', icon } }, res, next);
        expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
        expect(res.json).not.toHaveBeenCalled();
    });

    test('POST /users/icon sets icon and returns profile', async () => {
        const c = loadUsersRoutes();
        const res = mockRes();
        await c['POST /users/icon']({ body: { name: 'Carlos', icon: '⭐' } }, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, profile: { icon: 'default', hasPin: false } }));
    });
});

// ── routes/hucha.js ──────────────────────────────────────────────────────────

describe('hucha routes', () => {
    afterEach(() => {
        jest.resetModules();
        jest.clearAllMocks();
    });

    function loadHuchaRoutes() {
        const { router, captured } = makeRouterCapture();
        jest.doMock('express', () => ({ Router: () => router }));
        const mockHuchaService = {
            getAll: jest.fn().mockResolvedValue([]),
            add:    jest.fn().mockResolvedValue(),
            update: jest.fn().mockResolvedValue(),
            delete: jest.fn().mockResolvedValue()
        };
        const mockSubHuchaService = {
            getAll:  jest.fn().mockResolvedValue([]),
            add:     jest.fn().mockResolvedValue(),
            update:  jest.fn().mockResolvedValue(),
            delete:  jest.fn().mockResolvedValue(),
            getMeta: jest.fn().mockResolvedValue({})
        };
        jest.doMock('../src/services/HuchaService',    () => jest.fn(() => mockHuchaService));
        jest.doMock('../src/services/SubHuchaService', () => jest.fn(() => mockSubHuchaService));
        require('../src/routes/hucha');
        return { captured, mockHuchaService, mockSubHuchaService };
    }

    test('GET /hucha returns huchaService.getAll result', async () => {
        const { captured } = loadHuchaRoutes();
        const res = mockRes();
        await captured['GET /hucha']({}, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith([]);
    });

    test('POST /add/hucha adds and returns success', async () => {
        const { captured } = loadHuchaRoutes();
        const res = mockRes();
        await captured['POST /add/hucha']({ body: { nombre: 'Vacaciones' } }, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({ success: true });
    });

    test('POST /update/hucha updates and returns success', async () => {
        const { captured } = loadHuchaRoutes();
        const res = mockRes();
        await captured['POST /update/hucha']({ body: { id: 1, nombre: 'Viaje' } }, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({ success: true });
    });

    test('POST /delete/hucha deletes and returns success', async () => {
        const { captured } = loadHuchaRoutes();
        const res = mockRes();
        await captured['POST /delete/hucha']({ body: { id: 1 } }, res, jest.fn());
        expect(res.json).toHaveBeenCalledWith({ success: true });
    });
});
