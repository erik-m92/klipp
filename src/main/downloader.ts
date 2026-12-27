import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import type { Readable } from 'node:stream';
import { EventEmitter } from 'node:events';
import { net } from 'electron';
import * as spotify from './spotify';
import type { Settings } from './settings';
import type { Binaries } from './binaries';
import type { BinStatus, Format, Match, PublicItem, SettingsData, Source, SpotifyEntity, SpotifyTrack } from './types';

const fsp = fs.promises;
const IS_WIN = process.platform === 'win32';

const PP_LABELS: Record<string, string> = {
  ExtractAudio: 'Converting to MP3',
  Merger: 'Merging video and audio',
  VideoRemuxer: 'Converting container',
  VideoConvertor: 'Converting video',
  EmbedThumbnail: 'Embedding cover',
  Metadata: 'Writing metadata',
  FFmpegMetadata: 'Writing metadata',
  MoveFiles: 'Moving file',
  FixupM4a: 'Fixing audio',
  FixupM3u8: 'Fixing stream',
};

// Begriffe, die auf eine andere Version des Songs hindeuten (Live, Cover, Remix ...).
const BAD_WORDS = ['live', 'cover', 'remix', 'karaoke', 'instrumental', 'reaction', 'sped up', 'slowed', 'nightcore', '8d', 'reverb', 'acoustic', 'tutorial', 'lesson', 'parody', 'mashup', 'extended', 'edit', 'concert', 'rehearsal', 'teaser', 'trailer', 'snippet', 'preview'];

// Interner Auftrag: oeffentliche Felder plus Laufzeitzustand, der nie an den Renderer geht.
export interface Item extends PublicItem {
  _files: string[];
  _proc: ChildProcess | null;
  _busy?: boolean;
  _target?: string;
}

// Fertige Binaries: yt-dlp ist vorhanden.
type ReadyBins = BinStatus & { ytDlp: NonNullable<BinStatus['ytDlp']> };

export interface AddRequest {
  url: string;
  kind?: string;
  format?: Format | string;
  quality?: string;
  title?: string | null;
  author?: string | null;
  thumbnail?: string | null;
  source?: Source;
  spotify?: SpotifyTrack;
}

interface SearchEntry {
  id: string;
  title: string;
  channel?: string;
  uploader?: string;
  duration?: number;
  view_count?: number;
}

const errMsg = (err: unknown): string => (err instanceof Error ? err.message : String(err));

function lineReader(stream: Readable, onLine: (line: string) => void): void {
  let rest = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk: string) => {
    rest += chunk;
    const lines = rest.split(/\r?\n/);
    rest = lines.pop() ?? '';
    for (const line of lines) if (line.trim()) onLine(line);
  });
  stream.on('end', () => {
    if (rest.trim()) onLine(rest);
  });
}

function publicItem(item: Item): PublicItem {
  const { _files, _proc, _busy, _target, ...rest } = item;
  return { ...rest, log: item.log.slice(-40) };
}

function cleanError(line: string): string {
  return line
    .replace(/^ERROR:\s*/i, '')
    .replace(/^\[\w+\]\s*[\w-]+:\s*/, '')
    .replace(/\s*Please report this issue.*$/i, '')
    .trim();
}

function sanitizeName(name: unknown): string {
  return String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^\.+|[. ]+$/g, '')
    .trim()
    .slice(0, 150) || 'Untitled';
}

