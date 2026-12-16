import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { Readable, Transform } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { EventEmitter } from 'node:events';
import { app, net } from 'electron';
import type { BinStatus } from './types';

const fsp = fs.promises;
const IS_WIN = process.platform === 'win32';
const EXE = IS_WIN ? '.exe' : '';
// Statische ffmpeg-Builds (dieselben, die das npm-Paket ffmpeg-static nutzt).
const FFMPEG_STATIC_TAG = 'b6.1.1';
// SHA-256 der .gz-Dateien dieses Tags (GitHub-Release-API, Feld "digest"). Bei neuem Tag mit aendern.
const FFMPEG_SHA256: Record<string, string> = {
  'ffmpeg-darwin-arm64.gz': '8923876afa8db5585022d7860ec7e589af192f441c56793971276d450ed3bbfa',
  'ffmpeg-darwin-x64.gz': '929b375c1182d956c51f7ac25e0b2b0411fb01f6f407aa15c9758efeb4242106',
  'ffmpeg-linux-arm64.gz': '754a678672298bc68156adff58aa7385a592c2b30b1d0ae8750c45c915c4bac0',
  'ffmpeg-linux-x64.gz': 'bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa',
  'ffmpeg-win32-x64.gz': '8883a3dffbd0a16cf4ef95206ea05283f78908dbfb118f73c83f4951dcc06d77',
};
const YTDLP_UPDATE_INTERVAL_MS = 7 * 24 * 3600 * 1000;
const YTDLP_VERSION_RE = /^(\d{4}\.\d{2}\.\d{2}\S*)/m;

function ytDlpAsset(): string {
  switch (process.platform) {
    case 'win32': return process.arch === 'arm64' ? 'yt-dlp_arm64.exe' : 'yt-dlp.exe';
    case 'darwin': return 'yt-dlp_macos'; // Universal-Binary (Intel + Apple Silicon)
    default: return process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
  }
}

function ffmpegAsset(): string {
  const arch = IS_WIN ? 'x64' : process.arch; // Windows-ARM laeuft x64 per Emulation
  return `ffmpeg-${process.platform}-${arch}.gz`;
}

function systemFfmpegCandidates(): string[] {
  const env = process.env;
  if (process.platform === 'darwin') {
    return ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/opt/local/bin/ffmpeg'];
  }
  if (IS_WIN) {
    return [
      path.join(env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'),
      path.join(env.ProgramData || 'C:\\ProgramData', 'chocolatey', 'bin', 'ffmpeg.exe'),
      'C:\\ffmpeg\\bin\\ffmpeg.exe',
    ];
  }
  return ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/snap/bin/ffmpeg'];
}

async function exists(file: string): Promise<boolean> {
  try {
    await fsp.access(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

interface RunResult { ok: boolean; stdout: string; stderr: string; error: Error | null }

function run(bin: string, args: string[], opts: { timeout?: number; env?: NodeJS.ProcessEnv } = {}): Promise<RunResult> {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: opts.timeout || 20000, windowsHide: true, maxBuffer: 4 * 1024 * 1024, env: opts.env }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), error: err });
    });
  });
}

async function findOnPath(name: string): Promise<string | null> {
  const r = await run(IS_WIN ? 'where' : 'which', [name], { timeout: 5000 });
  if (!r.ok) return null;
  const first = r.stdout.split(/\r?\n/).map(s => s.trim()).find(Boolean);
  return first || null;
}

