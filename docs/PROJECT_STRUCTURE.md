# Estructura del Proyecto - Dashboard Económico

## 📁 Organización General

```
DashBoardEconomic/
├── main.js                      # Entry point de Electron
├── package.json                 # Dependencias y scripts
├── finanzas.db                  # Base de datos SQLite
├── app.js.old                   # Archivo legacy (no usar)
│
├── public/                      # Frontend (Cliente)
│   ├── index.html               # Página principal
│   ├── main.js                  # Carga de tabs y configuración
│   ├── styles/                  # Estilos globales (01-base … 04-layout), un <link> cada uno
│   │
│   ├── js/                      # Utilidades compartidas
│   │   ├── currencyFormatter.js # Formateo de moneda
│   │   └── dataTableManager.js  # Gestor genérico de tablas
│   │
│   ├── idiomas/                 # Sistema de internacionalización
│   │   ├── idiomas.js           # Gestor de idiomas
│   │   └── traducciones.js      # Textos traducidos
│   │
│   ├── Pestañas/                # Módulos de cada sección
│   │   ├── dashboard.html       # Vista dashboard
│   │   ├── dashboard.js         # Lógica dashboard
│   │   ├── gastos.html          # Vista gastos
│   │   ├── gastos.js            # Lógica gastos
│   │   ├── ingresos.html        # Vista ingresos
│   │   ├── ingresos.js          # Lógica ingresos
│   │   ├── impuestos.html       # Vista impuestos
│   │   ├── impuestos.js         # Lógica impuestos
│   │   ├── hucha.html           # Vista hucha/ahorros
│   │   ├── hucha.js             # Lógica hucha
│   │   ├── categorias.html      # Vista categorías
│   │   └── categorias.js        # Lógica categorías
│   │
│   └── Temas/                   # Sistema de temas
│       └── temas.js             # Gestor de temas (oscuro/claro)
│
├── src/                         # Backend (Servidor)
│   ├── app.js                   # Configuración Express
│   │
│   ├── config/                  # Configuración
│   │   ├── config.js            # Variables de configuración
│   │   └── database.js          # Conexión SQLite
│   │
│   ├── database/                # Migraciones
│   │   └── migrationRunner.js   # Sistema de migraciones
│   │
│   ├── migrations/              # Archivos de migración
│   │   ├── 001_initial_tables.js
│   │   └── 002_add_indexes.js
│   │
│   ├── middleware/              # Middleware Express
│   │   └── index.js             # Middleware personalizado
│   │
│   ├── routes/                  # Rutas API REST
│   │   ├── routeFactory.js      # Factory para CRUD genérico
│   │   ├── dashboard.js         # Endpoints dashboard
│   │   ├── gastos.js            # Endpoints gastos
│   │   ├── ingresos.js          # Endpoints ingresos
│   │   ├── impuestos.js         # Endpoints impuestos
│   │   ├── categorias.js        # Endpoints categorías
│   │   ├── hucha.js             # Endpoints hucha
│   │   ├── cuentaRemunerada.js  # Endpoints cuenta remunerada
│   │   ├── assets.js            # Endpoints activos
│   │   └── yahooFinance.js      # Endpoints Yahoo Finance API
│   │
│   ├── services/                # Capa de servicios (Lógica de negocio)
│   │   ├── BaseService.js       # Servicio base abstracto
│   │   ├── PuntualService.js    # Operaciones puntuales
│   │   ├── MensualService.js    # Operaciones mensuales
│   │   └── yahooFinanceService.js
│   │
│   └── utils/                   # Utilidades backend
│       ├── dbHelpers.js         # Helpers de base de datos
│       └── calculations.js      # Cálculos financieros
│
└── docs/                        # Documentación
    ├── ARCHITECTURE.md          # Arquitectura general
    ├── DEVELOPER_GUIDE.md       # Guía del desarrollador
    ├── FIXES.md                 # Registro de correcciones
    ├── MIGRATIONS_GUIDE.md      # Guía de migraciones
    ├── REFACTORING_SUMMARY.md   # Resumen refactorización
    └── PROJECT_STRUCTURE.md     # Este archivo
```

---

## 🏗️ Arquitectura

### **Frontend (Cliente)**
- **Framework**: Vanilla JavaScript (ES6+)
- **UI**: HTML5 + CSS3
- **Carga dinámica**: Sistema de tabs con fetch de HTML
- **Estado global**: Variables `window.*` para compartir entre módulos

### **Backend (Servidor)**
- **Framework**: Express.js
- **Base de datos**: SQLite3
- **Patrón**: MVC simplificado con servicios
- **API**: REST JSON

### **Desktop**
- **Runtime**: Electron
- **Integración**: Backend + Frontend en ventana nativa

---

## 📊 Base de Datos (SQLite)

