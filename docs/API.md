# API

<!-- Generado por scripts/generar-api-doc.js (npm run docs:api). No editar a mano. -->

Rutas de la API que usa el frontend. En web son peticiones HTTP a Express;
en Electron, `public/js/apiConfig.js` las convierte en una llamada a la
función de `preload.js` y esta, en el canal IPC indicado. Las dos vías
llegan al mismo servicio de `src/services/`.

- **Consulta**: parámetros de la URL (`?desde=…&hasta=…`). `desde` y `hasta` van en `YYYY-MM-DD`.
- **Cuerpo**: la petición lleva un JSON.
- Un error llega como `{ error }` con estado 400 (datos no válidos) o 500.
- En web, todas salvo `/users/*`, `/api/version`, `/api/health` y el widget (con su token) exigen sesión (cookie firmada).

Total: 107 rutas compartidas y 13 solo web.

## Categorías

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/categorias` | — | — | `getCategorias` | `get-categorias` |
| POST | `/add/categoria` | — | JSON | `addCategoria` | `add-categoria` |
| POST | `/update/categoria` | — | JSON | `updateCategoria` | `update-categoria` |
| POST | `/delete/categoria` | — | JSON | `deleteCategoria` | `delete-categoria` |

## Movimientos

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| POST | `/add/gasto_puntual` | — | JSON | `addGastoPuntual` | `add-gasto-puntual` |
| POST | `/update/gasto_puntual` | — | JSON | `updateGastoPuntual` | `update-gasto-puntual` |
| POST | `/delete/gasto_puntual` | — | JSON | `deleteGastoPuntual` | `delete-gasto-puntual` |
| POST | `/add/gasto_real` | — | JSON | `addGastoReal` | `add-gasto-real` |
| POST | `/update/gasto_real` | — | JSON | `updateGastoReal` | `update-gasto-real` |
| POST | `/delete/gasto_real` | — | JSON | `deleteGastoReal` | `delete-gasto-real` |
| POST | `/add/gasto_mensual` | — | JSON | `addGastoMensual` | `add-gasto-mensual` |
| POST | `/update/gasto_mensual` | — | JSON | `updateGastoMensual` | `update-gasto-mensual` |
| POST | `/delete/gasto_mensual` | — | JSON | `deleteGastoMensual` | `delete-gasto-mensual` |
| POST | `/add/ingreso_puntual` | — | JSON | `addIngresoPuntual` | `add-ingreso-puntual` |
| POST | `/update/ingreso_puntual` | — | JSON | `updateIngresoPuntual` | `update-ingreso-puntual` |
| POST | `/delete/ingreso_puntual` | — | JSON | `deleteIngresoPuntual` | `delete-ingreso-puntual` |
| POST | `/add/ingreso_real` | — | JSON | `addIngresoReal` | `add-ingreso-real` |
| POST | `/update/ingreso_real` | — | JSON | `updateIngresoReal` | `update-ingreso-real` |
| POST | `/delete/ingreso_real` | — | JSON | `deleteIngresoReal` | `delete-ingreso-real` |
| POST | `/add/ingreso_mensual` | — | JSON | `addIngresoMensual` | `add-ingreso-mensual` |
| POST | `/update/ingreso_mensual` | — | JSON | `updateIngresoMensual` | `update-ingreso-mensual` |
| POST | `/delete/ingreso_mensual` | — | JSON | `deleteIngresoMensual` | `delete-ingreso-mensual` |
| POST | `/add/impuesto_puntual` | — | JSON | `addImpuestoPuntual` | `add-impuesto-puntual` |
| POST | `/update/impuesto_puntual` | — | JSON | `updateImpuestoPuntual` | `update-impuesto-puntual` |
| POST | `/delete/impuesto_puntual` | — | JSON | `deleteImpuestoPuntual` | `delete-impuesto-puntual` |
| POST | `/add/impuesto_mensual` | — | JSON | `addImpuestoMensual` | `add-impuesto-mensual` |
| POST | `/update/impuesto_mensual` | — | JSON | `updateImpuestoMensual` | `update-impuesto-mensual` |
| POST | `/delete/impuesto_mensual` | — | JSON | `deleteImpuestoMensual` | `delete-impuesto-mensual` |
| GET | `/movimientos/recientes` | `limite` | — | `getMovimientosRecientes` | `get-movimientos-recientes` |

## Importación de movimientos

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| POST | `/import/gasto_puntual` | — | JSON | `importGastosPuntuales` | `import-gastos-puntuales` |
| POST | `/import/ingreso_puntual` | — | JSON | `importIngresosPuntuales` | `import-ingresos-puntuales` |
| POST | `/import/gasto_real` | — | JSON | `importGastosReales` | `import-gastos-reales` |
| POST | `/import/ingreso_real` | — | JSON | `importIngresosReales` | `import-ingresos-reales` |

## Hucha y sub-huchas

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/hucha` | — | — | `getHucha` | `get-hucha` |
| GET | `/hucha/resumen` | `mes`, `fecha`, `retencionDivPct` | — | `getHuchaResumen` | `get-hucha-resumen` |
| POST | `/add/hucha` | — | JSON | `addHucha` | `add-hucha` |
| POST | `/update/hucha` | — | JSON | `updateHucha` | `update-hucha` |
| POST | `/delete/hucha` | — | JSON | `deleteHucha` | `delete-hucha` |
| GET | `/sub_huchas` | `mes` | — | `getSubHuchas` | `get-sub-huchas` |
| GET | `/sub_huchas/puntuales` | — | — | `getSubHuchasPuntuales` | `get-sub-huchas-puntuales` |
| GET | `/sub_huchas/:id/puntuales` | — | — | `getSubHuchaPuntuales` | `get-sub-hucha-puntuales` |
| POST | `/add/sub_hucha` | — | JSON | `addSubHucha` | `add-sub-hucha` |
| POST | `/update/sub_hucha` | — | JSON | `updateSubHucha` | `update-sub-hucha` |
| POST | `/delete/sub_hucha` | — | JSON | `deleteSubHucha` | `delete-sub-hucha` |
| POST | `/add/sub_hucha_puntual` | — | JSON | `addSubHuchaPuntual` | `add-sub-hucha-puntual` |
| POST | `/delete/sub_hucha_puntual` | — | JSON | `deleteSubHuchaPuntual` | `delete-sub-hucha-puntual` |

