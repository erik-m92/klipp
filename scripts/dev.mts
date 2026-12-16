// Entwicklungsmodus: startet den Vite-Server (Hot Reload fuer die React-Oberflaeche) und danach Electron.
// Den Hauptprozess kompiliert "npm run dev" vorher mit tsc.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const root = path.join(import.meta.dirname, '..');
const server = await createServer({ configFile: path.join(root, 'vite.config.ts') });
await server.listen();
const url = server.resolvedUrls!.local[0];
console.log('Vite laeuft auf', url);
// Das electron-Paket exportiert per CommonJS den Pfad zur Electron-Binary.
const electron = createRequire(import.meta.url)('electron') as string;
const child = spawn(electron, ['.'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
});
child.on('exit', async (code) => {
  await server.close();
  process.exit(code || 0);
});
