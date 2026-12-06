# 📋 Guía de Migraciones - Dashboard Económico

## ¿Qué son las Migraciones?

Las migraciones son **cambios versionados en la estructura de la base de datos**. Cada migración es un archivo JavaScript que describe:
- **`up()`**: Cómo aplicar el cambio (ej: crear tabla, añadir columna)
- **`down()`**: Cómo revertir el cambio (rollback)

---

## 🎯 Ventajas del Sistema

✅ **Automático** - Se ejecutan al iniciar la app  
✅ **Versionado** - Cada migración tiene un número único  
✅ **Idempotente** - No se ejecutan dos veces  
✅ **Reversible** - Función `down()` para rollback  
✅ **Trazable** - Tabla `migrations` registra qué se ejecutó  

---

## 📝 Crear Nueva Migración

### 1. Crear el archivo

Nombre: `00X_descripcion_descriptiva.js`

**Reglas:**
- Número secuencial (001, 002, 003...)
- Guiones bajos para separar palabras
- Nombre descriptivo en inglés

**Ejemplos:**
- ✅ `003_add_user_preferences.js`
- ✅ `004_add_budget_table.js`
- ✅ `005_add_notification_settings.js`
- ❌ `3.js` (no descriptivo)
- ❌ `nueva migración.js` (espacios y español)

### 2. Estructura básica

```javascript
/**
 * Migración 00X: Descripción detallada
 * - Lista de cambios
 * - Propósito de la migración
 */

async function up(db, dbRun, dbGet, dbAll) {
    // Aplicar cambios a la BD
    
    console.log('   ✅ Cambios aplicados');
}

async function down(db, dbRun, dbGet, dbAll) {
    // Revertir cambios (rollback)
    
    console.log('   ✅ Cambios revertidos');
}

module.exports = { up, down };
```

---

## 📚 Ejemplos Completos

### Ejemplo 1: Crear Nueva Tabla

```javascript
/**
 * Migración 003: Añadir tabla de presupuestos
 */

async function up(db, dbRun) {
    await dbRun(db, `
        CREATE TABLE IF NOT EXISTS presupuestos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            monto_objetivo REAL NOT NULL,
            categoria_id INTEGER NOT NULL,
            fecha_inicio TEXT NOT NULL,
            fecha_fin TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE CASCADE
        )
    `);
    
    console.log('   ✅ Tabla presupuestos creada');
}

async function down(db, dbRun) {
    await dbRun(db, `DROP TABLE IF EXISTS presupuestos`);
    console.log('   ✅ Tabla presupuestos eliminada');
}

module.exports = { up, down };
```

### Ejemplo 2: Añadir Columna

```javascript
/**
 * Migración 004: Añadir columna de notas a gastos
 */

async function up(db, dbRun) {
    // Verificar si la columna ya existe antes de añadir
    await dbRun(db, `
        ALTER TABLE gastos_puntuales 
        ADD COLUMN notas TEXT DEFAULT NULL
    `).catch(err => {
        if (!err.message.includes('duplicate column')) {
            throw err;
        }
    });
    
    await dbRun(db, `
        ALTER TABLE gastos_mensuales 
        ADD COLUMN notas TEXT DEFAULT NULL
    `).catch(err => {
        if (!err.message.includes('duplicate column')) {
            throw err;
        }
    });
    
    console.log('   ✅ Columna notas añadida');
}

async function down(db, dbRun) {
    // SQLite no soporta DROP COLUMN directamente
    // Hay que recrear la tabla sin la columna
    
    await dbRun(db, `PRAGMA foreign_keys = OFF`);
    
    // Gastos puntuales
    await dbRun(db, `
        CREATE TABLE gastos_puntuales_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            fecha TEXT NOT NULL,
            descripcion TEXT NOT NULL,
            monto REAL NOT NULL,
            categoria_id INTEGER NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (categoria_id) REFERENCES categorias(id)
        )
    `);
    
    await dbRun(db, `
        INSERT INTO gastos_puntuales_new 
        SELECT id, fecha, descripcion, monto, categoria_id, created_at 
        FROM gastos_puntuales
    `);
    
    await dbRun(db, `DROP TABLE gastos_puntuales`);
    await dbRun(db, `ALTER TABLE gastos_puntuales_new RENAME TO gastos_puntuales`);
    
    // Repetir para gastos_mensuales...
    
    await dbRun(db, `PRAGMA foreign_keys = ON`);
    
    console.log('   ✅ Columna notas eliminada');
}

module.exports = { up, down };
```

