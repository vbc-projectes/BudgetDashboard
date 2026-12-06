module.exports = {
    testEnvironment: 'node',
    setupFiles: ['<rootDir>/tests/jest.setup.js'],
    testTimeout: 10000,
    collectCoverageFrom: [
        'src/**/*.js',
        '!src/migrations/**'
    ],
    coverageThreshold: {
        // Línea base de la auditoría: 46 / 42 (2026-12-05). Al cerrar la pista E
        // (2026-12-06): líneas 76,9 %, funciones 70,1 %, ramas 56,3 %. El umbral
        // queda unos puntos por debajo para que un refactor no lo rompa por poco.
        global: { lines: 74, functions: 67, branches: 53 }
    }
};
