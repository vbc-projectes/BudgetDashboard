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
│   ├── movil/                   # Versión móvil: resumen del mes, últimos movimientos y altas
│   │   ├── index.html           # Página propia, mismas hojas de styles/ + movil.css
│   │   ├── movil.js             # Resumen, lista (deslizar para borrar) y hoja de alta
│   │   └── movil.cola.js        # ColaMovil: altas sin red, se envían al volver
│   ├── libro/                   # Libro de estilo: cada token y componente, en vivo
│   ├── styles/                  # Estilos globales (01-base … 04-layout), un <link> cada uno
│   │
│   ├── js/                      # Código común de la app
│   │   ├── apiConfig.js         # Adaptador IPC ↔ fetch (tabla RUTAS)
│   │   ├── TransactionManager.js# Base CRUD de gastos/ingresos/impuestos
│   │   ├── datosCompartidos.js  # Cachés compartidas entre pestañas
│   │   ├── versionMovil.js      # Salto automático a movil/ en un móvil (y la preferencia del dispositivo)
│   │   ├── shared/              # Módulos UMD que usan también los tests y el backend
│   │   ├── ui/componentes.js    # window.UI
│   │   └── main/                # Inicio, Ajustes, usuarios, PWA…
│   │
│   ├── idiomas/                 # Sistema de internacionalización
│   │   ├── idiomas.js           # Gestor de idiomas
│   │   └── traducciones.js      # Textos traducidos
│   │
│   ├── tabs/                    # Una carpeta por pestaña (ARQ-13)
│   │   ├── comun/               # Utilidades de varias pestañas
│   │   ├── dashboard/           # dashboard.html + dashboard.core.js, .data.js, .kpis.js…
│   │   ├── gastos/  ingresos/  impuestos/  hucha/  categorias/
│   │   ├── importacionBancaria/ # importacionBancaria.html + importacion.core.js, .wizard.js, .categorias.js…
│   │   ├── inversiones/
│   │   └── inicio/  ajustes/    # Solo plantilla: su código está en js/main/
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

### Servicios únicos, adaptadores finos (ARQ-01)
Toda la lógica y el SQL viven en `src/services/`. Las dos entradas son adaptadores
de una línea que llaman al mismo servicio:

| Entrada | Dónde | Errores |
|---------|-------|---------|
| Web (Express) | `src/routes/{dominio}.js`, con `responder()` de `routes/responder.js` | `next(err)` → `errorHandler` usa `err.status` |
| Electron (IPC) | `src/ipc/canales/{dominio}.js`, registrados por `ipc/ipcHandlers.js` | se registran en el log y se reenvían al renderer |

```javascript
// routes/categorias.js
router.post('/add/categoria', responder(req => categorias.add(req.body)));
// ipc/canales/movimientos.js
handle('add-categoria', async (event, data) => categorias.add(data));
```

Las validaciones lanzan `badRequest(mensaje)` (`src/utils/validation.js`), que llega
como 400 en web y como error con el mismo mensaje en Electron.
`tests/ipcCanales.test.js` comprueba que los canales de `preload.js` y los
registrados casan uno a uno.

### Fábrica de rutas CRUD (routeFactory.js)
Genera las rutas de los movimientos (gastos, ingresos, impuestos):
`POST /add|update|delete/{entidad}_{puntual|mensual}`.
En IPC el equivalente es el bucle de `ipc/canales/movimientos.js`.

### Capa de servicios
```
BaseService (abstracto: getAll, add, update, delete)
├── PuntualService (fecha única)
└── MensualService (desde/hasta, '9999-12' = sin fin)
```

### Cachés
- Backend: `src/utils/ttlCache.js` (`crearCache`). Con `sigueDatos: true` la
  entrada deja de valer en cuanto se escribe en la BD: `dbHelpers.dbRun` avisa
  de cada escritura. Las claves de datos de usuario llevan `claveBd()`.
- Frontend: `public/js/datosCompartidos.js`. `CacheJson.crear(url)` para
  lecturas compartidas entre pestañas (se invalida con `dbe:data-changed`, que
  emite `apiConfig.js` tras cada escritura) y `PreciosStore` para los precios.

### Pestañas (frontend)
`public/main.js` tiene el registro `PESTANAS`: cada pestaña carga su plantilla
`tabs/{id}/{id}.html` y llama a su arranque `init{Pestaña}()`.
Para añadir una pestaña: botón `data-tab` en `index.html`, plantilla, función
`init{Pestaña}` y una línea en el registro (`tests/pestanas.test.js` lo comprueba).

---

## 📦 Dependencias Principales

- **Backend**: express, sqlite3, web-push, yahoo-finance2
- **Desktop**: electron, electron-builder
- **Frontend**: JavaScript sin framework; Chart.js, Font Awesome, noUiSlider y
  SheetJS (este último se carga solo al importar un Excel)

---

## 🚀 Scripts Principales

```bash
npm start          # Electron
npm run start:web  # Servidor web (Express, puerto 3000)
npm test           # Jest
npm run lint       # ESLint
npm run dist       # Instaladores (electron-builder)
npm run sample-db  # BD de ejemplo
```

---

## 🔐 Convenciones de Código (CAL-10)

### Idioma y nombres
- **Código en español** (dominio, funciones, variables). Se mantienen en inglés
  los nombres heredados de APIs externas y de clases base (`getAll`, `add`…).
- **Archivos**: camelCase (`gastos.js`, `PuntualService.js`).
- **Clases**: PascalCase. **Funciones y variables**: camelCase.
- **Constantes**: UPPER_SNAKE_CASE.
- **Arranque de pestaña**: `init{Pestaña}()` (`initGastos`, `initImpuestos`…).
- **IDs del DOM**: kebab-case en el código nuevo (`inicio-presupuestos-table`).

### Rutas API
```
GET  /dashboard              # Todas las tablas del usuario
GET  /categorias             # Categorías agrupadas por tipo
POST /add/{entity}_{type}    # Alta
POST /update/{entity}_{type} # Cambio
POST /delete/{entity}_{type} # Baja
```

### Respuestas API
```javascript
// Éxito: el objeto que devuelve el servicio
res.json({ success: true })        // o los datos pedidos
// Error de validación: el servicio lanza badRequest(...)
// → 400 { error: "mensaje" } (errorHandler)
```

---

## 🧪 Testing

- `npm test` (Jest). Los tests usan una BD SQLite en memoria (`DB_PATH=:memory:`).
- Servicios: se importan directamente. Rutas web: `createApp()` escuchando en un puerto libre.
- IPC: `tests/apiContract.test.js` conecta `apiConfig.js` → `preload.js` → canal real.
- Frontend: JSDOM cargando los scripts de `public/`.

---

## 📝 Notas de Desarrollo

El estado de la auditoría (qué se ha hecho y qué queda) está en `AUDIT.md`.

---

## 🔗 Enlaces Útiles

- [Electron Docs](https://www.electronjs.org/docs)
- [Express Docs](https://expressjs.com/)
- [SQLite Docs](https://www.sqlite.org/docs.html)

---

**Última actualización**: Diciembre 2026
**Versión**: 2.0 (Post-refactorización)
