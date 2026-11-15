'use strict';
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
const { Readable, Transform } = require('node:stream');
const { EventEmitter } = require('node:events');
const { app, net } = require('electron');

const IS_WIN = process.platform === 'win32';
const EXE = IS_WIN ? '.exe' : '';
// Statische ffmpeg-Builds (dieselben, die das npm-Paket ffmpeg-static nutzt).
const FFMPEG_STATIC_TAG = 'b6.1.1';
// SHA-256 der .gz-Dateien dieses Tags (GitHub-Release-API, Feld "digest"). Bei neuem Tag mit aendern.
const FFMPEG_SHA256 = {
  'ffmpeg-darwin-arm64.gz': '8923876afa8db5585022d7860ec7e589af192f441c56793971276d450ed3bbfa',
  'ffmpeg-darwin-x64.gz': '929b375c1182d956c51f7ac25e0b2b0411fb01f6f407aa15c9758efeb4242106',
  'ffmpeg-linux-arm64.gz': '754a678672298bc68156adff58aa7385a592c2b30b1d0ae8750c45c915c4bac0',
  'ffmpeg-linux-x64.gz': 'bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa',
  'ffmpeg-win32-x64.gz': '8883a3dffbd0a16cf4ef95206ea05283f78908dbfb118f73c83f4951dcc06d77',
};
const YTDLP_UPDATE_INTERVAL_MS = 7 * 24 * 3600 * 1000;

function ytDlpAsset() {
  switch (process.platform) {
    case 'win32': return process.arch === 'arm64' ? 'yt-dlp_arm64.exe' : 'yt-dlp.exe';
    case 'darwin': return 'yt-dlp_macos'; // Universal-Binary (Intel + Apple Silicon)
    default: return process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
  }
}

function ffmpegAsset() {
  const arch = IS_WIN ? 'x64' : process.arch; // Windows-ARM laeuft x64 per Emulation
  return `ffmpeg-${process.platform}-${arch}.gz`;
}

function systemFfmpegCandidates() {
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

async function exists(file) {
  try {
    await fsp.access(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function run(bin, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: opts.timeout || 20000, windowsHide: true, maxBuffer: 4 * 1024 * 1024, env: opts.env }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), error: err });
    });
  });
}

async function findOnPath(name) {
  const r = await run(IS_WIN ? 'where' : 'which', [name], { timeout: 5000 });
  if (!r.ok) return null;
  const first = r.stdout.split(/\r?\n/).map(s => s.trim()).find(Boolean);
  return first || null;
}

