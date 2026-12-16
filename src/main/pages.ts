// Laedt die React-Oberflaeche: im Entwicklungsmodus vom Vite-Server, sonst aus dem Build (out/renderer).
import path from 'node:path';
import type { BrowserWindow } from 'electron';

const DEV_URL = process.env.VITE_DEV_SERVER_URL || '';
// Kompiliert liegt diese Datei in out/main, der Renderer-Build in out/renderer.
const BUILD_DIR = path.join(__dirname, '../renderer');

export function loadPage(win: BrowserWindow, page: string): Promise<void> {
  if (DEV_URL) return win.loadURL(DEV_URL.replace(/\/$/, '') + '/' + page);
  return win.loadFile(path.join(BUILD_DIR, page));
}
