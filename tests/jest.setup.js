process.env.DB_PATH = ':memory:';
process.env.NODE_ENV = 'test';
// Sin el ruido de los logs de info (migraciones, servicios) salvo que un test pida otro nivel.
process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'warn';