### Ejemplo 3: Crear Índices

```javascript
/**
 * Migración 005: Añadir índices para búsqueda de texto
 */

async function up(db, dbRun) {
    await dbRun(db, `
        CREATE INDEX IF NOT EXISTS idx_gastos_puntuales_descripcion 
        ON gastos_puntuales(descripcion)
    `);
    
    await dbRun(db, `
        CREATE INDEX IF NOT EXISTS idx_ingresos_puntuales_descripcion 
        ON ingresos_puntuales(descripcion)
    `);
    
    console.log('   ✅ Índices de búsqueda creados');
}

async function down(db, dbRun) {
    await dbRun(db, `DROP INDEX IF EXISTS idx_gastos_puntuales_descripcion`);
    await dbRun(db, `DROP INDEX IF EXISTS idx_ingresos_puntuales_descripcion`);
    
    console.log('   ✅ Índices eliminados');
}

module.exports = { up, down };
```

### Ejemplo 4: Modificar Datos Existentes

```javascript
/**
 * Migración 006: Normalizar categorías existentes
 */

async function up(db, dbRun, dbGet, dbAll) {
    // Obtener todas las categorías
    const categorias = await dbAll(db, `SELECT id, nombre FROM categorias`);
    
    // Normalizar nombres (primera letra mayúscula)
    for (const cat of categorias) {
        const nombreNormalizado = cat.nombre.charAt(0).toUpperCase() + 
                                  cat.nombre.slice(1).toLowerCase();
        
        await dbRun(db, 
            `UPDATE categorias SET nombre = ? WHERE id = ?`, 
            [nombreNormalizado, cat.id]
        );
    }
    
    console.log(`   ✅ ${categorias.length} categorías normalizadas`);
}

async function down(db, dbRun) {
    // No hay forma de revertir sin backup previo
    console.log('   ⚠️ Rollback no disponible para normalización');
}

module.exports = { up, down };
```

### Ejemplo 5: Migración Compleja con Múltiples Pasos

```javascript
/**
 * Migración 007: Reestructurar sistema de categorías
 * - Añadir tabla de subcategorías
 * - Migrar categorías existentes
 * - Crear relaciones
 */

async function up(db, dbRun, dbGet, dbAll) {
    // Paso 1: Crear nueva tabla
    await dbRun(db, `
        CREATE TABLE IF NOT EXISTS subcategorias (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            categoria_padre_id INTEGER NOT NULL,
            FOREIGN KEY (categoria_padre_id) REFERENCES categorias(id) ON DELETE CASCADE
        )
    `);
    
    // Paso 2: Añadir columna a gastos para subcategoría
    await dbRun(db, `
        ALTER TABLE gastos_puntuales 
        ADD COLUMN subcategoria_id INTEGER DEFAULT NULL
    `).catch(err => {
        if (!err.message.includes('duplicate column')) throw err;
    });
    
    // Paso 3: Crear subcategorías por defecto para cada categoría
    const categorias = await dbAll(db, `SELECT id, nombre FROM categorias WHERE tipo='gasto'`);
    
    for (const cat of categorias) {
        await dbRun(db, `
            INSERT INTO subcategorias (nombre, categoria_padre_id)
            VALUES (?, ?)
        `, [`${cat.nombre} - General`, cat.id]);
    }
    
    console.log('   ✅ Sistema de subcategorías creado');
}

async function down(db, dbRun) {
    await dbRun(db, `DROP TABLE IF EXISTS subcategorias`);
    
    // Eliminar columna de subcategoria_id (requiere recrear tabla)
    // ... código similar al Ejemplo 2
    
    console.log('   ✅ Sistema de subcategorías eliminado');
}

module.exports = { up, down };
```

---

## 🔧 Helpers Disponibles

Puedes usar estos helpers en tus migraciones:

### `dbRun(db, sql, params)`
Ejecuta una query que no devuelve resultados (INSERT, UPDATE, DELETE, CREATE, etc.)

