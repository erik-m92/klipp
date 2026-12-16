'use strict';
// Laedt die React-Oberflaeche: im Entwicklungsmodus vom Vite-Server, sonst aus dem Build (out/renderer).
const path = require('node:path');

const DEV_URL = process.env.VITE_DEV_SERVER_URL || '';
const BUILD_DIR = path.join(__dirname, '../../out/renderer');

function loadPage(win, page) {
  if (DEV_URL) return win.loadURL(DEV_URL.replace(/\/$/, '') + '/' + page);
  return win.loadFile(path.join(BUILD_DIR, page));
}

module.exports = { loadPage };
