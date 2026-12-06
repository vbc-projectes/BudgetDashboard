# 🚀 Guía Rápida de Desarrollo

## Inicio Rápido

```bash
# Instalar dependencias
npm install

# Iniciar en desarrollo
npm start

# Build para producción
npm run dist
```

---

## 📂 Estructura del Proyecto

```
src/
├── config/          → Configuración (DB, env vars)
├── migrations/      → Cambios de base de datos versionados
├── middleware/      → Seguridad, CORS, errores
├── routes/          → Endpoints de la API
├── services/        → Lógica de negocio reutilizable
└── utils/           → Helpers y utilidades

public/              → Frontend (HTML, CSS, JS)
main.js              → Punto de entrada Electron
```

---

## 🔨 Tareas Comunes

### ➕ Añadir nueva feature con cambio de BD

```bash
# 1. Crear migración
# src/migrations/00X_feature_name.js

async function up(db, dbRun) {
    await dbRun(db, `CREATE TABLE nueva_tabla (...)`);
}

async function down(db, dbRun) {
    await dbRun(db, `DROP TABLE IF EXISTS nueva_tabla`);
}

module.exports = { up, down };

# 2. Crear servicio si es necesario
# src/services/NuevaFeatureService.js

# 3. Crear rutas
# src/routes/nuevaFeature.js

# 4. Registrar rutas en src/app.js
const nuevaFeatureRoutes = require('./routes/nuevaFeature');
app.use(nuevaFeatureRoutes);

# 5. Probar
npm start
```

### 🔄 Añadir nuevo endpoint (sin cambio BD)

```javascript
// src/routes/miModulo.js
router.get('/mi-endpoint', async (req, res) => {
    try {
        // Tu lógica aquí
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
```

### 📊 Usar servicios existentes

```javascript
const PuntualService = require('../services/PuntualService');
const gastos = new PuntualService('gastos_puntuales');

// CRUD automático
await gastos.add(data);
await gastos.update(data);
await gastos.delete(id);
const all = await gastos.getAll();
```

---

## 🗄️ Base de Datos

### Helpers disponibles

```javascript
const { dbRun, dbGet, dbAll } = require('../utils/dbHelpers');
const db = require('../config/database');

// Ejecutar query sin resultado
await dbRun(db, `INSERT INTO tabla VALUES (?)`, [valor]);

// Obtener una fila
const row = await dbGet(db, `SELECT * FROM tabla WHERE id=?`, [id]);

// Obtener todas las filas
const rows = await dbAll(db, `SELECT * FROM tabla`);
```

### Ver migraciones ejecutadas

```sql
SELECT * FROM migrations ORDER BY version;
```

---

## ⚙️ Configuración

### Variables de entorno

Copia `.env.example` a `.env`:

```bash
PORT=3000
DB_PATH=finanzas.db
CORS_ORIGIN=*
NODE_ENV=development
```

### Acceder en código

```javascript
const config = require('./config/config');
console.log(config.PORT);  // 3000
```

---

## 🧪 Testing (Futuro)

Estructura preparada para tests:

```javascript
// tests/services/PuntualService.test.js
const PuntualService = require('../../src/services/PuntualService');

describe('PuntualService', () => {
    it('should add item', async () => {
        const service = new PuntualService('gastos_puntuales');
        await service.add({ fecha: '2026-01-28', ... });
        // assertions
    });
});
```

---

## 📝 Estilo de Código

### Nombres de archivos
- Servicios: `PascalCase` → `MiServicio.js`
- Rutas: `camelCase` → `miModulo.js`
- Utilidades: `camelCase` → `dbHelpers.js`
- Migraciones: `00X_snake_case.js`

### Funciones
- `async/await` para operaciones asíncronas
- `try/catch` en todos los endpoints
- Comentarios JSDoc para funciones públicas

### Rutas
- Verbos HTTP correctos (GET, POST, PUT, DELETE)
- Validación de entrada
- Respuestas consistentes: `{ success: true }` o `{ error: "mensaje" }`

---

## 🐛 Debugging

### Ver logs de migraciones
```bash
npm start
# Verás: "Ejecutando: 001_initial_tables..."
```

### Errores comunes

**Error: "Cannot find module"**
```bash
# Solución: Reinstalar dependencias
rm -rf node_modules package-lock.json
npm install
```

**Error: "Port already in use"**
```powershell
# Windows: Liberar puerto 3000
Get-NetTCPConnection -LocalPort 3000 | ForEach-Object { 
    Stop-Process -Id $_.OwningProcess -Force 
}
```

**Error: "SQLITE_ERROR: no such table"**
```bash
# Solución: Borrar BD y reiniciar (las migraciones recrearán todo)
rm finanzas.db
npm start
```

---

## 🚢 Deploy

### Build para Windows

```bash
npm run dist
```

Genera en `dist/`:
- Instalador NSIS (`.exe`)
- Versión portable

### Cambiar configuración de build

Edita `package.json` → sección `"build"`:

```json
{
  "build": {
    "appId": "com.tuempresa.dashboardeconomic",
    "productName": "DashboardEconomic",
    "win": {
      "target": ["nsis", "portable"],
      "icon": "assets/icon.ico"
    }
  }
}
```

---

## 📚 Documentación

- **README.md** - Descripción general
- **ARCHITECTURE.md** - Arquitectura detallada
- **MIGRATIONS_GUIDE.md** - Cómo crear migraciones
- **REFACTORING_SUMMARY.md** - Resumen de cambios
- **DEVELOPER_GUIDE.md** - Este archivo

---

## 🆘 Ayuda

### Recursos
- Express.js: https://expressjs.com/
- SQLite: https://www.sqlite.org/
- Electron: https://www.electronjs.org/

### Estructura recomendada para nuevas features

```
1. Planificar cambios de BD (si los hay)
2. Crear migración
3. Crear servicio (si hay lógica compartida)
4. Crear rutas
5. Actualizar frontend
6. Probar localmente
7. Commit
```

---

## ✅ Checklist Nueva Feature

- [ ] Migración creada (si necesita cambios BD)
- [ ] Servicio creado/actualizado
- [ ] Rutas creadas
- [ ] Rutas registradas en `app.js`
- [ ] Validación de entrada implementada
- [ ] Manejo de errores añadido
- [ ] Probado localmente
- [ ] Documentación actualizada

---

**¡Happy Coding!** 🎉