function norm(s: unknown): string {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function coreTitle(title: unknown): string {
  return String(title || '')
    .replace(/\s*[([].*?[)\]]/g, '')
    .replace(/\s*-\s*(feat|ft)\.?\s.*$/i, '')
    .replace(/\s*(feat|ft)\.?\s.*$/i, '')
    .trim();
}

// Bewertet einen YouTube-Treffer fuer einen Spotify-Song.
function scoreCandidate(entry: SearchEntry, sp: SpotifyTrack): { score: number; reasons: string[] } {
  const title = norm(entry.title);
  const channel = norm(entry.channel || entry.uploader || '');
  const spTitle = norm(sp.title);
  const spCore = norm(coreTitle(sp.title)) || spTitle;
  let score = 0;
  const reasons: string[] = [];

  if (typeof entry.duration === 'number' && sp.durationMs) {
    const diff = Math.abs(entry.duration - sp.durationMs / 1000);
    const pts = diff <= 2 ? 40 : diff <= 5 ? 30 : diff <= 10 ? 18 : diff <= 20 ? 5 : diff <= 45 ? -10 : -40;
    score += pts;
    reasons.push(`dauer${Math.round(diff)}s:${pts}`);
  }

  if (spCore && title.includes(spCore)) {
    score += 25; reasons.push('titel:25');
  } else {
    const words = spCore.split(' ').filter(w => w.length > 2);
    const hits = words.filter(w => title.includes(w)).length;
    const pts = words.length ? Math.round(20 * hits / words.length) - 10 : 0;
    score += pts; reasons.push(`titelworte:${pts}`);
  }

  const artistNames = sp.artists.map(norm).filter(Boolean);
  const artistHit = artistNames.some(n => title.includes(n) || channel.includes(n));
  score += artistHit ? 20 : -10;
  reasons.push(artistHit ? 'artist:20' : 'artist:-10');
  // Kanal des Kuenstlers selbst (auch "Artist - Topic") schlaegt Lyric-Kanaele.
  const artistChannel = artistNames.some(n => channel.replace(/ topic$/, '').trim() === n || channel.includes(n + ' '));
  if (artistChannel) { score += 10; reasons.push('kanal:10'); }

  if (/ topic$/.test(channel)) { score += 15; reasons.push('topic:15'); }
  if (/official audio/.test(title)) { score += 12; reasons.push('audio:12'); }
  else if (/\baudio\b/.test(title)) { score += 4; reasons.push('audio:4'); }
  else if (/\blyrics?\b/.test(title)) { score += 3; reasons.push('lyrics:3'); }
  if (/official (music )?video/.test(title)) { score += 2; }

  for (const word of BAD_WORDS) {
    if (spTitle.includes(word)) continue;
    if (new RegExp(`\\b${word}\\b`).test(title)) { score -= 30; reasons.push(`${word}:-30`); }
  }
  if (entry.view_count) {
    const pts = Math.min(8, Math.log10(entry.view_count));
    score += pts;
  }
  return { score: Math.round(score), reasons };
}

// Electron selbst dient yt-dlp als Node-Laufzeit fuer YouTubes JS-Challenges
// (ELECTRON_RUN_AS_NODE gilt nur fuer den Kindprozess).
export function ytDlpEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ELECTRON_RUN_AS_NODE: '1', PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' };
  delete env.ELECTRON_NO_ATTACH_CONSOLE;
  return env;
}

export class Downloader extends EventEmitter {
  settings: Settings;
  binaries: Binaries;
  items: Item[] = [];
  private _emitTimer: NodeJS.Timeout | null = null;

  constructor({ settings, binaries }: { settings: Settings; binaries: Binaries }) {
    super();
    this.settings = settings;
    this.binaries = binaries;
  }

  list(): PublicItem[] {
    return this.items.map(publicItem);
  }

  find(id: string): Item | null {
    return this.items.find(i => i.id === id) || null;
  }

  add({ url, kind, format, quality, title, author, thumbnail, source, spotify: sp }: AddRequest): PublicItem {
    const s = this.settings.get();
    const isSpotify = source === 'spotify';
    const fmt: Format = isSpotify || format === 'mp3' ? 'mp3' : 'mp4';
    const item: Item = {
      id: crypto.randomUUID(),
      source: isSpotify ? 'spotify' : (source === 'tiktok' || source === 'instagram' ? source : 'youtube'),
      url,
      kind: kind || 'video',
      format: fmt,
      quality: quality || (fmt === 'mp3' ? s.audioQuality : s.videoQuality),
      title: title || (isSpotify ? spotify.displayTitle(sp) : kind === 'playlist' ? 'YouTube-Playlist' : source === 'tiktok' ? 'TikTok-Video' : source === 'instagram' ? 'Instagram-Reel' : url),
      author: author || (isSpotify && sp && sp.artists ? sp.artists.join(', ') : null),
      thumbnail: thumbnail || (isSpotify && sp ? sp.cover : null) || null,
      spotify: isSpotify ? sp ?? null : null,
      match: null,
      status: 'queued',
      stage: 'Queued',
      percent: 0,
      downloaded: '',
      total: '',
      speed: '',
      eta: '',
      playlistIndex: null,
      playlistCount: null,
      currentTitle: null,
      filePath: null,
      files: [],
      error: null,
      lastError: null,
      log: [],
      addedAt: Date.now(),
      finishedAt: null,
      _files: [],
      _proc: null,
    };
    this.items.unshift(item);
    this.changed(true);
    this.pump();
    return publicItem(item);
  }