### Tablas Principales
```
categorias              # Categorías (gastos, ingresos, impuestos)
├── id
├── nombre
└── tipo

gastos_puntuales        # Gastos únicos
├── id
├── fecha
├── descripcion
├── monto
└── categoria_id

gastos_mensuales        # Gastos recurrentes
├── id
├── desde
├── hasta
├── descripcion
├── monto
└── categoria_id

ingresos_puntuales      # Ingresos únicos
├── id
├── fecha
├── descripcion
├── monto
├── bruto               # Solo ingresos
└── categoria_id

ingresos_mensuales      # Ingresos recurrentes
├── id
├── desde
├── hasta
├── descripcion
├── monto
├── bruto               # Solo ingresos
└── categoria_id

impuestos_puntuales     # Impuestos únicos
impuestos_mensuales     # Impuestos recurrentes

cuenta_remunerada       # Cuentas con intereses
├── id
├── monto
├── aportacion_mensual
├── interes
├── desde
├── hasta
└── categoria_id

hucha                   # Ahorros
assets                  # Activos financieros
```

---

## 🔄 Flujo de Datos

### Agregar Gasto (Ejemplo)
```
1. Usuario → gastos.html (formulario)
2. gastos.js → POST /add/gasto_puntual
3. gastos.js (route) → gastosPuntualesService.add()
4. PuntualService → BaseService.add()
5. BaseService → dbRun() → SQLite
6. Response 200 → gastos.js → Reload tabla
```

### Obtener Dashboard
```
1. dashboard.js → GET /dashboard
2. dashboard.js (route) → Servicios (getAll)
3. Servicios → BaseService.getAll()
4. BaseService → dbAll() → SQLite
5. JSON response → dashboard.js → Renderizar gráficos
```

---

## 🧩 Patrones de Diseño

### **Factory Pattern** (routeFactory.js)
Genera automáticamente las 6 rutas CRUD estándar:
- POST `/add/{entity}_{type}`
- POST `/delete/{entity}_{type}`
- POST `/update/{entity}_{type}`

**Uso:**
```javascript
const router = createEntityRoutes('gasto', puntualesService, mensualesService);
```

### **Service Layer Pattern**
```
BaseService (abstracto)
├── PuntualService (fecha única)
└── MensualService (desde/hasta)
```

**Ventajas:**
- Elimina duplicación
- Lógica de negocio separada de rutas
- Fácil testeo

### **Module Pattern** (Frontend)
Cada tab es un módulo autónomo:
```javascript
function cargarGastosForm() {
    // Variables privadas
    const tbody = document.querySelector('...');
    
    // Funciones privadas
    async function cargarCategorias() { ... }
    
    // Inicialización
    cargarCategorias();
    cargarGastos();
}
```

---

## 📦 Dependencias Principales

### Backend
```json
{
  "express": "^4.18.2",
  "sqlite3": "^5.1.6",
  "body-parser": "^1.20.2",
  "node-fetch": "^2.6.7"
}
```

### Desktop
```json
{
  "electron": "^latest"
}
```

### Frontend
- **Sin dependencias**: Vanilla JS puro
- **APIs**: Fetch, Intl.NumberFormat, Chart.js (CDN)

---

## 🚀 Scripts Principales

```bash
npm start          # Inicia Electron (main.js)
npm run backend    # Solo backend (sin Electron)
npm run dev        # Modo desarrollo con nodemon
```

---

## 🔐 Convenciones de Código

### Naming
- **Archivos**: camelCase (gastos.js, PuntualService.js)
- **Clases**: PascalCase (BaseService, PuntualService)
- **Funciones**: camelCase (cargarGastos, formatearEuro)
- **Constantes**: UPPER_SNAKE_CASE (BASE_CURRENCY)

### Rutas API
```
GET  /dashboard              # Obtener datos completos
GET  /categorias             # Obtener categorías
POST /add/{entity}_{type}    # Agregar registro
POST /update/{entity}_{type} # Actualizar registro
POST /delete/{entity}_{type} # Eliminar registro
```

### Respuestas API
```javascript
// Éxito con datos
res.json({ data: [...] })

// Éxito sin datos
res.sendStatus(200)

// Error
res.status(400).json({ error: "mensaje" })
```

---

## 🧪 Testing

### Áreas a testear
1. **Servicios**: CRUD operations
2. **Cálculos**: calculations.js
3. **Formateo**: currencyFormatter.js
4. **Rutas**: API endpoints

### Herramientas recomendadas
- Jest (unit tests)
- Supertest (API tests)
- SQLite in-memory (test DB)

---

## 📝 Notas de Desarrollo

### Refactorización Reciente
- ✅ Backend: Route factory elimina 200+ líneas duplicadas
- ✅ Backend: BaseService unifica lógica CRUD
- ✅ Frontend: currencyFormatter.js centraliza formateo
- ✅ Frontend: dataTableManager.js para tablas genéricas

### Pendientes
- [ ] Integrar dataTableManager en tabs
- [ ] Unit tests para servicios
- [ ] Documentación API (Swagger/OpenAPI)
- [ ] Validación de inputs en backend

---

## 🔗 Enlaces Útiles

- [Electron Docs](https://www.electronjs.org/docs)
- [Express Docs](https://expressjs.com/)
- [SQLite Docs](https://www.sqlite.org/docs.html)

---

**Última actualización**: Enero 2026
**Versión**: 2.0 (Post-refactorización)
