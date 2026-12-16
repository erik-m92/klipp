import { EventEmitter } from 'node:events';
import { clipboard } from 'electron';
import { parseLink } from './links';

// Electron hat kein Clipboard-Event, also wird regelmaessig gelesen (wie bei Arroxy).
// clipboard.readText() liefert in aktuellen Electron-Versionen ein Promise.
export class ClipboardWatcher extends EventEmitter {
  intervalMs: number;
  timer: NodeJS.Timeout | null = null;
  lastText: string | null = null;
  reading = false;
  starting = false;
  generation = 0;

  constructor(intervalMs = 700) {
    super();
    this.intervalMs = intervalMs;
  }

  get running(): boolean {
    return this.timer !== null || this.starting;
  }

  start(): void {
    if (this.timer || this.starting) return;
    const generation = ++this.generation;
    this.starting = true;
    // Was jetzt schon in der Zwischenablage liegt, ist alt und wird nicht angeboten.
    this.read().then((text) => {
      if (generation !== this.generation) return;
      this.starting = false;
      this.lastText = text;
      this.timer = setInterval(() => void this.tick(), this.intervalMs);
    });
  }

  stop(): void {
    this.generation++;
    this.starting = false;
    this.reading = false;
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async read(): Promise<string> {
    try {
      const value: unknown = await clipboard.readText();
      return typeof value === 'string' ? value : '';
    } catch {
      return '';
    }
  }

  async tick(): Promise<void> {
    if (this.reading) return;
    this.reading = true;
    const generation = this.generation;
    const text = await this.read();
    this.reading = false;
    if (generation !== this.generation) return;
    if (text === this.lastText) return;
    this.lastText = text;
    if (!text || text.length > 2000) return;
    const link = parseLink(text);
    if (link) this.emit('link', link);
  }
}