## Cuenta remunerada

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/cuenta_remunerada` | — | — | `getCuentaRemunerada` | `get-cuenta-remunerada` |
| POST | `/add/cuenta_remunerada` | — | JSON | `addCuentaRemunerada` | `add-cuenta-remunerada` |
| POST | `/update/cuenta_remunerada` | — | JSON | `updateCuentaRemunerada` | `update-cuenta-remunerada` |
| POST | `/delete/cuenta_remunerada` | — | JSON | `deleteCuentaRemunerada` | `delete-cuenta-remunerada` |
| POST | `/cuenta_remunerada/set-link` | — | JSON | `setCuentaRemuneradaLink` | `cuenta-remunerada-set-link` |
| GET | `/cuenta-remunerada/saldo-hoy` | `retencionDivPct`, `fecha` | — | `getCRSaldoHoy` | `cr-get-saldo-hoy` |
| GET | `/cuenta-remunerada/:id/informe-fiscal` | — | — | `crInformeFiscal` | `cr-informe-fiscal` |
| GET | `/cuenta-remunerada/:id/aportaciones` | — | — | `getCRAportaciones` | `cr-get-aportaciones` |
| POST | `/cuenta-remunerada/:id/aportaciones` | — | JSON | `addCRAportacion` | `cr-add-aportacion` |
| DELETE | `/cuenta-remunerada/aportaciones/:hijoId` | — | — | `deleteCRAportacion` | `cr-delete-aportacion` |
| GET | `/cuenta-remunerada/:id/ajustes` | — | — | `getCRAjustes` | `cr-get-ajustes` |
| POST | `/cuenta-remunerada/:id/ajustes` | — | JSON | `addCRAjuste` | `cr-add-ajuste` |
| DELETE | `/cuenta-remunerada/ajustes/:hijoId` | — | — | `deleteCRAjuste` | `cr-delete-ajuste` |
| GET | `/cuenta-remunerada/:id/tipos-interes` | — | — | `crGetTiposInteres` | `cr-get-tipos-interes` |
| POST | `/cuenta-remunerada/:id/tipos-interes` | — | JSON | `crAddTipoInteres` | `cr-add-tipo-interes` |
| DELETE | `/cuenta-remunerada/tipos-interes/:hijoId` | — | — | `crDeleteTipoInteres` | `cr-delete-tipo-interes` |

## Dashboard

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/dashboard` | — | — | `getDashboard` | `get-dashboard-data` |
| GET | `/dashboard-real` | — | — | `getDashboardReal` | `get-dashboard-real-data` |
| GET | `/dashboard-rango-fechas` | — | — | `getDashboardRangoFechas` | `get-dashboard-rango-fechas` |
| GET | `/ahorros-mes` | `desde`, `hasta`, `categoria_id` | — | `getAhorrosMes` | `get-ahorros-mes` |
| GET | `/ahorros-mes-real` | `desde`, `hasta`, `categoria_id` | — | `getAhorrosMesReal` | `get-ahorros-mes-real` |
| GET | `/categorias-periodo` | `desde`, `hasta` | — | `getCategoriasPeriodo` | `get-categorias-periodo` |
| GET | `/categorias-periodo-real` | `desde`, `hasta` | — | `getCategoriasPeriodoReal` | `get-categorias-periodo-real` |
| GET | `/gastos-categoria-mes` | `desde`, `hasta` | — | `getGastosCategoriaMes` | `get-gastos-categoria-mes` |
| GET | `/gastos-categoria-mes-real` | `desde`, `hasta` | — | `getGastosCategoriaMesReal` | `get-gastos-categoria-mes-real` |
| GET | `/dashboard/presupuestos` | `desde`, `hasta`, `mes` | — | `getDashboardPresupuestos` | `dashboard-get-presupuestos` |
| GET | `/dashboard/anomalias` | `meses` | — | `getDashboardAnomalias` | `dashboard-get-anomalias` |

