# Migración de Express a IPC de Electron

## 📋 Resumen

Se ha migrado completamente la aplicación de una arquitectura cliente-servidor basada en Express a una arquitectura IPC (Inter-Process Communication) nativa de Electron. Esta migración elimina la necesidad de un servidor HTTP interno, mejorando la seguridad, el rendimiento y la simplicidad del código.

## ✅ Cambios Realizados

### 1. **Arquitectura**

#### Antes (Express):
```
main.js → inicia servidor Express (puerto 3000)
         → BrowserWindow carga http://localhost:3000
         → Frontend hace fetch() a rutas Express
```

#### Después (IPC):
```
main.js → registra handlers IPC
         → BrowserWindow carga index.html directamente
         → Frontend usa IPC a través de contextBridge
```

### 2. **Archivos Nuevos**

- **`src/ipc/ipcHandlers.js`**: Contiene todos los handlers IPC que reemplazan las rutas Express
- **`preload.js`**: Script de preload que expone la API de forma segura usando contextBridge
- **`public/js/apiConfig.js`**: Adaptador que hace que las llamadas fetch() del frontend usen IPC
- **`src/services/dashboardService.js`**: Lógica de negocio del dashboard extraída para reutilización

### 3. **Archivos Modificados**

#### **main.js**
- ❌ Eliminado: Inicio del servidor Express
- ✅ Agregado: Registro de handlers IPC
- ✅ Agregado: Ejecución de migraciones de BD
- ✅ Agregado: Configuración de preload script
- ✅ Modificado: Carga directa de index.html en lugar de URL

#### **package.json**
- ❌ Eliminado: `express`, `body-parser`, `multer`, `get-port`
- ✅ Mantenido: `sqlite3`, `yahoo-finance2`
- ✅ Agregado: `preload.js` a la lista de archivos del build

#### **public/index.html**
- ✅ Agregado: Script `apiConfig.js` antes de otros scripts

### 4. **Archivos Obsoletos (pueden eliminarse)**

- `src/app.js` - Ya no se usa
- `server.js` - Está vacío
- `src/routes/*.js` - Ya no se usan (lógica movida a IPC handlers)
- `src/middleware/index.js` - Ya no se necesita
- Todas las referencias a Express en el código

## 🔧 Funcionamiento Técnico

### Flujo de Comunicación

1. **Frontend (Renderer Process)**:
   ```javascript
   // El código sigue usando fetch() como antes
   const res = await fetch('/add/categoria', {
       method: 'POST',
       body: JSON.stringify({ nombre: 'Comida', tipo: 'gasto' })
   });
   ```

2. **API Adapter (apiConfig.js)**:
   ```javascript
   // Intercepta fetch() y convierte a IPC
   window.fetch = async (url, options) => {
       // Mapea URL y método a canal IPC
       if (url === '/add/categoria' && method === 'POST') {
           return await window.electronAPI.addCategoria(body);
       }
   }
   ```

3. **Preload Script (preload.js)**:
   ```javascript
   // Expone API de forma segura
   contextBridge.exposeInMainWorld('electronAPI', {
       addCategoria: (data) => ipcRenderer.invoke('add-categoria', data)
   });
   ```

4. **IPC Handler (ipcHandlers.js)**:
   ```javascript
   // Procesa la petición en el Main Process
   ipcMain.handle('add-categoria', async (event, data) => {
       await dbRun(db, "INSERT INTO categorias...", [data.nombre]);
       return { success: true };
   });
   ```

### Seguridad

- ✅ **contextIsolation: true** - El renderer no tiene acceso directo a Node.js
- ✅ **nodeIntegration: false** - No se ejecuta Node.js en el contexto del renderer
- ✅ **contextBridge** - API controlada y segura entre procesos
- ✅ **Sin servidor HTTP** - No hay puerto abierto, no hay vectores de ataque de red

## 📦 Handlers IPC Implementados

### Categorías
- `add-categoria` - Agregar categoría
- `get-categorias` - Obtener todas las categorías
- `update-categoria` - Actualizar categoría
- `delete-categoria` - Eliminar categoría

### Gastos
- `add-gasto-puntual/mensual` - Agregar gasto
- `delete-gasto-puntual/mensual` - Eliminar gasto
- `update-gasto-puntual/mensual` - Actualizar gasto

### Ingresos
- `add-ingreso-puntual/mensual` - Agregar ingreso
- `delete-ingreso-puntual/mensual` - Eliminar ingreso
- `update-ingreso-puntual/mensual` - Actualizar ingreso

### Impuestos
- `add-impuesto-puntual/mensual` - Agregar impuesto
- `delete-impuesto-puntual/mensual` - Eliminar impuesto
- `update-impuesto-puntual/mensual` - Actualizar impuesto

### Hucha
- `get-hucha` - Obtener huchas
- `add-hucha` - Agregar hucha
- `update-hucha` - Actualizar hucha
- `delete-hucha` - Eliminar hucha