function fmtMB(bytes) {
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

class Binaries extends EventEmitter {
  constructor() {
    super();
    this.dir = path.join(app.getPath('userData'), 'bin');
    this.status = { ytDlp: null, ffmpeg: null, busy: false, message: '', progress: null, error: null };
    this._ready = null;
  }

  managedPath(name) {
    return path.join(this.dir, name + EXE);
  }

  getStatus() {
    return JSON.parse(JSON.stringify(this.status));
  }

  emitStatus(patch) {
    Object.assign(this.status, patch);
    this.emit('status', this.getStatus());
  }

  // Loest auf, sobald die laufende Pruefung fertig ist.
  ready() {
    return this._ready || Promise.resolve(this.getStatus());
  }

  async ensure() {
    if (this.status.busy) return this.ready();
    this._ready = (async () => {
      this.emitStatus({ busy: true, error: null, message: 'Prüfe Tools …', progress: null });
      try {
        await fsp.mkdir(this.dir, { recursive: true });
        const errors = [];
        try { await this.ensureFfmpeg(); } catch (err) { errors.push(err.message); }
        try { await this.ensureYtDlp(); } catch (err) { errors.push(err.message); }
        this.emitStatus({ busy: false, message: '', progress: null, error: errors.length ? errors.join(' ') : null });
      } catch (err) {
        this.emitStatus({ busy: false, message: '', progress: null, error: err.message });
      }
      return this.getStatus();
    })();
    return this._ready;
  }

  async probeVersion(bin, args, regex, env) {
    const r = await run(bin, args, { env });
    const out = (r.stdout + '\n' + r.stderr).trim();
    if (!r.ok && !out) return null;
    const m = out.match(regex);
    return m ? m[1] : (r.ok ? out.split(/\r?\n/)[0] : null);
  }

  async ensureYtDlp() {
    const managed = this.managedPath('yt-dlp');
    if (await exists(managed)) {
      const version = await this.probeVersion(managed, ['--version'], /^(\d{4}\.\d{2}\.\d{2}\S*)/m);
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
      console.warn('yt-dlp Download fehlgeschlagen:', err.message);
    }
    const system = await findOnPath('yt-dlp');
    if (system) {
      const version = await this.probeVersion(system, ['--version'], /^(\d{4}\.\d{2}\.\d{2}\S*)/m);
      this.emitStatus({ ytDlp: { path: system, source: 'system', version } });
      return;
    }
    throw new Error('yt-dlp konnte nicht geladen werden (keine Internetverbindung?).');
  }

  async downloadYtDlp() {
    const managed = this.managedPath('yt-dlp');
    const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${ytDlpAsset()}`;
    await this.download(url, managed, { label: 'yt-dlp' });
    const version = await this.probeVersion(managed, ['--version'], /^(\d{4}\.\d{2}\.\d{2}\S*)/m);
    if (!version) throw new Error('Das geladene yt-dlp startet nicht.');
    this.emitStatus({ ytDlp: { path: managed, source: 'managed', version } });
  }

  // yt-dlp aendert sich oft (YouTube aendert sich oft): einmal pro Woche selbst aktualisieren.
  async maybeAutoUpdate() {
    const stampFile = path.join(this.dir, 'yt-dlp.lastcheck');
    let last = 0;
    try { last = Number(await fsp.readFile(stampFile, 'utf8')) || 0; } catch {}
    if (Date.now() - last < YTDLP_UPDATE_INTERVAL_MS) return;
    // Nach einem Fehlschlag (offline) schon morgen neu versuchen, nicht erst in einer Woche und nicht bei jedem Start.
    const ok = await this.selfUpdate();
    await fsp.writeFile(stampFile, String(Date.now() - (ok ? 0 : YTDLP_UPDATE_INTERVAL_MS - 24 * 3600 * 1000)));
  }

  // Knopf "Aktualisieren": laeuft wie ensure() unter busy, damit Downloads so lange warten.
  async updateYtDlp() {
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
  async selfUpdate() {
    const current = this.status.ytDlp;
    this.emitStatus({ message: 'Aktualisiere yt-dlp …' });
    const r = await run(current.path, ['-U'], { timeout: 120000 });
    const version = await this.probeVersion(current.path, ['--version'], /^(\d{4}\.\d{2}\.\d{2}\S*)/m);
    this.emitStatus({ message: '', ytDlp: { ...current, version: version || current.version }, error: r.ok ? null : (r.stderr.trim().split(/\r?\n/).pop() || 'Update fehlgeschlagen') });
    return r.ok;
  }

  async ensureFfmpeg() {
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
    if (!sha256) throw new Error(`ffmpeg konnte nicht geladen werden: keine Prüfsumme für ${asset}.`);
    const url = `https://github.com/eugeneware/ffmpeg-static/releases/download/${FFMPEG_STATIC_TAG}/${asset}`;
    try {
      await this.download(url, managed, { gunzip: true, label: 'ffmpeg', sha256 });
    } catch (err) {
      throw new Error('ffmpeg konnte nicht geladen werden: ' + err.message);
    }
    const version = await this.probeVersion(managed, ['-version'], /ffmpeg version (\S+)/);
    if (!version) throw new Error('Das geladene ffmpeg startet nicht.');
    this.emitStatus({ ffmpeg: { path: managed, source: 'managed', version } });
  }

  async download(url, dest, { gunzip = false, label = 'Datei', sha256 = null } = {}) {
    const hash = sha256 ? crypto.createHash('sha256') : null;
    this.emitStatus({ message: `Lade ${label} …`, progress: 0 });
    const res = await net.fetch(url, { redirect: 'follow' });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} für ${url}`);
    const total = Number(res.headers.get('content-length')) || 0;
    let received = 0;
    let lastEmit = 0;
    const self = this;
    const counter = new Transform({
      transform(chunk, _enc, cb) {
        received += chunk.length;
        if (hash) hash.update(chunk);
        const now = Date.now();
        if (now - lastEmit > 150) {
          lastEmit = now;
          self.emitStatus({
            progress: total ? received / total : null,
            message: `Lade ${label} … ${fmtMB(received)}${total ? ' / ' + fmtMB(total) : ''}`,
          });
        }
        cb(null, chunk);
      },
    });
    const tmp = dest + '.part';
    const stages = [Readable.fromWeb(res.body), counter];
    if (gunzip) stages.push(zlib.createGunzip());
    stages.push(fs.createWriteStream(tmp));
    try {
      await pipeline(...stages);
      if (hash && hash.digest('hex') !== sha256) throw new Error(`Prüfsumme von ${label} stimmt nicht.`);
    } catch (err) {
      await fsp.rm(tmp, { force: true }).catch(() => {});
      throw err;
    }
    await fsp.rename(tmp, dest);
    if (!IS_WIN) await fsp.chmod(dest, 0o755);
    this.emitStatus({ progress: null, message: '' });
  }
}

module.exports = { Binaries };