## Importación bancaria (extractos guardados)

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/api/importacion/listar` | — | — | `importList` | `import-list` |
| POST | `/api/importacion/guardar` | — | JSON | `importSave` | `import-save` |
| GET | `/api/importacion/contenido/:id` | — | — | `importContent` | `import-content` |
| DELETE | `/api/importacion/eliminar/:id` | — | — | `importDelete` | `import-delete` |

## Usuarios

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/users` | — | — | `listUsers` | `list-users` |
| GET | `/users/current` | — | — | `getCurrentUser` | `get-current-user` |
| POST | `/users/create` | — | JSON | `createUser` | `create-user` |
| POST | `/users/select` | — | JSON | `setCurrentUser` | `set-current-user` |
| GET | `/users/profile` | `name` | — | `getUserProfile` | `get-user-profile` |
| POST | `/users/icon` | — | JSON | `setUserIcon` | `set-user-icon` |
| POST | `/users/verify-pin` | — | JSON | `verifyUserPin` | `verify-user-pin` |
| POST | `/users/set-pin` | — | JSON | `setUserPin` | `set-user-pin` |
| POST | `/users/remove-pin` | — | JSON | `removeUserPin` | `remove-user-pin` |

## Bolsa / inversiones

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/asset-price/:ticker` | — | — | `getAssetPrice` | `get-asset-price` |
| GET | `/asset-history/:ticker` | `period` | — | `getAssetHistory` | `get-asset-history` |
| GET | `/bolsa/operaciones` | — | — | `bolsaGetOperaciones` | `bolsa-get-operaciones` |
| POST | `/bolsa/operaciones` | — | JSON | `bolsaAddOperacion` | `bolsa-add-operacion` |
| PUT | `/bolsa/operaciones/:id` | — | JSON | `bolsaUpdateOperacion` | `bolsa-update-operacion` |
| DELETE | `/bolsa/operaciones/:id` | — | — | `bolsaDeleteOperacion` | `bolsa-delete-operacion` |
| GET | `/bolsa/dividendos` | — | — | `bolsaGetDividendos` | `bolsa-get-dividendos` |
| POST | `/bolsa/sync-dividendos` | — | — | `bolsaSyncDividendos` | `bolsa-sync-dividendos` |
| GET | `/bolsa/posiciones` | — | — | `bolsaGetPosiciones` | `bolsa-get-posiciones` |
| GET | `/bolsa/resumen` | — | — | `bolsaGetResumen` | `bolsa-get-resumen` |
| GET | `/bolsa/estadisticas` | — | — | `bolsaGetEstadisticas` | `bolsa-get-estadisticas` |
| GET | `/bolsa/cuenta-remunerada/saldo-diario` | `retencionDivPct` | — | `bolsaGetCRSaldoDiario` | `bolsa-get-cr-saldo-diario` |
| GET | `/bolsa/ticker-history/:ticker` | — | — | `bolsaGetTickerHistory` | `bolsa-get-ticker-history` |

## Presupuestos

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/presupuestos` | — | — | `presupuestosGetAll` | `presupuestos-get-all` |
| POST | `/presupuestos` | — | JSON | `presupuestosSave` | `presupuestos-save` |
| PUT | `/presupuestos/:id` | — | JSON | `presupuestosSave` | `presupuestos-save` |
| DELETE | `/presupuestos/:id` | — | — | `presupuestosDelete` | `presupuestos-delete` |

## Ajustes clave-valor

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/settings/:key` | — | — | `getAppSetting` | `get-app-setting` |
| POST | `/settings/:key` | — | JSON | `setAppSetting` | `set-app-setting` |

## App

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/api/version` | — | — | `getAppVersion` | `get-app-version` |

## Copia de seguridad

| Método | Ruta | Consulta | Cuerpo | preload.js | Canal IPC |
|---|---|---|---|---|---|
| GET | `/backup/download` | — | — | `backupDownload` | `backup-download` |

## Solo web

Rutas de Express sin equivalente en Electron.

| Método | Ruta | Motivo |
|---|---|---|
| POST | `/users/logout` | la sesión por cookie solo existe en web |
| GET | `/users/has-pin` | sin uso en el frontend (el perfil ya trae hasPin) |
| GET | `/widget/summary` | widget externo con token propio |
| GET | `/api/health` | salud del servidor detrás del proxy |
| GET | `/push/vapid-public-key` | notificaciones push del navegador (PWA) |
| POST | `/push/subscribe` | notificaciones push del navegador (PWA) |
| POST | `/push/unsubscribe` | notificaciones push del navegador (PWA) |
| POST | `/push/test` | notificaciones push del navegador (PWA) |
| GET | `/push/status` | notificaciones push del navegador (PWA) |
| POST | `/import/impuesto_puntual` | sin uso en el frontend; solo para clientes de la API web |
| POST | `/bolsa/dividendos` | sin uso en el frontend (los dividendos se sincronizan) |
| PUT | `/bolsa/dividendos/:id` | sin uso en el frontend |
| DELETE | `/bolsa/dividendos/:id` | sin uso en el frontend |
