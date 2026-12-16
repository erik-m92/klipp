'use strict';
// Erzeugt die App- und Tray-Icons aus SVG. Unter macOS wird qlmanage genutzt,
// sonst rsvg-convert oder ImageMagick, falls vorhanden.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'klipp-icons-'));

// Vorlagen aus branding/; die Tray-Glyphe ist schwarz und wird umgefärbt
const appIcon = fs.readFileSync(path.join(root, 'branding/klipp-icon.svg'), 'utf8');
const trayGlyph = (color) => fs.readFileSync(path.join(root, 'branding/klipp-tray.svg'), 'utf8').replaceAll('#000000', color);

function render(svg, size, out) {
  const svgFile = path.join(tmp, path.basename(out, '.png') + '.svg');
  fs.writeFileSync(svgFile, svg);
  if (process.platform === 'darwin') {
    execFileSync('qlmanage', ['-t', '-s', String(size), '-o', tmp, svgFile], { stdio: 'ignore' });
    const produced = path.join(tmp, path.basename(svgFile) + '.png');
    fs.copyFileSync(produced, out);
    return;
  }
  try {
    execFileSync('rsvg-convert', ['-w', String(size), '-h', String(size), '-o', out, svgFile], { stdio: 'ignore' });
    return;
  } catch {}
  execFileSync('magick', ['-background', 'none', '-density', '300', svgFile, '-resize', `${size}x${size}`, out], { stdio: 'ignore' });
}

fs.mkdirSync(path.join(root, 'build'), { recursive: true });
fs.mkdirSync(path.join(root, 'src/assets'), { recursive: true });
render(appIcon, 1024, path.join(root, 'build/icon.png'));
render(appIcon, 256, path.join(root, 'src/assets/icon.png'));
render(trayGlyph('#000000'), 16, path.join(root, 'src/assets/trayTemplate.png'));
render(trayGlyph('#000000'), 32, path.join(root, 'src/assets/trayTemplate@2x.png'));
render(trayGlyph('#ffffff'), 32, path.join(root, 'src/assets/tray-win.png'));
console.log('Icons erzeugt in build/ und src/assets/');
