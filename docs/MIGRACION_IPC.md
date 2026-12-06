# Web y Electron: cómo viaja una llamada a la API

> Antes este documento contaba la migración de Express a IPC (2025), cuando la
> app solo era de escritorio. Hoy conviven los dos runtimes y aquel texto ya no
> era cierto: Express, `src/app.js` y `src/routes/` se usan en el modo web.

## El recorrido

El frontend no sabe en qué runtime está: siempre llama a `fetch`.

```
fetch('/add/categoria', { method: 'POST', body })
  │
  ├─ Web ──────► Express (src/app.js → src/routes/categorias.js) ─┐
  │                                                               ├─► CategoriaService
  └─ Electron ─► apiConfig.js (tabla RUTAS) → preload.js          │   (src/services/)
                 → ipcRenderer.invoke('add-categoria')            │
                 → src/ipc/canales/movimientos.js ────────────────┘
```

- **`public/js/apiConfig.js`**: en Electron sustituye `window.fetch`. Busca la ruta en la tabla `RUTAS` (`[método, ruta con la forma de Express, llamada]`) y llama a la función de `preload.js`. Devuelve un objeto con la forma de `Response` (`ok`, `status`, `json()`). En web solo añade el aviso `dbe:data-changed` en cada escritura y `dbe:auth-required` ante un 401.
- **`preload.js`**: expone `window.electronAPI` con `contextBridge`; cada función es un `ipcRenderer.invoke(canal, ...)`.
- **`src/ipc/ipcHandlers.js`**: registra los canales de `src/ipc/canales/{app,usuarios,movimientos,ahorro,bolsa,dashboard}.js`, con un envoltorio que registra los errores.
- **`src/routes/`**: adaptadores HTTP finos; `responder(fn)` hace `res.json(await fn(req))` y pasa los errores a `errorHandler`.
- **`src/services/`**: toda la lógica y todo el SQL. Ni las rutas ni los canales llevan SQL.

## Añadir un endpoint

1. La lógica, en un servicio de `src/services/`. Los datos de entrada inválidos se rechazan con `badRequest(mensaje)` (`src/utils/validation.js`), que da un 400; un `Error` normal es un 500.
2. La ruta en `src/routes/{dominio}.js`, normalmente `router.get('/ruta', responder(req => servicio.metodo(...)))`.
3. El canal en `src/ipc/canales/{dominio}.js` (`handle('canal', (e, datos) => servicio.metodo(datos))`) y su función en `preload.js`.
4. Una fila en `RUTAS` de `apiConfig.js`, con la misma ruta y método que en Express.

Los tests avisan si falta alguna pieza:

| Test | Comprueba |
|---|---|
| `tests/apiParidad.test.js` | cada fila de `RUTAS` existe en Express y llama a una función de `preload.js`; cada ruta de Express está en `RUTAS` o en `src/routes/soloWeb.js` con su motivo; ningún módulo del frontend usa `electronAPI` directamente |
| `tests/ipcCanales.test.js` | cada función de `preload.js` tiene su canal registrado, y no hay canales duplicados |
| `tests/apiContract.test.js` | casos concretos de punta a punta: `fetch` → apiConfig → preload real → handler real → BD en memoria |
| `tests/apiDoc.test.js` | `docs/API.md` está al día con la tabla (`npm run docs:api` lo regenera) |

Si una ruta solo tiene sentido en web (sesión por cookie, push del navegador, salud del servidor), va en `src/routes/soloWeb.js` con el motivo.

## Seguridad en Electron

- `contextIsolation: true`, `nodeIntegration: false` y `preload.js` como único puente.
- CSP en un `<meta>` de `public/index.html`, idéntica a la cabecera de la web (`src/config/csp.js`, `tests/csp.test.js`). `loadFile` no tiene cabeceras HTTP, así que sin el `<meta>` Electron no tendría CSP.
- Sin CDN: las librerías están en `public/libs` (`npm run vendor-libs`).

## Problemas habituales

- **«Ruta no implementada: MÉTODO /ruta»** en la consola de Electron: falta la fila en `RUTAS` o el método no coincide. `tests/apiParidad.test.js` lo detecta antes.
- **`sqlite3` sin binario** (por ejemplo, tras una instalación interrumpida): `npm rebuild sqlite3` instala el binario N-API, que sirve para Node y para Electron. Ya no hay `postinstall` que lo recompile para Electron.