```javascript
await dbRun(db, `INSERT INTO tabla (col) VALUES (?)`, [valor]);
```

### `dbGet(db, sql, params)`
Obtiene una sola fila

```javascript
const row = await dbGet(db, `SELECT * FROM tabla WHERE id = ?`, [id]);
```

### `dbAll(db, sql, params)`
Obtiene todas las filas

```javascript
const rows = await dbAll(db, `SELECT * FROM tabla`);
```

---

## ✅ Buenas Prácticas

### DO ✅
- ✅ Usa `IF NOT EXISTS` al crear tablas
- ✅ Usa `IF EXISTS` al eliminar
- ✅ Maneja errores de columnas duplicadas
- ✅ Escribe `down()` aunque sea complejo
- ✅ Añade comentarios explicativos
- ✅ Prueba la migración localmente primero
- ✅ Usa transacciones para cambios complejos

### DON'T ❌
- ❌ No modifiques migraciones ya ejecutadas
- ❌ No uses fechas como versión (usa números secuenciales)
- ❌ No hagas cambios irreversibles sin documentar
- ❌ No olvides actualizar índices si cambias estructura

---

## 🚨 Situaciones Especiales

### Migración ya ejecutada y necesita cambios

**NO MODIFICAR** la migración existente. En su lugar:

1. Crear nueva migración que corrija el problema
2. La nueva migración debe ser idempotente

```javascript
// ❌ INCORRECTO: Modificar 003_add_table.js

// ✅ CORRECTO: Crear 008_fix_table_from_003.js
async function up(db, dbRun) {
    // Verificar si el fix ya se aplicó
    const tableInfo = await dbAll(db, `PRAGMA table_info(mi_tabla)`);
    const hasColumn = tableInfo.some(col => col.name === 'nueva_columna');
    
    if (!hasColumn) {
        await dbRun(db, `ALTER TABLE mi_tabla ADD COLUMN nueva_columna TEXT`);
    }
}
```

### Base de datos existente (primera vez usando migraciones)

Si tienes una BD existente, crear migración `001_initial_tables.js` con `CREATE TABLE IF NOT EXISTS` para que no falle en BDs que ya tienen las tablas.

---

## 🎯 Flujo Completo

```bash
# 1. Crear archivo de migración
touch src/migrations/003_nueva_feature.js

# 2. Escribir funciones up() y down()
# (editar el archivo)

# 3. Probar localmente
npm start
# Verás: "Ejecutando: 003_nueva_feature..."

# 4. Si hay error, corregir y reintentar
# La migración NO se registrará si falla

# 5. Una vez funcione, commit
git add src/migrations/003_nueva_feature.js
git commit -m "feat: añadir nueva feature"
```

---

## 📊 Estado de Migraciones

Ver migraciones ejecutadas:

```sql
SELECT * FROM migrations ORDER BY version;
```

Resultado:
```
| id | version | name              | executed_at          |
|----|---------|-------------------|----------------------|
| 1  | 001     | initial_tables    | 2026-01-28 10:30:00 |
| 2  | 002     | add_indexes       | 2026-01-28 10:30:01 |
| 3  | 003     | nueva_feature     | 2026-01-28 15:45:22 |
```

---

## 🆘 Troubleshooting

### Error: "Migración no se ejecuta"

1. Verifica el nombre del archivo (debe ser `00X_nombre.js`)
2. Verifica que esté en `src/migrations/`
3. Verifica que exporte `{ up, down }`

### Error: "Columna duplicada"

Usa manejo de errores:

```javascript
await dbRun(db, `ALTER TABLE ...`).catch(err => {
    if (!err.message.includes('duplicate column')) {
        throw err;
    }
    // Ignorar si ya existe
});
```

### Error: "Foreign key constraint failed"

1. Desactiva temporalmente: `PRAGMA foreign_keys = OFF`
2. Haz los cambios
3. Reactiva: `PRAGMA foreign_keys = ON`

---

## 📚 Referencias

- SQLite Documentation: https://www.sqlite.org/lang.html
- Node.js sqlite3: https://github.com/TryGhost/node-sqlite3

---

**¡Felices Migraciones!** 🎉
