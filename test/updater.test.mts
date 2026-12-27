// Tests zu den automatischen Updates (TN-158), mit nachgebautem 'electron' und 'electron-updater'.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const calls: string[] = [];
let autoUpdater: any;
const fake = (name: string, exports: object) => {
  const id = require.resolve(name);
  require.cache[id] = { id, filename: id, loaded: true, exports } as unknown as NodeJS.Module;
};
fake('electron', { shell: { openExternal: (url: string) => { calls.push(url); } } });
fake('electron-updater', { get autoUpdater() { return autoUpdater; } });
const { Updater } = require('../out/main/updater.js') as typeof import('../out/main/updater.js');

for (const portable of [false, true]) {
  test(`updater: ${portable ? 'portable only announces' : 'installed version downloads and installs'}`, async (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] });
    calls.length = 0;
    autoUpdater = Object.assign(new EventEmitter(), {
      checkForUpdates: async () => ({ downloadPromise: Promise.reject(new Error('offline')) }),
      quitAndInstall: () => { calls.push('install'); },
    });
    const updater = new Updater();
    updater.portable = portable;
    const seen: unknown[] = [];
    updater.on('status', s => seen.push(s));
    updater.start();
    await updater.check(); // darf trotz fehlgeschlagenem Download nicht werfen
    assert.equal(autoUpdater.autoDownload, !portable);

    autoUpdater.emit('update-available', { version: '1.2.0' });
    assert.equal(seen.length, portable ? 1 : 0);
    const event = portable ? 'update-available' : 'update-downloaded';
    autoUpdater.emit(event, { version: '1.2.0' });
    autoUpdater.emit(event, { version: '1.2.0' });
    autoUpdater.emit(event, { version: '1.3.0' });
    assert.deepEqual(seen, [{ version: '1.2.0', portable }, { version: '1.3.0', portable }]);

    updater.install();
    assert.deepEqual(calls, [portable ? 'https://github.com/erik-m92/klipp-release/releases/latest' : 'install']);
  });
}
