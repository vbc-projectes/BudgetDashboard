/**
 * CAL-12: los iconos que usan el build y la ventana de Electron existen
 * (antes apuntaban a assets/, que no existe, y se usaba el icono por defecto).
 */
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const pkg = require('../package.json');

test('build.icon existe y es un PNG de al menos 512 px', () => {
    const icono = path.join(raiz, pkg.build.icon);
    expect(fs.existsSync(icono)).toBe(true);
    const cabecera = fs.readFileSync(icono);
    expect(cabecera.subarray(1, 4).toString()).toBe('PNG');
    expect(cabecera.readUInt32BE(16)).toBeGreaterThanOrEqual(512); // ancho (IHDR)
});

test('ningún icono por plataforma apunta a un fichero inexistente', () => {
    for (const plataforma of ['win', 'mac', 'linux']) {
        const icono = pkg.build[plataforma]?.icon;
        if (icono) expect(fs.existsSync(path.join(raiz, icono))).toBe(true);
    }
});

test('el icono de la ventana de main.js existe', () => {
    const codigo = fs.readFileSync(path.join(raiz, 'main.js'), 'utf8');
    const m = codigo.match(/const iconPath = path\.join\(__dirname, ([^)]+)\)/);
    expect(m).not.toBeNull();
    const partes = m[1].split(',').map(s => s.trim().replace(/^'|'$/g, ''));
    expect(fs.existsSync(path.join(raiz, ...partes))).toBe(true);
});