function fmtMB(bytes: number): string {
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

const errMsg = (err: unknown): string => (err instanceof Error ? err.message : String(err));

export class Binaries extends EventEmitter {
  dir: string;
  status: BinStatus = { ytDlp: null, ffmpeg: null, busy: false, message: '', progress: null, error: null };
  private _ready: Promise<BinStatus> | null = null;

  constructor() {
    super();
    this.dir = path.join(app.getPath('userData'), 'bin');
  }

  managedPath(name: string): string {
    return path.join(this.dir, name + EXE);
  }

  getStatus(): BinStatus {
    return JSON.parse(JSON.stringify(this.status));
  }

  emitStatus(patch: Partial<BinStatus>): void {
    Object.assign(this.status, patch);
    this.emit('status', this.getStatus());
  }

  // Loest auf, sobald die laufende Pruefung fertig ist.
  ready(): Promise<BinStatus> {
    return this._ready || Promise.resolve(this.getStatus());
  }

  async ensure(): Promise<BinStatus> {
    if (this.status.busy) return this.ready();
    this._ready = (async () => {
      this.emitStatus({ busy: true, error: null, message: 'Checking tools …', progress: null });
      try {
        await fsp.mkdir(this.dir, { recursive: true });
        const errors: string[] = [];
        try { await this.ensureFfmpeg(); } catch (err) { errors.push(errMsg(err)); }
        try { await this.ensureYtDlp(); } catch (err) { errors.push(errMsg(err)); }
        this.emitStatus({ busy: false, message: '', progress: null, error: errors.length ? errors.join(' ') : null });
      } catch (err) {
        this.emitStatus({ busy: false, message: '', progress: null, error: errMsg(err) });
      }
      return this.getStatus();
    })();
    return this._ready;
  }

  async probeVersion(bin: string, args: string[], regex: RegExp, env?: NodeJS.ProcessEnv): Promise<string | null> {
    const r = await run(bin, args, { env });
    const out = (r.stdout + '\n' + r.stderr).trim();
    if (!r.ok && !out) return null;
    const m = out.match(regex);
    return m ? m[1] : (r.ok ? out.split(/\r?\n/)[0] : null);
  }

  async ensureYtDlp(): Promise<void> {
    const managed = this.managedPath('yt-dlp');
    if (await exists(managed)) {
      const version = await this.probeVersion(managed, ['--version'], YTDLP_VERSION_RE);
      if (version) {
        this.emitStatus({ ytDlp: { path: managed, source: 'managed', version } });
        // Abwarten: Downloads duerfen nicht starten, waehrend yt-dlp sich selbst ersetzt.
        await this.maybeAutoUpdate().catch(() => {});
        return;
      }
    }
    try {
      await this.downloadYtDlp();
      return;
    } catch (err) {
      console.warn('yt-dlp Download fehlgeschlagen:', errMsg(err));
    }
    const system = await findOnPath('yt-dlp');
    if (system) {
      const version = await this.probeVersion(system, ['--version'], YTDLP_VERSION_RE);
      this.emitStatus({ ytDlp: { path: system, source: 'system', version } });
      return;
    }
    throw new Error('Couldn’t download yt-dlp (no internet connection?).');
  }

  async downloadYtDlp(): Promise<void> {
    const managed = this.managedPath('yt-dlp');
    const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${ytDlpAsset()}`;
    await this.download(url, managed, { label: 'yt-dlp' });
    const version = await this.probeVersion(managed, ['--version'], YTDLP_VERSION_RE);
    if (!version) throw new Error('The downloaded yt-dlp won’t start.');
    this.emitStatus({ ytDlp: { path: managed, source: 'managed', version } });
  }

  // yt-dlp aendert sich oft (YouTube aendert sich oft): einmal pro Woche selbst aktualisieren.
  async maybeAutoUpdate(): Promise<void> {
    const stampFile = path.join(this.dir, 'yt-dlp.lastcheck');
    let last = 0;
    try { last = Number(await fsp.readFile(stampFile, 'utf8')) || 0; } catch {}
    if (Date.now() - last < YTDLP_UPDATE_INTERVAL_MS) return;
    // Nach einem Fehlschlag (offline) schon morgen neu versuchen, nicht erst in einer Woche und nicht bei jedem Start.
    const ok = await this.selfUpdate();
    await fsp.writeFile(stampFile, String(Date.now() - (ok ? 0 : YTDLP_UPDATE_INTERVAL_MS - 24 * 3600 * 1000)));
  }

  // Knopf "Aktualisieren": laeuft wie ensure() unter busy, damit Downloads so lange warten.
  async updateYtDlp(): Promise<BinStatus> {
    if (this.status.busy) return this.ready();
    const current = this.status.ytDlp;
    if (!current) return this.ensure();
    if (current.source === 'system') return this.getStatus();
    this._ready = (async () => {
      this.emitStatus({ busy: true });
      await this.selfUpdate();
      this.emitStatus({ busy: false });
      return this.getStatus();
    })();
    return this._ready;
  }

  // Ruft "yt-dlp -U" auf; true bei Erfolg.
  async selfUpdate(): Promise<boolean> {
    const current = this.status.ytDlp;
    if (!current) return false;
    this.emitStatus({ message: 'Updating yt-dlp …' });
    const r = await run(current.path, ['-U'], { timeout: 120000 });
    const version = await this.probeVersion(current.path, ['--version'], YTDLP_VERSION_RE);
    this.emitStatus({ message: '', ytDlp: { ...current, version: version || current.version }, error: r.ok ? null : (r.stderr.trim().split(/\r?\n/).pop() || 'Update failed') });
    return r.ok;
  }

  async ensureFfmpeg(): Promise<void> {
    const managed = this.managedPath('ffmpeg');
    const candidates = [...systemFfmpegCandidates()];
    const onPath = await findOnPath('ffmpeg');
    if (onPath) candidates.unshift(onPath);
    candidates.push(managed);
    for (const candidate of candidates) {
      if (!candidate || !(await exists(candidate))) continue;
      const version = await this.probeVersion(candidate, ['-version'], /ffmpeg version (\S+)/);
      if (version) {
        this.emitStatus({ ffmpeg: { path: candidate, source: candidate === managed ? 'managed' : 'system', version } });
        return;
      }
    }
    const asset = ffmpegAsset();
    const sha256 = FFMPEG_SHA256[asset];
    if (!sha256) throw new Error(`Couldn’t download ffmpeg: no checksum for ${asset}.`);
    const url = `https://github.com/eugeneware/ffmpeg-static/releases/download/${FFMPEG_STATIC_TAG}/${asset}`;
    try {
      await this.download(url, managed, { gunzip: true, label: 'ffmpeg', sha256 });
    } catch (err) {
      throw new Error('Couldn’t download ffmpeg: ' + errMsg(err));
    }
    const version = await this.probeVersion(managed, ['-version'], /ffmpeg version (\S+)/);
    if (!version) throw new Error('The downloaded ffmpeg won’t start.');
    this.emitStatus({ ffmpeg: { path: managed, source: 'managed', version } });
  }

  async download(url: string, dest: string, { gunzip = false, label = 'file', sha256 = null as string | null } = {}): Promise<void> {
    const hash = sha256 ? crypto.createHash('sha256') : null;
    this.emitStatus({ message: `Downloading ${label} …`, progress: 0 });
    const res = await net.fetch(url, { redirect: 'follow' });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${url}`);
    const total = Number(res.headers.get('content-length')) || 0;
    let received = 0;
    let lastEmit = 0;
    const counter = new Transform({
      transform: (chunk: Buffer, _enc, cb) => {
        received += chunk.length;
        if (hash) hash.update(chunk);
        const now = Date.now();
        if (now - lastEmit > 150) {
          lastEmit = now;
          this.emitStatus({
            progress: total ? received / total : null,
            message: `Downloading ${label} … ${fmtMB(received)}${total ? ' / ' + fmtMB(total) : ''}`,
          });
        }
        cb(null, chunk);
      },
    });
    const tmp = dest + '.part';
    const source = Readable.fromWeb(res.body as WebReadableStream);
    try {
      if (gunzip) await pipeline(source, counter, zlib.createGunzip(), fs.createWriteStream(tmp));
      else await pipeline(source, counter, fs.createWriteStream(tmp));
      if (hash && hash.digest('hex') !== sha256) throw new Error(`Checksum of ${label} doesn’t match.`);
    } catch (err) {
      await fsp.rm(tmp, { force: true }).catch(() => {});
      throw err;
    }
    await fsp.rename(tmp, dest);
    if (!IS_WIN) await fsp.chmod(dest, 0o755);
    this.emitStatus({ progress: null, message: '' });
  }
}