  // Spotify-Song oder alle Songs einer Liste einreihen; gibt die angelegten Auftraege zurueck.
  addSpotify(entity: SpotifyEntity, quality?: string): PublicItem[] {
    const tracks = entity.kind === 'track' ? [entity] : entity.tracks;
    if (!tracks.length) throw new Error('This Spotify list has no playable songs.');
    return tracks.map(track => this.add({ source: 'spotify', url: track.url!, kind: 'track', format: 'mp3', quality, spotify: track }));
  }

  pump(): void {
    const max = Math.max(1, Number(this.settings.get().maxConcurrent) || 2);
    while (this.items.filter(i => i.status === 'running').length < max) {
      const next = [...this.items].reverse().find(i => i.status === 'queued');
      if (!next) return;
      next._busy = true; // sperrt retry(), bis dieser Lauf wirklich beendet ist
      this.run(next).catch(err => console.error('Download-Fehler', err)).finally(() => { next._busy = false; this.pump(); });
    }
  }

  fail(item: Item, message: string): void {
    item.status = 'error';
    item.error = message;
    item.stage = 'Error';
    item.finishedAt = Date.now();
    this.changed(true);
    this.emit('failed', publicItem(item));
  }

  // Eigene Methode, damit TypeScript den Status nach einem await nicht als "running" festhaelt: cancel() aendert ihn zwischendurch.
  private isCancelled(item: Item): boolean {
    return item.status === 'cancelled';
  }

  async run(item: Item): Promise<void> {
    item.status = 'running';
    item.stage = 'Starting …';
    item.percent = 0;
    item.error = null;
    item.lastError = null;
    item._files = [];
    this.changed(true);

    let bins = this.binaries.getStatus();
    if (!bins.ytDlp || bins.busy) {
      item.stage = 'Waiting for tools …';
      this.changed(true);
      bins = await this.binaries.ready();
    }
    if (item.status !== 'running') { // inzwischen abgebrochen
      item.stage = 'Cancelled';
      this.changed(true);
      return;
    }
    if (!bins.ytDlp) return this.fail(item, bins.error || 'yt-dlp isn’t available.');
    const ready = bins as ReadyBins;

    const settings = this.settings.get();
    try {
      fs.mkdirSync(settings.downloadDir, { recursive: true });
    } catch (err) {
      return this.fail(item, 'Can’t write to the download folder: ' + errMsg(err));
    }

    try {
      if (item.source === 'spotify') await this.runSpotify(item, settings, ready);
      else await this.runYouTube(item, settings, ready);
    } catch (err) {
      if (this.isCancelled(item)) {
        item.stage = 'Cancelled';
        item.finishedAt = Date.now();
        this.changed(true);
        return;
      }
      return this.fail(item, errMsg(err));
    }
    if (this.isCancelled(item)) {
      item.stage = 'Cancelled';
      item.finishedAt = Date.now();
      this.changed(true);
      return;
    }
    item.status = 'done';
    item.percent = 100;
    item.stage = 'Done';
    item.speed = '';
    item.eta = '';
    item.finishedAt = Date.now();
    this.changed(true);
    this.emit('done', publicItem(item));
  }

  baseArgs(bins: BinStatus): string[] {
    const args = [
      // Das fertige yt-dlp ignoriert PYTHONIOENCODING; ohne das fehlen unter Windows Sonderzeichen im Dateipfad.
      '--encoding', 'utf-8',
      '--no-colors', '--newline', '--progress', '--no-simulate', '--no-mtime',
      '--no-js-runtimes', '--js-runtimes', `node:${process.execPath}`,
      '--progress-template', 'download:[P]%(progress._percent_str)s|%(progress._downloaded_bytes_str|)s|%(progress._total_bytes_str|)s|%(progress._total_bytes_estimate_str|)s|%(progress._speed_str|)s|%(progress._eta_str|)s',
      '--progress-template', 'postprocess:[PP]%(progress.status)s|%(progress.postprocessor)s',
      '--print', 'before_dl:[ITEM]%(playlist_index|)s|%(playlist_count|)s|%(title)s',
      '--print', 'before_dl:[THUMB]%(thumbnail|)s',
      '--print', 'after_move:filepath',
    ];
    if (bins.ffmpeg && bins.ffmpeg.path) args.push('--ffmpeg-location', bins.ffmpeg.path);
    return args;
  }

