'use strict';
// Erzeugt die App- und Tray-Icons aus SVG. Unter macOS wird qlmanage genutzt,
// sonst rsvg-convert oder ImageMagick, falls vorhanden.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytdl-icons-'));

const appIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1f69ff"/><stop offset="1" stop-color="#6d3cf5"/>
    </linearGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#000" flood-opacity="0.35"/></filter>
  </defs>
  <rect x="64" y="64" width="896" height="896" rx="220" fill="#070a12"/>
  <rect x="96" y="96" width="832" height="832" rx="200" fill="url(#bg)"/>
  <rect x="96" y="96" width="832" height="832" rx="200" fill="url(#sheen)"/>
  <g filter="url(#shadow)">
    <path d="M400 300 L660 452 L400 604 Z" fill="#ffffff"/>
    <path d="M512 620 v180" stroke="#ffffff" stroke-width="54" stroke-linecap="round"/>
    <path d="M420 720 L512 812 L604 720" fill="none" stroke="#ffffff" stroke-width="54" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

const trayGlyph = (color) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <path d="M9 4 L25 13 L9 22 Z" fill="${color}"/>
  <path d="M16 20 v8" stroke="${color}" stroke-width="3.2" stroke-linecap="round"/>
  <path d="M11.5 24 L16 28.5 L20.5 24" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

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
