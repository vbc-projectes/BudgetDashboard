/**
 * Serie del gráfico de evolución de Inversiones (P&L con precios rellenados
 * hacia delante). Fija el resultado para REN-07 (búsqueda binaria en lugar de
 * ordenar las fechas en cada consulta).
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const dias = n => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test('P&L diario con huecos de precio rellenados con el último cierre', async () => {
    const { window } = new JSDOM(`<!doctype html><canvas id="invChartEvolution"></canvas>
        <div id="invChartEvolutionLoading"></div><div id="invChartEvolutionEmpty"></div><span id="invEvolLabel"></span>`,
    { runScripts: 'outside-only' });
    window.TabTextUtils = { escapeHtml: s => String(s) };
    window.traducir = (k, f) => f || k;
    const graficos = [];
    window.Chart = function (canvas, cfg) { graficos.push(cfg); this.destroy = () => {}; };
    const historias = {
        // AAA cotiza todos los días; BBB tiene huecos (sin cierre el día 3 ni el 1)
        AAA: [[5, 10], [4, 11], [3, 12], [2, 13], [1, 14]],
        BBB: [[5, 100], [4, 90], [2, 80]]
    };
    window.fetch = jest.fn(async (url) => {
        const ticker = decodeURIComponent(url.split('/').pop());
        return { ok: true, json: async () => ({ data: (historias[ticker] || []).map(([n, p]) => ({ fecha: dias(n), precio_cierre: p })) }) };
    });
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/shared/fechas.js'), 'utf8'));
    window.eval(fs.readFileSync(path.join(__dirname, '../public/js/tabModules/utils/uiCommonUtils.js'), 'utf8'));
    window.eval(fs.readFileSync(path.join(__dirname, '../public/Pestañas/inversiones/inversiones.js'), 'utf8'));
    window._inv.operaciones = [
        { ticker: 'AAA', tipo: 'compra', cantidad: 10, precio_unitario: 10, comision: 0, fecha: dias(5) },
        { ticker: 'BBB', tipo: 'compra', cantidad: 1, precio_unitario: 100, comision: 1, fecha: dias(4) },
        { ticker: 'AAA', tipo: 'venta', cantidad: 5, precio_unitario: 13, comision: 0, fecha: dias(2) }
    ];

    await window._renderEvolutionChart('3mo');

    expect(graficos).toHaveLength(1);
    const { labels, datasets } = graficos[0].data;
    expect(labels).toEqual([5, 4, 3, 2, 1].map(dias));
    // invertido: 100 | 201 | 201 | 201-65=136 | 136
    // valor:     10·10=100 | 10·11+90=200 | 10·12+90(relleno)=210 | 5·13+80=145 | 5·14+80(relleno)=150
    expect(datasets[0].data).toEqual([0, -1, 9, 9, 14]);
    window.close();
});
