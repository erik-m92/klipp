import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'src/renderer');

// Strenge Content-Security-Policy im Build; der Vite-Dev-Server braucht Inline-Skripte und WebSockets.
const CSP_BUILD = "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; script-src 'self'";
const CSP_DEV = "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' ws://localhost:* http://localhost:*";

export default defineConfig(({ command }) => ({
  root,
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'csp',
      transformIndexHtml: html => html.replace('__CSP__', command === 'serve' ? CSP_DEV : CSP_BUILD),
    },
  ],
  server: { port: 5183, strictPort: false },
  build: {
    outDir: path.join(root, '../../out/renderer'),
    emptyOutDir: true,
    target: 'chrome130',
    rollupOptions: {
      input: {
        index: path.join(root, 'index.html'),
        popup: path.join(root, 'popup.html'),
      },
    },
  },
}));
