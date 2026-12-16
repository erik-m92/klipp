import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { app } from 'electron';
import type { SettingsData } from './types';

const DEFAULTS: SettingsData = {
  downloadDir: '',          // wird beim Start mit dem Downloads-Ordner gefuellt
  defaultFormat: 'mp4',     // 'mp4' | 'mp3'
  videoQuality: '1080',     // 'best' | '2160' | '1440' | '1080' | '720' | '480'
  audioQuality: '0',        // '0' (beste VBR) | '320K' | '192K' | '128K'
  clipboardWatch: true,
  popupAutoHideSec: 15,
  runInBackground: true,
  launchAtLogin: false,
  notifyOnDone: true,
  maxConcurrent: 2,
  backgroundHintShown: false,
};

export class Settings extends EventEmitter {
  file: string;
  data: SettingsData;

  constructor() {
    super();
    this.file = path.join(app.getPath('userData'), 'settings.json');
    this.data = { ...DEFAULTS, downloadDir: app.getPath('downloads'), ...this.load() };
    if (!this.data.downloadDir) this.data.downloadDir = app.getPath('downloads');
  }

  load(): Partial<SettingsData> {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      return {};
    }
  }

  save(): void {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2));
    } catch (err) {
      console.error('Einstellungen konnten nicht gespeichert werden', err);
    }
  }

  get(): SettingsData {
    return { ...this.data };
  }

  // patch kommt per IPC aus dem Renderer: nur bekannte Schluessel uebernehmen.
  set(patch: Partial<SettingsData> | null | undefined): SettingsData {
    const allowed: Record<string, unknown> = {};
    for (const key of Object.keys(patch || {})) {
      if (key in DEFAULTS) allowed[key] = (patch as Record<string, unknown>)[key];
    }
    this.data = { ...this.data, ...allowed };
    this.save();
    this.emit('change', this.get());
    return this.get();
  }
}
