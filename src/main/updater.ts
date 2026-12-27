import { EventEmitter } from 'node:events';
import { shell } from 'electron';
import { autoUpdater, type UpdateInfo } from 'electron-updater';
import type { UpdateStatus } from './types';

const RELEASES_URL = 'https://github.com/erik-m92/klipp-release/releases/latest';
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000; // Klipp laeuft oft tagelang im Tray

// Laedt neue Versionen im Hintergrund; electron-updater installiert sie beim naechsten Beenden.
export class Updater extends EventEmitter {
  status: UpdateStatus | null = null;
  // Setzt der Starter der portablen EXE. Sie kann sich nicht selbst ersetzen, dort gibt es nur den Hinweis.
  portable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);

  start(): void {
    autoUpdater.autoDownload = !this.portable;
    autoUpdater.on(this.portable ? 'update-available' : 'update-downloaded', ({ version }: UpdateInfo) => {
      if (this.status?.version === version) return; // jede Pruefung meldet dieselbe Version erneut
      this.status = { version, portable: this.portable };
      this.emit('status', this.status);
    });
    autoUpdater.on('error', err => console.warn('Update fehlgeschlagen', err.message));
    this.check();
    setInterval(() => this.check(), CHECK_EVERY_MS);
  }

  // Fehler meldet schon das 'error'-Ereignis, hier nur die abgelehnten Promises abfangen.
  check(): Promise<unknown> {
    return autoUpdater.checkForUpdates().then(r => r?.downloadPromise).catch(() => {});
  }

  install(): void {
    if (this.portable) shell.openExternal(RELEASES_URL);
    else autoUpdater.quitAndInstall();
  }
}