  buildYouTubeArgs(item: Item, settings: SettingsData, bins: BinStatus): string[] {
    const outDir = settings.downloadDir;
    const args = [...this.baseArgs(bins), '--embed-metadata'];
    if (item.kind === 'playlist') {
      args.push('--yes-playlist', '-o', path.join(outDir, '%(playlist_title)s', '%(playlist_index)s - %(title)s.%(ext)s'));
    } else if (item.source === 'tiktok') {
      // TikTok-Titel sind lange Beschreibungen mit Hashtags: kuerzen, ID macht den Namen eindeutig.
      args.push('--no-playlist', '-o', path.join(outDir, '%(uploader|TikTok)s - %(title).70s [%(id)s].%(ext)s'));
    } else if (item.source === 'instagram') {
      args.push('--no-playlist', '-o', path.join(outDir, '%(channel,uploader|Instagram)s - Reel %(id)s.%(ext)s'));
    } else {
      // Die ID im Namen verhindert, dass ein zweites Video mit gleichem Titel als "schon vorhanden" gilt.
      args.push('--no-playlist', '-o', path.join(outDir, '%(title)s [%(id)s].%(ext)s'));
    }
    if (item.format === 'mp3') {
      args.push('-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', String(item.quality || '0'), '--embed-thumbnail');
    } else {
      const q = String(item.quality || 'best');
      const res = q === 'best' ? 'res' : `res:${q}`;
      // TikTok/Instagram: H.264 geht vor Aufloesung, weil H.265-Dateien unter Windows oft nicht abspielen.
      const sort = item.source === 'tiktok' || item.source === 'instagram'
        ? `vcodec:h264,${res},fps,acodec:aac,ext:mp4:m4a`
        : `${res},fps,vcodec:h264,acodec:aac,ext:mp4:m4a`;
      args.push('-f', 'bv*+ba/b', '-S', sort, '--merge-output-format', 'mp4', '--remux-video', 'mp4');
    }
    args.push('--', item.url);
    return args;
  }

  async runYouTube(item: Item, settings: SettingsData, bins: ReadyBins): Promise<void> {
    const args = this.buildYouTubeArgs(item, settings, bins);
    // Die Server (vor allem TikTok) antworten gelegentlich mit 403; ein neuer Versuch holt frische Links.
    let code = -1;
    for (let attempt = 1; attempt <= 3; attempt++) {
      item.stage = attempt === 1 ? 'Fetching info …' : `Retrying (${attempt}/3) …`;
      item.lastError = null;
      item._files = [];
      code = await this.spawnYtDlp(item, bins, args);
      if (this.isCancelled(item)) return;
      if (code === 0 || !/\b403\b/.test(item.lastError || '')) break;
      await new Promise(resolve => setTimeout(resolve, 1500));
      if (this.isCancelled(item)) return;
    }
    item.files = item._files.slice();
    item.filePath = item.files[item.files.length - 1] || null;
    if (code !== 0) {
      // Playlist: yt-dlp endet mit Fehler, sobald ein Video fehlt; sagen, wie viel trotzdem geladen wurde.
      const got = item.kind === 'playlist' && item.files.length ? `${item.files.length} of ${item.playlistCount || '?'} downloaded. ` : '';
      throw new Error(got + (item.lastError || `yt-dlp exited with code ${code}.`));
    }
  }

