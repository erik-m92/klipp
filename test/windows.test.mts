// Tests zu den Windows-Fehlern TN-155 (Zwischenablage) und TN-157 (Oeffnen), mit nachgebautem 'electron'.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const calls: string[] = [];
let openError = '';
let readText: () => Promise<string> = async () => '';
const id = require.resolve('electron');
require.cache[id] = { id, filename: id, loaded: true, exports: {
  shell: {
    openPath: async (p: string) => { calls.push('open ' + p); return openError; },
    showItemInFolder: (p: string) => { calls.push('show ' + p); },
  },
  clipboard: { readText: () => readText() },
} } as unknown as NodeJS.Module;
const { ClipboardWatcher } = require('../out/main/clipboard.js') as typeof import('../out/main/clipboard.js');
const { openFile, showInFolder } = require('../out/main/files.js') as typeof import('../out/main/files.js');

const url = (n: number) => `https://youtu.be/abcdefgh${n}`;

test('clipboard: detects several links, survives a hanging and a failing read', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const watcher = new ClipboardWatcher();
  const found: string[] = [];
  watcher.on('link', (l: { url: string }) => found.push(l.url));
  readText = async () => url(1);
  await watcher.tick();
  readText = () => new Promise(() => {});
  const hanging = watcher.tick();
  t.mock.timers.tick(3000);
  await hanging;
  readText = async () => { throw new Error('locked'); };
  await watcher.tick();
  readText = async () => url(1); // unveraendert: nicht nochmal anbieten
  await watcher.tick();
  readText = async () => url(2);
  await watcher.tick();
  assert.deepEqual(found, [url(1), url(2)]);
});

test('open: special characters, missing file and failed open fall back to the folder', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'klipp-test-'));
  try {
    const file = path.join(dir, 'Käse： Größe ｜ 日本.mp4');
    const missing = path.join(dir, 'weg.mp4');
    fs.writeFileSync(file, '');
    await openFile(file, '/downloads');
    await showInFolder(file, '/downloads');
    await openFile(missing, '/downloads');
    openError = 'no app';
    await openFile(file, '/downloads');
    await showInFolder(null, dir);
    assert.deepEqual(calls, ['open ' + file, 'show ' + file, 'open ' + dir, 'open ' + file, 'show ' + file, 'open ' + dir]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
