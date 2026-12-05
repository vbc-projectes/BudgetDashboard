/**
 * BUG-14: el calendario de Gastos aplica el IPC igual que el dashboard
 * (una subida por aniversario completo, no por cambio de año natural).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { calcularMontoIpc } = require('../src/utils/calculations');

const leer = rel => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const flush = () => new Promise(r => setTimeout(r, 0));

async function calendarioCon(gastosMensuales) {
    const { window } = new JSDOM(`<!doctype html>
        <div id="gastoCalTitle"></div><div id="gastoCalSummary"></div>
        <button id="gastoCalNext"></button><button id="gastoCalToday"></button>`, { runScripts: 'outside-only' });
    window.TabTextUtils = { escapeHtml: s => String(s) };
    window.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ gastos_puntuales: [], gastos_mensuales: gastosMensuales }) }));
    window.eval(leer('public/js/shared/recurrentes.js'));
    window.eval(leer('public/js/datosCompartidos.js'));
    window.eval(leer('public/js/tabModules/gastos/gastos.calendar.js'));
    window.initGastosCalendar();
    await flush();
    return window;
}

/** Avanza el calendario hasta año/mes (1-12) desde el mes actual. */
function irA(window, anio, mes) {
    const hoy = new Date();
    const pasos = (anio - hoy.getFullYear()) * 12 + (mes - (hoy.getMonth() + 1));
    window.document.getElementById('gastoCalToday').click();
    for (let i = 0; i < pasos; i++) window.document.getElementById('gastoCalNext').click();
}

const importeChip = window => window.document.querySelector('.gcal-chip strong').textContent.replace(/\s/g, '');

test('diciembre → enero siguiente: aún no hay subida de IPC', async () => {
    const Y = new Date().getFullYear();
    const window = await calendarioCon([{ descripcion: 'Alquiler', monto: 100, ipc_porcentaje: 10, desde: `${Y}-12`, hasta: '9999-12', frecuencia_meses: 1 }]);

    irA(window, Y + 1, 1);
    expect(importeChip(window)).toBe('100,00€');
    expect(calcularMontoIpc(100, 10, `${Y}-12`, `${Y + 1}-01`)).toBe(100); // backend, mismo resultado

    irA(window, Y + 1, 12); // primer aniversario
    expect(importeChip(window)).toBe('110,00€');
});
