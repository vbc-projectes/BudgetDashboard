jest.mock('express', () => ({
    Router: () => ({
        stack: [],
        post(path, handler) {
            this.stack.push({
                route: {
                    path,
                    methods: { post: true },
                    stack: [{ handle: handler }]
                }
            });
            return this;
        }
    })
}), { virtual: true });

// Mock DB dependencies added to routeFactory for transaction support
jest.mock('../src/config/database', () => ({ __getDb: () => ({}) }), { virtual: false });
jest.mock('../src/utils/dbHelpers', () => ({
    dbRun: jest.fn().mockResolvedValue()
}), { virtual: false });

const { createEntityRoutes } = require('../src/routes/routeFactory');

function findRoute(router, path, method) {
    return router.stack.find(layer => layer.route && layer.route.path === path && layer.route.methods[method]);
}

describe('routeFactory', () => {
    test('add/delete/update routes call services', async () => {
        const puntualService = {
            add: jest.fn().mockResolvedValue(),
            delete: jest.fn().mockResolvedValue(),
            update: jest.fn().mockResolvedValue()
        };
        const mensualService = {
            add: jest.fn().mockResolvedValue(),
            delete: jest.fn().mockResolvedValue(),
            update: jest.fn().mockResolvedValue()
        };

        const router = createEntityRoutes('gasto', puntualService, mensualService);

        const res = {
            sendStatus: jest.fn(),
            json: jest.fn(),
            status: jest.fn().mockReturnThis()
        };

        const addRoute = findRoute(router, '/add/gasto_puntual', 'post');
        await addRoute.route.stack[0].handle({ body: { foo: 'bar' } }, res);
        expect(puntualService.add).toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith({ success: true });

        const updateRoute = findRoute(router, '/update/gasto_puntual', 'post');
        await updateRoute.route.stack[0].handle({ body: { id: 1 } }, res);
        expect(puntualService.update).toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith({ success: true });

        const deleteRoute = findRoute(router, '/delete/gasto_puntual', 'post');
        await deleteRoute.route.stack[0].handle({ body: { id: 1 } }, res);
        expect(puntualService.delete).toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith({ success: true });

        const addMensual = findRoute(router, '/add/gasto_mensual', 'post');
        await addMensual.route.stack[0].handle({ body: { foo: 'bar' } }, res);
        expect(mensualService.add).toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith({ success: true });

        const updateMensual = findRoute(router, '/update/gasto_mensual', 'post');
        await updateMensual.route.stack[0].handle({ body: { id: 2 } }, res);
        expect(mensualService.update).toHaveBeenCalled();

        const deleteMensual = findRoute(router, '/delete/gasto_mensual', 'post');
        await deleteMensual.route.stack[0].handle({ body: { id: 2 } }, res);
        expect(mensualService.delete).toHaveBeenCalled();
    });

    test('import route handles empty payload', async () => {
        const puntualService = { add: jest.fn() };
        const mensualService = { add: jest.fn() };
        const router = createEntityRoutes('gasto', puntualService, mensualService);

        const res = {
            json: jest.fn(),
            status: jest.fn().mockReturnThis()
        };

        const importRoute = findRoute(router, '/import/gasto_puntual', 'post');
        await importRoute.route.stack[0].handle({ body: { datos: [] } }, res);
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({ error: 'No hay datos para importar' });
    });

    test('import route succeeds with valid items in a transaction', async () => {
        const { dbRun } = require('../src/utils/dbHelpers');
        dbRun.mockClear();

        const puntualService = { add: jest.fn().mockResolvedValue() };
        const mensualService = { add: jest.fn() };
        const router = createEntityRoutes('gasto', puntualService, mensualService);

        const res = {
            json: jest.fn(),
            status: jest.fn().mockReturnThis()
        };

        const validItem = { monto: 10, fecha: '2024-05', descripcion: 'test' };
        const importRoute = findRoute(router, '/import/gasto_puntual', 'post');
        await importRoute.route.stack[0].handle({ body: { datos: [validItem] } }, res);

        expect(dbRun).toHaveBeenCalledWith(expect.anything(), 'BEGIN');
        expect(dbRun).toHaveBeenCalledWith(expect.anything(), 'COMMIT');
        expect(puntualService.add).toHaveBeenCalledTimes(1);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, exitosos: 1 }));
    });

    test('import route rolls back on validation error', async () => {
        const { dbRun } = require('../src/utils/dbHelpers');
        dbRun.mockClear();

        const puntualService = { add: jest.fn() };
        const mensualService = { add: jest.fn() };
        const router = createEntityRoutes('gasto', puntualService, mensualService);

        const res = {
            json: jest.fn(),
            status: jest.fn().mockReturnThis()
        };

        const badItem = { monto: -5, fecha: '2024-13-01', descripcion: 'bad' };
        const importRoute = findRoute(router, '/import/gasto_puntual', 'post');
        await importRoute.route.stack[0].handle({ body: { datos: [badItem] } }, res);

        expect(dbRun).toHaveBeenCalledWith(expect.anything(), 'ROLLBACK');
        expect(res.status).toHaveBeenCalledWith(400);
    });
});