  // Spotify: Song-Daten holen, auf YouTube suchen, als MP3 laden, mit Spotify-Tags versehen.
  async runSpotify(item: Item, settings: SettingsData, bins: ReadyBins): Promise<void> {
    item.stage = 'Fetching song data from Spotify …';
    this.changed(true);
    let sp = (item.spotify || {}) as SpotifyTrack;
    if (!sp.title || !sp.cover || !sp.durationMs || !sp.year) {
      const fresh = await spotify.fetchEntity({ source: 'spotify', kind: 'track', id: sp.id, url: sp.url! }) as SpotifyTrack;
      sp = { ...fresh, album: sp.album || fresh.album, albumArtist: sp.albumArtist || fresh.albumArtist, year: sp.year || fresh.year, trackNumber: sp.trackNumber || null, trackTotal: sp.trackTotal || null, collection: sp.collection || null };
      item.spotify = sp;
      item.title = spotify.displayTitle(sp);
      item.author = sp.artists.join(', ');
      item.thumbnail = sp.cover || item.thumbnail;
    }
    if (item.status !== 'running') return;

    // Zwei verschiedene Songs mit gleichem Namen (Album- und Single-Version) bekommen eigene Dateien.
    // shortcut: kennt nur Auftraege dieser Sitzung, aeltere Dateien werden weiter ueberschrieben; bei Bedarf Spotify-ID aus dem Kommentar-Tag der Datei lesen.
    let target = this.spotifyTargetPath(sp, settings.downloadDir);
    for (let n = 2; this.items.some(i => i !== item && i._target === target && i.spotify?.id !== sp.id); n++) {
      target = target.replace(/( \(\d+\))?\.mp3$/, ` (${n}).mp3`);
    }
    item._target = target;

    item.stage = 'Searching YouTube …';
    this.changed(true);
    const match = await this.searchYouTube(item, sp, bins);
    if (item.status !== 'running') return;
    item.match = match;
    item.log.push(`Treffer: ${match.title} (${match.channel || '?'}, Score ${match.score})`);
    this.changed(true);

    const tmpDir = path.join(os.tmpdir(), 'klipp', item.id);
    await fsp.mkdir(tmpDir, { recursive: true });
    try {
      const args = [...this.baseArgs(bins), '--no-playlist', '-o', path.join(tmpDir, '%(id)s.%(ext)s'),
        '-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', String(item.quality || '0'),
        '--', `https://www.youtube.com/watch?v=${match.id}`];
      item.stage = 'Downloading';
      const code = await this.spawnYtDlp(item, bins, args);
      if (this.isCancelled(item)) return;
      if (code !== 0) throw new Error(item.lastError || `yt-dlp exited with code ${code}.`);
      const downloaded = item._files[item._files.length - 1];
      if (!downloaded || !fs.existsSync(downloaded)) throw new Error('The downloaded file wasn’t found.');

      item.stage = 'Writing Spotify tags';
      item.percent = 100;
      this.changed(true);
      await fsp.mkdir(path.dirname(target), { recursive: true });
      if (bins.ffmpeg && bins.ffmpeg.path) {
        const coverPath = await this.fetchCover(sp.cover, tmpDir);
        await this.tagMp3(bins.ffmpeg.path, downloaded, target, sp, coverPath);
      } else {
        await fsp.copyFile(downloaded, target);
      }
      item.files = [target];
      item.filePath = target;
    } finally {
      fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  spotifyTargetPath(sp: SpotifyTrack, downloadDir: string): string {
    const artists = sp.artists && sp.artists.length ? sp.artists.join(', ') : 'Unknown';
    let dir = downloadDir;
    let name = `${artists} - ${sp.title}`;
    if (sp.collection && sp.collection.kind === 'album') {
      dir = path.join(downloadDir, sanitizeName(`${sp.albumArtist || artists} - ${sp.collection.name}`));
      name = `${String(sp.trackNumber || 0).padStart(2, '0')} ${sp.title}`;
    } else if (sp.collection && sp.collection.kind === 'playlist') {
      dir = path.join(downloadDir, sanitizeName(sp.collection.name));
    }
    return path.join(dir, sanitizeName(name) + '.mp3');
  }

  async searchYouTube(item: Item, sp: SpotifyTrack, bins: ReadyBins): Promise<Match> {
    const query = `${sp.artists[0] || ''} - ${sp.title}`.trim();
    const args = ['--no-warnings', '--no-colors', '--flat-playlist', '-J',
      '--no-js-runtimes', '--js-runtimes', `node:${process.execPath}`, '--', `ytsearch8:${query}`];
    item.log.push('$ yt-dlp ' + args.join(' '));
    const json = await new Promise<string>((resolve, reject) => {
      const child = execFile(bins.ytDlp.path, args, { env: ytDlpEnv(), windowsHide: true, maxBuffer: 32 * 1024 * 1024, timeout: 90000 }, (err, stdout, stderr) => {
        if (err && !stdout) return reject(new Error('YouTube search failed: ' + cleanError(String(stderr || err.message).trim().split(/\r?\n/).pop() || '')));
        resolve(String(stdout));
      });
      item._proc = child;
    });
    item._proc = null;
    let entries: SearchEntry[];
    try {
      entries = ((JSON.parse(json).entries || []) as (SearchEntry | null)[]).filter((e): e is SearchEntry => Boolean(e));
    } catch {
      throw new Error('YouTube search returned unreadable data.');
    }
    if (!entries.length) throw new Error('Nothing found on YouTube for this song.');
    const scored = entries.map(e => ({ entry: e, ...scoreCandidate(e, sp) })).sort((a, b) => b.score - a.score);
    for (const c of scored.slice(0, 5)) item.log.push(`  ${c.score}  ${c.entry.title} [${c.entry.channel || c.entry.uploader || '?'}] ${c.reasons.join(' ')}`);
    const best = scored[0];
    if (best.score < 20) throw new Error(`No good match on YouTube (best: “${best.entry.title}”).`);
    return { id: best.entry.id, title: best.entry.title, channel: best.entry.channel || best.entry.uploader || null, duration: best.entry.duration || null, score: best.score, url: `https://www.youtube.com/watch?v=${best.entry.id}` };
  }

  async fetchCover(url: string | null, tmpDir: string): Promise<string | null> {
    if (!url) return null;
    try {
      const res = await net.fetch(url, { redirect: 'follow' });
      if (!res.ok) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      const file = path.join(tmpDir, 'cover.jpg');
      await fsp.writeFile(file, buf);
      return file;
    } catch {
      return null;
    }
  }

  tagMp3(ffmpeg: string, input: string, output: string, sp: SpotifyTrack, coverPath: string | null): Promise<void> {
    const args = ['-y', '-hide_banner', '-loglevel', 'error', '-i', input];
    if (coverPath) args.push('-i', coverPath);
    args.push('-map', '0:a');
    if (coverPath) args.push('-map', '1');
    args.push('-c', 'copy', '-map_metadata', '-1', '-id3v2_version', '3', '-write_id3v1', '1');
    const meta: Record<string, string> = {
      title: sp.title,
      artist: sp.artists.join(', '),
      album_artist: sp.albumArtist || sp.artists[0] || '',
      album: sp.album || '',
      date: sp.year || '',
      track: sp.trackNumber ? (sp.trackTotal ? `${sp.trackNumber}/${sp.trackTotal}` : String(sp.trackNumber)) : '',
      comment: sp.url || '',
    };
    for (const [key, value] of Object.entries(meta)) {
      if (value) args.push('-metadata', `${key}=${value}`);
    }
    if (coverPath) args.push('-metadata:s:v', 'title=Album cover', '-metadata:s:v', 'comment=Cover (front)', '-disposition:v', 'attached_pic');
    args.push(output);
    return new Promise((resolve, reject) => {
      execFile(ffmpeg, args, { windowsHide: true, maxBuffer: 4 * 1024 * 1024, timeout: 120000 }, (err, _stdout, stderr) => {
        if (err) return reject(new Error('Couldn’t write tags: ' + String(stderr || err.message).trim().split(/\r?\n/).pop()));
        resolve();
      });
    });
  }

  spawnYtDlp(item: Item, bins: ReadyBins, args: string[]): Promise<number> {
    item.log.push('$ yt-dlp ' + args.map(a => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' '));
    this.changed(true);
    let proc: ChildProcess;
    try {
      proc = spawn(bins.ytDlp.path, args, { env: ytDlpEnv(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      throw new Error('Couldn’t start yt-dlp: ' + errMsg(err));
    }
    item._proc = proc;
    lineReader(proc.stdout!, line => this.onStdout(item, line));
    lineReader(proc.stderr!, line => this.onStderr(item, line));
    return new Promise((resolve) => {
      proc.on('error', (err) => {
        item.lastError = err.message;
        resolve(-1);
      });
      proc.on('close', (code) => {
        item._proc = null;
        resolve(code ?? -1);
      });
    });
  }

  onStdout(item: Item, line: string): void {
    if (line.startsWith('[P]')) {
      const [pct, downloaded, total, estimate, speed, eta] = line.slice(3).split('|');
      const p = parseFloat(pct);
      if (!Number.isNaN(p)) item.percent = Math.max(0, Math.min(100, p));
      item.downloaded = (downloaded || '').trim();
      item.total = ((total || '').trim() || (estimate || '').trim());
      item.speed = (speed || '').trim();
      item.eta = (eta || '').trim();
      item.stage = 'Downloading';
      this.changed();
      return;
    }
    if (line.startsWith('[PP]')) {
      const [status, name] = line.slice(4).split('|');
      if (status === 'started') {
        item.stage = PP_LABELS[(name || '').trim()] || 'Processing …';
        item.speed = '';
        item.eta = '';
        this.changed(true);
      }
      return;
    }
    if (line.startsWith('[ITEM]')) {
      const [index, count, ...titleParts] = line.slice(6).split('|');
      const title = titleParts.join('|').trim();
      if (index) item.playlistIndex = Number(index) || null;
      if (count) item.playlistCount = Number(count) || null;
      if (title) {
        item.currentTitle = title;
        const generic = !item.title || item.title === item.url || item.title === 'TikTok-Video' || item.title === 'Instagram-Reel';
        if (item.source !== 'spotify' && item.kind !== 'playlist' && generic) item.title = title;
      }
      item.percent = 0;
      this.changed(true);
      return;
    }
    if (line.startsWith('[THUMB]')) {
      const thumb = line.slice(7).trim();
      if (!item.thumbnail && /^https?:\/\//.test(thumb)) {
        item.thumbnail = thumb;
        this.changed(true);
      }
      return;
    }
    const trimmed = line.trim();
    if (path.isAbsolute(trimmed)) {
      item._files.push(trimmed);
      return;
    }
    item.log.push(trimmed);
  }

  onStderr(item: Item, line: string): void {
    const trimmed = line.trim();
    // Im Quiet-Modus schreibt yt-dlp Fortschrittszeilen auf stderr.
    if (/^\[(P|PP|ITEM|THUMB)\]/.test(trimmed)) {
      this.onStdout(item, trimmed);
      return;
    }
    item.log.push(trimmed);
    if (item.log.length > 200) item.log.splice(0, item.log.length - 200);
    if (/^ERROR:/i.test(trimmed)) {
      item.lastError = cleanError(trimmed);
      this.changed();
    }
  }

  updateMeta(id: string, { title, author, thumbnail }: { title?: string | null; author?: string | null; thumbnail?: string | null } = {}): boolean {
    const item = this.find(id);
    if (!item) return false;
    if (title && (item.title === item.url || !item.title || item.title === 'TikTok-Video' || item.title === 'Instagram-Reel')) item.title = title;
    if (author) item.author = author;
    if (thumbnail) item.thumbnail = thumbnail;
    this.changed(true);
    return true;
  }

  cancel(id: string): boolean {
    const item = this.find(id);
    if (!item) return false;
    if (item.status === 'queued') {
      item.status = 'cancelled';
      item.stage = 'Cancelled';
      item.finishedAt = Date.now();
      this.changed(true);
      return true;
    }
    if (item.status !== 'running') return false;
    item.status = 'cancelled';
    item.stage = 'Cancelling …';
    this.changed(true);
    if (item._proc) this.killProcess(item._proc);
    return true;
  }

  killProcess(proc: ChildProcess): void {
    if (IS_WIN) {
      try { spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true }); } catch {}
      return;
    }
    try { proc.kill('SIGINT'); } catch {}
    setTimeout(() => {
      try { if (!proc.killed && proc.exitCode === null) proc.kill('SIGKILL'); } catch {}
    }, 4000);
  }

  remove(id: string): boolean {
    const item = this.find(id);
    if (!item) return false;
    if (item.status === 'running') this.cancel(id);
    this.items = this.items.filter(i => i.id !== id);
    this.changed(true);
    return true;
  }

  retry(id: string): boolean {
    const item = this.find(id);
    if (!item || item._busy || item.status === 'running' || item.status === 'queued') return false;
    item.status = 'queued';
    item.stage = 'Queued';
    item.percent = 0;
    item.error = null;
    item.lastError = null;
    item.match = null;
    item.finishedAt = null;
    item.log = [];
    this.changed(true);
    this.pump();
    return true;
  }

  clearFinished(): void {
    this.items = this.items.filter(i => !['done', 'error', 'cancelled'].includes(i.status));
    this.changed(true);
  }

  cancelAll(): void {
    for (const item of this.items) if (item.status === 'running' || item.status === 'queued') this.cancel(item.id);
  }

  changed(force = false): void {
    if (force) {
      if (this._emitTimer) clearTimeout(this._emitTimer);
      this._emitTimer = null;
      this.emit('changed', this.list());
      return;
    }
    if (this._emitTimer) return;
    this._emitTimer = setTimeout(() => {
      this._emitTimer = null;
      this.emit('changed', this.list());
    }, 200);
  }
}
