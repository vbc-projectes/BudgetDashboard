// Genera una base de datos de muestra aplicando las migraciones reales, de modo
// que el esquema nunca se desvía del de la aplicación (DUP-17).
//
// Uso: node scripts/generate_sample_db.js [ruta]
//      (por defecto ./finanzas.sample.db; se sobrescribe si existe)
const fs = require('fs');
const path = require('path');

const outPath = path.resolve(process.argv[2] || 'finanzas.sample.db');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
if (fs.existsSync(outPath)) fs.unlinkSync(outPath);

// database.js abre la conexión al cargarse: la ruta tiene que estar puesta antes.
process.env.DB_PATH = outPath;
const db = require('../src/config/database');
const { runMigrations } = require('../src/database/migrationRunner');
const { dbRun, dbAll } = require('../src/utils/dbHelpers');

const fecha = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const mes = (y, m) => `${y}-${String(m).padStart(2, '0')}`;

const CATEGORIAS = [
  ['Housing', 'gasto'], ['Groceries', 'gasto'], ['Transport', 'gasto'], ['Health', 'gasto'],
  ['Leisure', 'gasto'], ['Subscriptions', 'gasto'], ['Education', 'gasto'],
  ['Salary', 'ingreso'], ['Freelance', 'ingreso'], ['Investments', 'ingreso'],
  ['Dividends', 'ingreso'], ['Sales', 'ingreso'],
  ['Withholding', 'impuestos'], ['VAT', 'impuestos'], ['Other', 'impuestos']
];

async function insertar(tabla, filas) {
  for (const fila of filas) {
    const cols = Object.keys(fila);
    await dbRun(db, `INSERT INTO ${tabla} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, Object.values(fila));
  }
}

async function seed() {
  await runMigrations();

  for (const [nombre, tipo] of CATEGORIAS) {
    await dbRun(db, 'INSERT INTO categorias (nombre, tipo) VALUES (?, ?)', [nombre, tipo]);
  }
  const rows = await dbAll(db, 'SELECT id, nombre, tipo FROM categorias');
  const cat = Object.fromEntries(rows.map(r => [`${r.tipo}:${r.nombre}`, r.id]));
  const desde = mes(2024, 1);
  const hasta = mes(2026, 12);

  await insertar('gastos_mensuales', [
    ['Rent', 1050, 'Housing'], ['Groceries', 420, 'Groceries'], ['Public transport', 95, 'Transport'],
    ['Health insurance', 180, 'Health'], ['Digital subscriptions', 38, 'Subscriptions']
  ].map(([descripcion, monto, c]) => ({ descripcion, monto, categoria_id: cat[`gasto:${c}`], desde, hasta })));

  await insertar('ingresos_mensuales', [
    ['Primary salary', 3200, 3800, 'Salary'], ['Retainer freelance', 750, 900, 'Freelance']
  ].map(([descripcion, monto, bruto, c]) => ({ descripcion, monto, bruto, categoria_id: cat[`ingreso:${c}`], desde, hasta })));

  await insertar('impuestos_mensuales', [
    ['Salary withholding', 420, 'Withholding'], ['Services VAT', 120, 'VAT']
  ].map(([descripcion, monto, c]) => ({ descripcion, monto, categoria_id: cat[`impuestos:${c}`], desde, hasta })));

  await insertar('gastos_puntuales', [
    [fecha(2024, 2, 15), 'Car repair', 620, 'Transport'], [fecha(2024, 6, 20), 'Summer trip', 1200, 'Leisure'],
    [fecha(2025, 1, 10), 'Online course', 250, 'Education'], [fecha(2025, 9, 5), 'New glasses', 180, 'Health'],
    [fecha(2026, 3, 8), 'Kitchen remodel', 1450, 'Housing']
  ].map(([f, descripcion, monto, c]) => ({ fecha: f, descripcion, monto, categoria_id: cat[`gasto:${c}`] })));

  await insertar('ingresos_puntuales', [
    [fecha(2024, 4, 5), 'Special project', 1600, 1900, 'Freelance'], [fecha(2025, 7, 12), 'Equipment sale', 820, 820, 'Sales'],
    [fecha(2026, 6, 30), 'Performance bonus', 2400, 2800, 'Salary']
  ].map(([f, descripcion, monto, bruto, c]) => ({ fecha: f, descripcion, monto, bruto, categoria_id: cat[`ingreso:${c}`] })));

  await insertar('impuestos_puntuales', [
    [fecha(2024, 4, 30), 'Quarterly VAT payment', 380, 'VAT'], [fecha(2025, 10, 15), 'Tax adjustment', 540, 'Other']
  ].map(([f, descripcion, monto, c]) => ({ fecha: f, descripcion, monto, categoria_id: cat[`impuestos:${c}`] })));

  await insertar('hucha', [
    { concepto: 'Vacation savings', cantidad: 600 }, { concepto: 'Emergency fund', cantidad: 1500 }, { concepto: 'Laptop goal', cantidad: 900 }
  ]);

  await insertar('cuenta_remunerada', [{
    descripcion: 'Premium savings account', monto: 12000, aportacion_mensual: 200, interes: 2.8,
    interes_generado: 680, categoria_id: cat['ingreso:Investments'], desde, hasta
  }]);

  // Tickers ficticios: la app no encontrará cotización y mostrará el precio de compra.
  await insertar('operaciones_bolsa', [
    { ticker: 'TNV', empresa: 'TechNova', tipo: 'compra', fecha: fecha(2024, 3, 1), cantidad: 28, precio_unitario: 145.5, comision: 0 },
    { ticker: 'GRD', empresa: 'GreenGrid', tipo: 'compra', fecha: fecha(2024, 9, 1), cantidad: 42, precio_unitario: 88.3, comision: 0 }
  ]);

  await insertar('gastos_reales', [
    [fecha(2026, 1, 12), 'Restaurant', 48.5, 'Leisure'], [fecha(2026, 2, 2), 'Fuel', 74.2, 'Transport'],
    [fecha(2026, 2, 18), 'Pharmacy', 32.1, 'Health']
  ].map(([f, descripcion, monto, c]) => ({ fecha: f, descripcion, monto, categoria_id: cat[`gasto:${c}`], archivo_origen: 'extracto_banco.csv' })));

  await insertar('ingresos_reales', [
    [fecha(2026, 1, 30), 'Client payment', 980, 'Freelance'], [fecha(2026, 2, 5), 'Dividend payout', 210, 'Dividends']
  ].map(([f, descripcion, monto, c]) => ({ fecha: f, descripcion, monto, categoria_id: cat[`ingreso:${c}`], archivo_origen: 'extracto_banco.csv' })));

  console.log(`✅ BD de muestra generada en ${outPath}`);
}

seed()
  .catch((err) => {
    console.error('❌ Error generando la BD de muestra:', err);
    process.exitCode = 1;
  })
  .finally(() => db.__getDb().close());
