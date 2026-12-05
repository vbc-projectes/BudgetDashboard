module.exports = {
    testEnvironment: 'node',
    setupFiles: ['<rootDir>/tests/jest.setup.js'],
    testTimeout: 10000,
    collectCoverageFrom: [
        'src/**/*.js',
        '!src/migrations/**'
    ],
    coverageThreshold: {
        // Línea base medida en la auditoría (2026-12-05). Subir según mejore.
        global: { lines: 46, functions: 42 }
    }
};
