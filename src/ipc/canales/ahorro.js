'use strict';
/**
 * Hucha, sub-huchas y cuenta remunerada.
 * Equivale a routes/hucha.js y routes/cuentaRemunerada.js.
 */
const HuchaService = require('../../services/HuchaService');
const SubHuchaService = require('../../services/SubHuchaService');
const huchaResumen = require('../../services/huchaResumenService');
const CuentaRemuneradaCrudService = require('../../services/CuentaRemuneradaCrudService');

const OK = () => ({ success: true });

module.exports = function registrar({ handle }) {
    const hucha = new HuchaService();
    handle('get-hucha', async () => hucha.getAll());
    handle('get-hucha-resumen', async (event, p) => huchaResumen.getResumen(p));
    handle('add-hucha', async (event, data) => { await hucha.add(data); return OK(); });
    handle('update-hucha', async (event, data) => { await hucha.update(data); return OK(); });
    handle('delete-hucha', async (event, data) => { await hucha.delete(data.id); return OK(); });

    const subHuchas = new SubHuchaService();
    handle('get-sub-huchas', async (event, p) => subHuchas.getAllConSaldo(p?.mes));
    handle('add-sub-hucha', async (event, data) => { await subHuchas.add(data); return OK(); });
    handle('update-sub-hucha', async (event, data) => { await subHuchas.update(data); return OK(); });
    handle('delete-sub-hucha', async (event, data) => { await subHuchas.delete(data.id); return OK(); });
    handle('get-sub-huchas-puntuales', async () => subHuchas.getAllPuntuales());
    handle('get-sub-hucha-puntuales', async (event, id) => subHuchas.getPuntuales(id));
    handle('add-sub-hucha-puntual', async (event, data) => { await subHuchas.addPuntual(data); return OK(); });
    handle('delete-sub-hucha-puntual', async (event, data) => { await subHuchas.deletePuntual(data.id); return OK(); });

    // Mismo servicio que routes/cuentaRemunerada.js (ARQ-01).
    const cr = new CuentaRemuneradaCrudService();
    handle('get-cuenta-remunerada', async () => cr.getAll());
    handle('add-cuenta-remunerada', async (event, data) => cr.add(data));
    handle('update-cuenta-remunerada', async (event, data) => cr.update(data));
    handle('delete-cuenta-remunerada', async (event, data) => cr.delete(data));
    handle('cuenta-remunerada-set-link', async (event, data) => cr.setLink(data));
    handle('cr-get-saldo-hoy', async (event, data) => cr.getSaldoHoy(data));
    handle('cr-informe-fiscal', async () => cr.getInformeFiscal());

    // Tablas hijas: el id del GET/POST es el de la cuenta; el del DELETE, el de la fila.
    const hijas = [
        ['aportaciones', 'cr-get-aportaciones', 'cr-add-aportacion', 'cr-delete-aportacion'],
        ['ajustes', 'cr-get-ajustes', 'cr-add-ajuste', 'cr-delete-ajuste'],
        ['tiposInteres', 'cr-get-tipos-interes', 'cr-add-tipo-interes', 'cr-delete-tipo-interes'],
    ];
    for (const [nombre, listar, anadir, borrar] of hijas) {
        handle(listar, async (event, data) => cr.listar(nombre, data?.id));
        handle(anadir, async (event, data) => cr.anadir(nombre, data?.id, data));
        handle(borrar, async (event, data) => cr.borrar(nombre, data?.id));
    }
};
