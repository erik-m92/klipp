import fs from 'node:fs';
import path from 'node:path';
import { shell } from 'electron';

// Windows meldet bei fehlenden Pfaden nichts, der Klick wirkt dann tot. Deshalb immer bis zum Ordner zurueckfallen.
export async function openFile(filePath: string | null, downloadDir: string): Promise<void> {
  if (filePath && fs.existsSync(filePath) && !(await shell.openPath(filePath))) return;
  await showInFolder(filePath, downloadDir);
}

export async function showInFolder(filePath: string | null, downloadDir: string): Promise<void> {
  if (filePath && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
    return;
  }
  const dir = filePath && path.dirname(filePath);
  await openDir(dir && fs.existsSync(dir) ? dir : downloadDir);
}

export async function openDir(dir: string): Promise<string> {
  try { fs.mkdirSync(dir, { recursive: true }); } catch {}
  return shell.openPath(dir);
}