### Cuenta Remunerada
- `get-cuenta-remunerada` - Obtener cuenta
- `add-cuenta-remunerada` - Agregar/actualizar cuenta

### Assets (Yahoo Finance)
- `get-assets` - Obtener assets
- `add-asset` - Agregar asset
- `update-asset` - Actualizar asset
- `delete-asset` - Eliminar asset
- `sell-asset` - Vender asset
- `get-asset-price` - Obtener precio actual

### Dashboard
- `get-dashboard-data` - Datos generales del dashboard
- `get-impuestos-mes` - Impuestos mensuales
- `get-ahorros-mes` - Ahorros mensuales
- `get-categorias-periodo` - Gastos/ingresos por categoría
- `get-gastos-categoria-mes` - Gastos por categoría y mes

### Importación Bancaria
- `import-list` - Listar importaciones
- `import-content` - Contenido de importación
- `import-delete` - Eliminar importación
- `import-save` - Guardar nueva importación

## 🚀 Ventajas de la Migración

### Performance
- ✅ No hay overhead de HTTP
- ✅ Comunicación directa entre procesos
- ✅ Sin latencia de red (aunque sea localhost)
- ✅ Arranque más rápido (no espera al servidor)

### Seguridad
- ✅ Sin puerto HTTP expuesto
- ✅ No vulnerable a ataques de red locales
- ✅ contextBridge proporciona aislamiento seguro
- ✅ API explícitamente definida y limitada

### Simplicidad
- ✅ Menos dependencias (4 paquetes menos)
- ✅ Menos código para mantener
- ✅ No hay gestión de puertos
- ✅ Arquitectura más simple y directa

### Electron-Native
- ✅ Usa capacidades nativas de Electron
- ✅ Mejor integración con el ecosistema
- ✅ Patrón recomendado por la documentación oficial

## 🔄 Proceso de Instalación

Para aplicar los cambios:

```bash
# 1. Eliminar dependencias antiguas
npm uninstall express body-parser multer get-port

# 2. Reinstalar dependencias (si es necesario)
npm install

# 3. Rebuild de módulos nativos
npm run postinstall

# 4. Ejecutar la aplicación
npm start

# 5. Generar build de producción
npm run dist
```

## 🧪 Testing

Verificar que todas las funcionalidades funcionan correctamente:

- [ ] Categorías: Agregar, editar, eliminar
- [ ] Gastos: Puntuales y mensuales
- [ ] Ingresos: Puntuales y mensuales
- [ ] Impuestos: Puntuales y mensuales
- [ ] Hucha: CRUD completo
- [ ] Cuenta Remunerada: Configuración
- [ ] Assets: Compra, venta, precios en tiempo real
- [ ] Dashboard: Todos los gráficos y estadísticas
- [ ] Importación Bancaria: Subir, ver, eliminar

## 📝 Notas Importantes

1. **Compatibilidad hacia atrás**: El adaptador `apiConfig.js` mantiene la compatibilidad con el código del frontend existente que usa `fetch()`.

2. **Sin cambios en UI**: La interfaz de usuario no requiere modificaciones, todo funciona igual desde la perspectiva del usuario.

3. **Código del frontend**: El código de las pestañas (`gastos.js`, `ingresos.js`, etc.) no requiere cambios gracias al adaptador.

4. **Eliminación segura**: Los archivos en `src/routes/` pueden eliminarse de forma segura, pero se mantienen como referencia por ahora.

## 🐛 Solución de Problemas

### Error: "electronAPI is not defined"
- **Causa**: El preload script no se cargó correctamente
- **Solución**: Verificar que `webPreferences.preload` apunta correctamente a `preload.js`

### Error: "Ruta no implementada"
- **Causa**: Una ruta del frontend no está mapeada en `apiConfig.js`
- **Solución**: Agregar el mapeo en `apiConfig.js` → `_callIPC()`

### Error en base de datos
- **Causa**: Puede que las migraciones no se ejecutaron
- **Solución**: Verificar logs de inicio, ejecutar migraciones manualmente si es necesario

### Error: XLSX library no carga desde CDN
- **Causa**: Electron tiene restricciones de seguridad con CDNs externos
- **Solución**: Usar biblioteca local en `public/libs/xlsx.full.min.js`

### Warning: Insecure Content-Security-Policy
- **Causa**: Falta Content Security Policy en el HTML
- **Solución**: Agregado meta tag CSP en `index.html` con permisos específicos

## 🎯 Próximos Pasos (Opcional)

1. **Limpieza**: Eliminar archivos obsoletos (`src/routes/`, `src/middleware/`, `src/app.js`)
2. **Refactorización**: Eliminar el adaptador `apiConfig.js` y usar IPC directamente en el frontend
3. **Testing**: Agregar tests automatizados para los handlers IPC
4. **Documentación**: Actualizar la documentación del desarrollador

---

**Fecha de migración**: 31 de enero de 2026  
**Versión**: 1.0.0 (Post-migración IPC)
