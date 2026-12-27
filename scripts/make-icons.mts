// Erzeugt die App- und Tray-Icons aus branding/*.svg: npm run icons.
// Electron rendert die SVGs, weil qlmanage den transparenten Hintergrund weiß füllt.
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const read = (name: string): string => fs.readFileSync(path.join(root, 'branding', name), 'utf8');

const macIcon = read('klipp-icon.svg'); // mit Rand nach Apples Raster
const winIcon = read('klipp-icon-win.svg'); // füllt die Fläche
const tray = read('klipp-tray.svg'); // schwarz; macOS färbt „Template“ selbst um, für Windows weiß

const icons = [
  { file: 'build/icon.png', size: 1024, svg: macIcon },
  { file: 'build/icon-win.png', size: 1024, svg: winIcon },
  { file: 'src/assets/icon.png', size: 256, svg: winIcon },
  { file: 'src/assets/trayTemplate.png', size: 16, svg: tray },
  { file: 'src/assets/trayTemplate@2x.png', size: 32, svg: tray },
  { file: 'src/assets/tray-win.png', size: 32, svg: tray.replaceAll('#000000', '#ffffff') },
];

// Kein await auf oberster Ebene: Das hielte Electron vor „ready“ an.
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, transparent: true, frame: false, webPreferences: { offscreen: true } });
  for (const { file, size, svg } of icons) {
    win.setContentSize(size, size);
    const src = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
    const html = `<body style="margin:0;background:transparent;overflow:hidden"><img src="${src}" style="display:block;width:${size}px;height:${size}px"></body>`;
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    await new Promise(r => setTimeout(r, 300));
    const image = (await win.webContents.capturePage()).resize({ width: size, height: size, quality: 'best' });
    fs.writeFileSync(path.join(root, file), image.toPNG());
    console.log(file, image.getSize());
  }
  app.quit();
}).catch((err: unknown) => {
  console.error(err);
  app.exit(1);
});
