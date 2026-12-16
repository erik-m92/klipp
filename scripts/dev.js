'use strict';
// Entwicklungsmodus: startet den Vite-Server (Hot Reload fuer die React-Oberflaeche) und danach Electron.
const { spawn } = require('node:child_process');
const path = require('node:path');

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ configFile: path.join(__dirname, '../vite.config.mjs') });
  await server.listen();
  const url = server.resolvedUrls.local[0];
  console.log('Vite laeuft auf', url);
  const electron = require('electron');
  const child = spawn(electron, ['.'], {
    cwd: path.join(__dirname, '..'),
    stdio: 'inherit',
    env: { ...process.env, VITE_DEV_SERVER_URL: url },
  });
  child.on('exit', async (code) => {
    await server.close();
    process.exit(code || 0);
  });
})();
