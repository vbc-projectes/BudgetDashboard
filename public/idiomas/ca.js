// Extender el objeto TRADUCCIONES existente con catalan
if (typeof TRADUCCIONES === 'undefined') {
    var TRADUCCIONES = {};
}

TRADUCCIONES.ca = {   
        // ===== APP =====
        app: {
            titulo: 'Quadre de comandament econòmic',
            tituloPagina: 'Quadre de comandament econòmic',
            moneda: 'Moneda:'
        },

        // ===== TEMAS =====
        temas: {
            azul: 'Blau professional',
            verde: 'Verd modern',
            naranja: 'Taronja energètic',
            turquesa: 'Turquesa fresc',
            purpura: 'Porpra modern',
            rojo: 'Vermell elegant',
            indigo: 'Índigo suau',
            teal: 'Teal professional',
            gris: 'Gris corporatiu',
            rosado: 'Rosa modern',
            cian: 'Cian vibrant',
            lima: 'Llima fresca',
            esmeralda: 'Esmeralda premium',
            ambar: 'Ambre daurat',
            violeta: 'Violeta místic',
            fresa: 'Maduixa rosa',
            oceano: 'Oceà profund',
            bosque: 'Bosc verd',
            atardecer: 'Capvespre',
            medianoche: 'Mitjanit fosca',
            neon: 'Neó ciberpunk',
            mint: 'Menta suau',
            coral: 'Corall tropical',
            lavanda: 'Lavanda elegant',
            grisminimal: 'Gris minimalista',
            bronce: 'Bronze vintage',
            cielo: 'Cel clar'
        },

        // ===== PERÍODES =====
        periodos: {
            un_mes: '1 Mes',
            tres_meses: '3 Mesos',
            seis_meses: '6 Mesos',
            un_anio: '1 Any',
            cinco_anios: '5 Anys',
            diez_anios: '10 Anys',
            proximo_mes: 'Mes següent',
            proximos_tres_meses: 'Pròxims 3 mesos',
            proximos_seis_meses: 'Pròxims 6 mesos',
            label_mes_actual: 'Mes actual',
            label_ultimos_3_meses: 'Últims 3 mesos',
            label_ultimos_6_meses: 'Últims 6 mesos',
            label_ultimos_12_meses: 'Últims 12 mesos',
            label_ultimos_5_anios: 'Últims 5 anys',
            label_ultimos_10_anios: 'Últims 10 anys',
            label_proximo_mes: 'Mes següent',
            label_proximos_3_meses: 'Pròxims 3 mesos',
            label_proximos_6_meses: 'Pròxims 6 mesos',
            label_periodo_seleccionado: 'Període seleccionat'
        },

        // ===== RESUM =====
        resumen: {
            totalIngresos: 'Total ingressos',
            totalGastos: 'Total despeses',
            saldoDisponible: 'Saldo disponible',
            totalImpuestos: 'Impost renda + Impost altres',
            totalHucha: 'Total guardiola',
            portfolioRendimiento: 'Rendiment del portafoli',
            portfolioValorTotal: 'Valor total'
        },

        inicio: {
            evolucionMensual: 'Evolució mensual',
            ingresosVsGastos: 'Ingressos vs despeses',
            gastosPorCategoria: 'Despeses per categoria',
            distribucionPeriodo: 'Distribució del període',
            sinDatosPeriodo: 'Sense dades per a aquest període',
            graficoIngresosBrutos: 'Ingressos bruts'
        },

        // ===== TEMA =====
        tema: {
            cambiarTema: 'Tema:',
            cambiado: 'Tema canviat a {nombre}'
        },

        // ===== IDIOMA =====
        idioma: {
            seleccionar: 'Llengua:',
            espanol: 'Español',
            ingles: 'English',
            portugues: 'Português',
            frances: 'Français',
            euskera: 'Euskara',
            catalan: 'Català'
        },
        hucha: {
            concepto: 'Concepte',
            cantidad: 'Quantitat',
            placeholderConcepto: 'Concepte...',
            principal: 'Guardiola Principal'
        },
        subHucha: {
            titulo: 'Guardioles secundàries',
            nombre: 'Nom',
            aportacionInicial: 'Aportació inicial',
            aportacionMensual: 'Aportació mensual',
            saldoActual: 'Saldo actual',
            placeholderNombre: 'Nom de la guardiola...',
            aportacionesPuntuales: 'Aportacions puntuals',
            hucha: 'Guardiola',
            camposRequeridos: 'Nom, des de i fins a són obligatoris',
            camposPuntualRequeridos: 'Guardiola, data i import són obligatoris'
        },

        // ===== NAVEGACIÓ =====
        nav: {
            inicio: 'Inici',
            categorias: 'Categories',
            gastos: 'Despeses',
            ingresos: 'Ingressos',
            impuestos: 'Impostos',
            importarBanco: 'Importar banc',
            dashboard: 'Quadre de comandament',
            hucha: 'Guardiola real',
            ajustes: 'Ajustos',
            usuario: 'Usuari',
            navegacionPrincipal: 'Navegació principal'
        },

        // ===== DASHBOARD REAL =====

            // ===== AJUSTOS =====
            ajustes: {
                titulo: 'Ajustos',
                usuarioActivo: 'Usuari actiu',
                cambiarUsuarioSidebar: 'Pots canviar d\'usuari des del selector de perfils.',
                retencionDividendos: 'Retenció dividends (%):',
                retencionDividendosNota: 'S\'aplica automàticament a tots els dividends que no tinguin retenció pròpia.',
                copiaSeguridad: 'Còpia de seguretat',
                copiaDescripcion: 'Descarrega una còpia de la teva base de dades SQLite.',
                descargarBackup: 'Descarregar backup'
        },

        usuarios: {
            nuevoUsuario: 'Nou usuari',
            placeholderNombre: 'Nom',
            crear: 'Crear',
            sinUsuario: 'Sense usuari',
            quienEres: 'Qui ets?',
            gestionarPerfiles: 'Gestionar perfils',
            introducePIN: 'Introdueix el teu PIN',
            pinIncorrecto: 'PIN incorrecte. Torna-ho a intentar.',
            volver: '← Tornar',
            eligeAvatar: 'Tria un avatar',
            avatarActualizado: 'Avatar actualitzat',
            usuarioCreado: 'Usuari "{name}" creat',
            cargandoUsuarios: 'Carregant...',
            errorCargandoUsuarios: 'Error en carregar usuaris',
            sinUsuarios: 'No hi ha usuaris. Crea\'n un des de "Gestionar perfils".',
            anadirPIN: '+ PIN',
            quitarPIN: '🔒 Treure PIN',
            pinEstablecido: 'PIN establert',
            pinEliminado: 'PIN eliminat'
        },

        presupuestos: {
            titulo: 'Pressupost del període',
            gestionarLimites: 'Gestionar límits',
            categoria: 'Categoria',
            limite: 'Límit',
            gastado: 'Gastat',
            restante: 'Restant',
            progreso: 'Progrés',
            estado: 'Estat',
            sinPresupuestos: 'Sense pressupostos configurats. Fes clic a "Gestionar límits" per afegir-ne.',
            errorCargando: 'Error en carregar pressupostos.',
            sinRango: 'Sense rang de dates.'
        },

        // ===== IMPORTACIÓ BANCÀRIA =====
        importacion: {
            archivosGuardados: 'Arxius guardats',
            cargandoArchivos: 'Carregant arxius guardats...',
            titulo: 'Importar moviments bancaris',
            descripcion: 'Puja un arxiu Excel amb els teus moviments bancaris',
            arrastrarArchivo: 'Arrossega aquí el teu arxiu Excel o fes clic per seleccionar-lo',
            mapeoColumnas: 'Mapeig de columnes',
            detectadoCampos: 'S\'han detectat els següents camps. Si us plau, confirma quin és cadascun:',
            presetMapeo: 'Preset:',
            guardarPreset: 'Guardar preset',
            eliminarPreset: 'Eliminar preset',
            opcionSinPreset: '-- Sense preset --',
            campoFecha: 'Columna de data:',
            campoConcepto: 'Columna de concepte/descripció:',
            campoImporte: 'Columna d\'import:',
            campoTipo: 'Tipus de transacció (opcional):',
            campoSaldo: 'Columna de saldo (opcional):',
            formatoFechaPlaceholder: 'ex: DD/MM/YYYY',
            opcionSelecciona: '-- Selecciona --',
            opcionNingunoAuto: '-- Cap (auto-detecció) --',
            ayudaTipo: 'Els positius seran ingressos, els negatius despeses',
            vista_previa: 'Vista prèvia de dades',
            buscar: 'Cercar:',
            filtrarVistaPrevia: 'Filtrar vista prèvia',
            previewMostrando: 'Mostrant',
            filas: 'files',
            filtradas: 'filtrades',
            confirmarMapeo: 'Confirmar mapeig',
            cancelar: 'Cancel·lar',
            concepto: 'Concepte',
            importe: 'Import',
            error: 'Error',
            categoria: 'Categoria',
            volver: 'Enrere',
            nueva: 'Nova importació',
            analisisMovimientos: 'Anàlisi de moviments importats',
            filtrarDesde: 'Des de:',
            filtrarHasta: 'Fins a:',
            actualizar: 'Actualitzar',
            procesando: 'Processant dades...',
            movimientosPorCategoria: 'Moviments per categoria',
            ingresoVsGasto: 'Ingressos vs despeses',
            evolucionSaldo: 'Evolució del saldo',
            movimientosPorMes: 'Moviments per mes',
            exportarDatos: 'Exportar dades',
            descargarErrores: 'Descarregar errors',
            btnActualizar: 'Actualitzar',
            btnNuevoArchivo: 'Nou arxiu',
            btnVolver: 'Enrere',
            btnCargar: 'Carregar',
            btnDescargar: 'Descarregar',
            btnEliminar: 'Eliminar',
            noArchivos: 'No hi ha arxius guardats. Puja\'n un de nou.',
            confirmEliminar: 'Estàs segur que vols eliminar',
            errorArchivoFormato: 'Si us plau, puja un arxiu Excel (.xlsx, .xls) o CSV (.csv)',
            errorXlsxNoEstaCargado: 'Error: Llibreria XLSX no carregada. Si us plau, recarrega la pàgina.',
            errorExcelInvalido: 'Error en processar l\'arxiu. Assegura\'t que sigui un Excel vàlid.',
            errorCSVInvalido: 'L\'arxiu CSV no té dades vàlides.',
            errorCSVSinDatos: 'L\'arxiu CSV no conté dades vàlides.',
            errorCSVProcesar: 'Error en processar l\'arxiu CSV',
            errorMapeoNoEncontrado: 'Error: Elements de mapeig no trobats. Recarrega la pàgina.',
            errorColumnasRequeridas: 'Si us plau, selecciona totes les columnes requerides: Data, Concepte i Import.',
            errorRangoFechas: 'Si us plau selecciona un rang de dates',
            errorSinDatosRango: 'No hi ha dades en el rang de dates seleccionat',
            fechasDisponibles: 'Dates disponibles',
            errorGraficoCategoria: 'Error en generar el gràfic de categories',
            errorGraficoIngresoVsGasto: 'Error en generar el gràfic d\'Ingressos vs Despeses',
            errorGraficoEvolucionSaldo: 'Error en generar el gràfic d\'Evolució del saldo',
            errorGraficoMovimientosPorMes: 'Error en generar el gràfic de moviments per mes',
            guardarEnBD: 'Guardar a la BD',
            seleccionCategorias: 'Seleccionar categories',
            descripcionCategorias: 'Assigna categoria a cada concepte/moviment',
            aplicar: 'Aplicar a totes',
            tipo: 'Tipus',
            cantidad: 'Quantitat',
            seleccionConceptos: 'Seleccionar conceptes',
            descripcionSeleccion: 'Selecciona els conceptes que vols incloure a l\'anàlisi',
            buscarConcepto: 'Cercar concepte',
            ordenImpacto: 'Ordenar per impacte',
            ordenMovimientos: 'Ordenar per moviments',
            ordenAlfabetico: 'Ordenar A-Z',
            sinConceptosFiltro: 'No hi ha conceptes que coincideixin amb el filtre',
            sinConcepto: 'Sense concepte',
            seleccionarTodos: 'Seleccionar tots',
            deseleccionarTodos: 'Deseleccionar tots',
            movimientos: 'Moviments',
            totalFilas: 'Total',
            validas: 'Valides',
            invalidas: 'Invalides',
            continuar: 'Continuar',
            errorCargandoArchivos: 'Error carregant arxius',
            cargandoArchivo: 'Carregant arxiu...',
            errorCargandoArchivo: 'Error carregant arxiu',
            errorDescargandoArchivo: 'Error descarregant arxiu',
            eliminandoArchivo: 'Eliminant arxiu...',
            errorEliminandoArchivo: 'Error eliminant arxiu',
            archivoEliminado: 'Arxiu eliminat',
            errorSinDatos: 'No hi ha dades per guardar',
            guardandoArchivo: 'Guardant arxiu...',
            errorGuardandoArchivo: 'Error guardant arxiu',
            errorPresetMapeoVacio: 'Has de completar un mapeig vàlid abans de desar el preset',
            nombrePresetMapeo: 'Nom del preset de mapeig:',
            presetBancoDefault: 'Preset banc',
            confirmarEliminarPreset: 'Eliminar aquest preset de mapeig?',
            sinErroresValidacion: 'Sense errors de validació',
            errorNoFilasValidas: 'No hi ha files vàlides per continuar. Revisa el tauler de validació.'
        },

        // ===== DASHBOARD =====
        dashboard: {
            cargando: 'Carregant gràfics...',
            desde: 'Des de',
            hasta: 'Fins a',
            desdeDate: 'Selecciona data d\'inici',
            hastaDate: 'Selecciona data de fi',
            todasCategorias: 'Totes les categories',
            ingresos: 'Ingressos',
            gastos: 'Despeses',
            ahorros: 'Estalvis',
            ingresosPorCategoria: 'Ingressos per categoria',
            gastosPorCategoria: 'Despeses per categoria',
            media: 'Mitjana',
            varianza: 'Variància',
            desviacion: 'Desviació',
            desviacionAbrev: 'Desv',
            mediaTotal: 'Mitjana total',
            cuentasRemuneradas: 'Comptes remunerats',
            cuentasRemuneradasNeto: 'Comptes rem. (net)',
            retencionCR: 'Retenció CR',
            impuestosIngresos: 'Impost renda',
            impuestosOtros: 'Impost altres',
            ingresoNeto: 'Ingressos nets',
            ingresoBruto: 'Ingrés brut',
            gastosImpuestosOtros: 'Despeses + Impostos (altres)',
            porcentajes: 'Anàlisi de percentatges',
            gastosMesCategoria: 'Despeses per mes',
            mediaMensualTotal: 'Mitjana mensual total',
            totalIngresos: 'Total ingressos',
            impuestosCategoria: 'Impostos',
            errorHastaMenorDesde: 'La data "fins a" no pot ser menor que "des de"',
            seleccionaRango: 'Si us plau selecciona un rang de dates',
            refrescarResumen: 'Refrescar resum',
            vsPeriodoAnterior: 'vs període anterior',
            mostrarReales: 'Mostrar reals',
            ingresosReales: 'Ingressos reals',
            gastosReales: 'Despeses reals',
            ahorrosReales: 'Estalvis reals',
            realesSuffix: 'Real',
            periodoActivo: 'Període actiu',
            ratioAhorro: "Taxa d'estalvi"
        },

        // ===== CATEGORIES =====
        categorias: {
            gastos: 'Despeses',
            ingresos: 'Ingressos',
            categoriasGasto: 'Categories de despesa',
            categoriasIngreso: 'Categories d\'ingrés',
            nuevaCategoria: 'Nova categoria...',
            confirmarEliminar: 'Eliminar categoria "{nombre}"?',
            errorActualizar: 'Error en actualitzar la categoria',
            errorEliminar: 'Error en eliminar la categoria',
            errorAgregar: 'Error: {error}',
            errorConexion: 'Error de connexió: {error}',
            noPudoAgregar: 'No s\'ha pogut afegir la categoria'
        },

        // ===== DESPESES =====
        gastos: {
            puntuales: 'Despeses puntuals',
            mensuales: 'Despeses mensuals',
            descripcion: 'Descripció...',
            desde: 'Des de',
            hasta: 'Fins a',
            frecuencia: 'Freqüència',
            frecMensual: 'Mensual',
            frecTrimestral: 'Trimestral',
            frecSemestral: 'Semestral',
            frecAnual: 'Anual',
            ipc: 'IPC %',
            montoAjustado: 'Import ajustat',
            ipcPlaceholder: '0.00',
            mostrarAntiguos: 'Mostrar antics',
            ocultarAntiguos: 'Amagar antics',
            fraccionar: 'Fraccionar',
            descripcionRequerida: 'Descripció requerida',
            montoInvalido: 'Import invàlid',
            formatoDesde: "El camp 'Des de' ha de tenir format YYYY-MM",
            formatoHasta: "El camp 'Fins a' ha de tenir format YYYY-MM",
            seleccionaFecha: 'Selecciona una data',
            ingresaDescripcion: 'Introdueix una descripció',
            seleccionaCategoria: 'Selecciona una categoria',
            parteFraccion: ' (part {parte}/{total})'
        },

        // ===== INGRESSOS =====
        ingresos: {
            puntuales: 'Ingressos puntuals',
            mensuales: 'Ingressos mensuals',
            cuenta_remunerada: 'Compte remunerat',
            desde: 'Des de',
            hasta: 'Fins a',
            aportacionInicial: 'Aportació inicial',
            aportacionMensual: 'Aportació mensual',
            interes: 'Interès (%)',
            retencion: 'Retenció (%)',
            interesGenerado: 'Interès generat',
            interesNeto: 'Interès net',
            mostrarAntiguos: 'Mostrar antics',
            ocultarAntiguos: 'Amagar antics',
            assets: 'Actius',
            montoInvalido: 'Import invàlid',
            formatoDesde: "El camp 'Des de' ha de tenir format YYYY-MM",
            formatoHasta: "El camp 'Fins a' ha de tenir format YYYY-MM",
            seleccionaFecha: 'Selecciona una data',
            ingresaDescripcion: 'Introdueix una descripció',
            seleccionaCategoria: 'Selecciona una categoria',
            ingresaDesde: "Introdueix el mes 'des de' en format YYYY-MM",
            ingresaHasta: "Introdueix el mes 'fins a' en format YYYY-MM",
            montoInicialInvalido: 'Import inicial invàlid',
            desdeNoMayorHasta: "El mes 'des de' no pot ser major que 'fins a'",
            placeholderDescripcion: 'Descripció...',
            placeholderMonto: '0.00',
            placeholderYYYYMM: 'YYYY-MM',
            placeholderInteres: '0.00',
            placeholderRetencion: '0.00',
            placeholderAportacion: '0.00',
            errorGuardar: 'Error en desar'
        },

        // ===== IMPOSTOS =====
        impuestos: {
            puntualesTitulo: 'Impostos Puntuals',
            mensualesTitulo: 'Impostos Mensuals',
            mostrarAntiguos: 'Mostrar antics',
            descripcionRequerida: 'Descripció requerida',
            montoInvalido: 'Import invàlid',
            formatoDesde: "El camp 'Des de' ha de tenir format YYYY-MM",
            formatoHasta: "El camp 'Fins a' ha de tenir format YYYY-MM",
            fechaRequerida: 'Data requerida',
            categoriaRequerida: 'Categoria requerida'
        },

        // ===== FORMULARIS =====
        formularios: {
            guardar: 'Desar',
            cancelar: 'Cancel·lar',
            editar: 'Editar',
            eliminar: 'Eliminar',
            agregar: 'Afegir',
            nombre: 'Nom',
            descripcion: 'Descripció',
            monto: 'Import',
            categoria: 'Categoria',
            fecha: 'Data',
            desde: 'Des de',
            hasta: 'Fins a',
            bruto: 'Brut',
            confirmarEliminar: 'Estàs segur que vols eliminar això?',
            si: 'Sí',
            no: 'No',
            aceptar: 'Acceptar',
            placeholderDescripcion: 'Descripció...',
            placeholderMonto: '0.00',
            placeholderYYYYMM: 'YYYY-MM',
            placeholderNumeroPartes: 'Nº',
            formatoYYYYMM: 'Format: YYYY-MM',
            numeroPartes: 'Nombre de parts'
        },

        // ===== MODALS =====
        modal: {
            informacion: 'Informació',
            error: 'Error',
            advertencia: 'Advertència',
            confirmar: 'Confirmar'
        },

        // ===== BOTONS =====

        // ===== PESTANYES =====

        // ===== MISSATGES =====
        mensajes: {
            noHayDatos: 'No hi ha dades disponibles',
            errorGuardando: 'Error guardant dades',
            errorEliminando: 'Error eliminant dades',
            errorCargando: 'Error en carregar les dades'
        },

        // ===== TAULES =====
        tablas: {
            sinResultados: 'Sense resultats',
            truncada: 'Només es mostren els {n} registres més recents d\'aquesta taula.',
            fecha: 'Data',
            descripcion: 'Descripció',
            monto: 'Import',
            categoria: 'Categoria',
            acciones: 'Accions',
            mostrandoRegistros: 'Mostrant {0} de {1} registres'
        },

        // ===== ERRORS =====

        // ===== CONFIRMACIONS =====

        // ===== INVERSIONS =====
        inversiones: {
            titulo: 'Inversions',
            tabs: {
                activos: 'Posicions',
                cartera: 'Cartera',
                operaciones: 'Operacions',
                dividendos: 'Dividends',
                resumen: 'Resum'
            },
            posicionesAbiertas: 'Posicions obertes',
            actualizarPrecios: 'Actualitzar preus',
            notaPosiciones: 'Les posicions es calculen automàticament a partir de les operacions registrades.',
            kpi: {
                invertido: 'Invertit',
                valorActual: 'Valor actual',
                pnlLatente: 'P&L latent',
                dividendosNetos: 'Dividends nets',
                comisiones: 'Comissions',
                rentabilidadTotal: 'Rendibilitat total',
                gpRealizado: 'G/P realitzat',
                rendimientoTotal: 'Rendiment total €',
                totalOps: 'Total operacions',
                compras: 'Compres',
                ventas: 'Vendes',
                tickersUnicos: 'Tickers únics',
                gpTotalVentas: 'G/P total vendes'
            },
            distribucionCartera: 'Distribució de cartera',
            sinPosiciones: 'Sense posicions',
            rendimientoPorActivo: 'Rendiment per actiu (P&L €)',
            sinDatosPnl: 'Sense dades de P&L',
            rendimientoHistorico: 'Evolució P&L (realitzat + latent)',
            rendimientoEnPeriodo: 'P&L acumulat al final del període',
            cargandoHistorico: 'Carregant dades històriques...',
            importarCSV: 'Importar CSV',
            compra: 'Compra',
            venta: 'Venda',
            dividendosCobrados: 'Dividends cobrats',
            sincronizarYahoo: 'Sincronitzar des de Yahoo',
            notaDividendos: 'Els dividends es calculen automàticament segons les accions que tenies en cada data de pagament.',
            resumenOperaciones: 'Resum d’operacions',
            mejoresVentasPct: '🏆 Millors vendes per %',
            peoresVentasPct: '💀 Pitjors vendes per %',
            mejoresVentasEur: 'Millors vendes per €',
            peoresVentasEur: 'Pitjors vendes per €',
            accionesMasMovidas: 'Accions més mogudes',
            cerrarPosicion: 'Tancar posició',
            notaCerrarPosicion: 'Es registrarà una operació de venda amb les dades indicades.',
            confirmarVenta: 'Confirmar venda',
            importarOperaciones: 'Importar operacions',
            sinPosicionesAbiertas: 'Sense posicions obertes. Afegeix operacions de compra.',
            sinOperaciones: 'Sense operacions registrades',
            sinDividendos: 'Sense dividends. Prem "Sincronitzar" per obtenir-los de Yahoo Finance.',
            sincronizando: 'Sincronitzant…',
            sinDividendosEncontrados: 'Sense dividends trobats',
            camposObligatorios: 'Ticker, data, quantitat i preu són obligatoris.',
            confirmarEliminarOp: 'Eliminar aquesta operació?',
            sinOperacionesSeleccionadas: 'No hi ha operacions seleccionades.',
            cargando: 'Carregant…'
        },

        // ===== BORSA =====
    };
