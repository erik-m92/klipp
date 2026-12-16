// TikTok-Videos und Instagram-Reels: Link-Erkennung und Infos (ueber yt-dlp, kein Login noetig
// fuer oeffentliche Inhalte).
import { execFile } from 'node:child_process';
import { ytDlpEnv } from './downloader';
import type { Binaries } from './binaries';
import type { Link, MediaInfo } from './types';

const TIKTOK_HOSTS = new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com']);
const INSTAGRAM_HOSTS = new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com', 'instagr.am']);

export function parseSocialUrl(text: unknown): Link | null {
  let candidate = String(text || '').trim();
  if (!candidate || /\s/.test(candidate)) return null;
  if (!/^https?:\/\//i.test(candidate)) candidate = 'https://' + candidate;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const p = url.pathname;

  if (TIKTOK_HOSTS.has(host)) {
    let m = p.match(/^\/@[^/]+\/video\/(\d+)/);
    if (m) return { source: 'tiktok', kind: 'video', id: m[1], url: `https://www.tiktok.com${m[0]}` };
    m = p.match(/^\/v\/(\d+)/);
    if (m) return { source: 'tiktok', kind: 'video', id: m[1], url: url.href };
    // Kurzlinks aus der App: vm.tiktok.com/XXXX, vt.tiktok.com/XXXX, tiktok.com/t/XXXX
    if ((host === 'vm.tiktok.com' || host === 'vt.tiktok.com') && /^\/[\w-]{5,}\/?$/.test(p)) {
      return { source: 'tiktok', kind: 'video', id: p.replace(/\//g, ''), url: `https://${host}${p}` };
    }
    m = p.match(/^\/t\/([\w-]{5,})/);
    if (m) return { source: 'tiktok', kind: 'video', id: m[1], url: `https://www.tiktok.com/t/${m[1]}/` };
    return null;
  }

  if (INSTAGRAM_HOSTS.has(host)) {
    const m = p.match(/^\/(?:[\w.]+\/)?(reel|reels|p|tv)\/([\w-]{5,})/);
    if (!m || m[2] === 'audio') return null;
    const type = m[1] === 'reels' ? 'reel' : m[1];
    return { source: 'instagram', kind: 'video', id: m[2], url: `https://www.instagram.com/${type}/${m[2]}/` };
  }
  return null;
}

export function extractSocialUrl(text: unknown): Link | null {
  const direct = parseSocialUrl(text);
  if (direct) return direct;
  const tokens = String(text || '').match(/https?:\/\/\S+/gi) || [];
  for (const token of tokens) {
    const link = parseSocialUrl(token.replace(/[)>\]"',.]+$/, ''));
    if (link) return link;
  }
  return null;
}

export function genericTitle(link: Pick<Link, 'source'>): string {
  return link.source === 'tiktok' ? 'TikTok video' : 'Instagram Reel';
}

function firstLine(text: unknown, max = 90): string {
  const line = String(text || '').split(/\r?\n/).map(s => s.trim()).find(Boolean) || '';
  return line.length > max ? line.slice(0, max - 1).trimEnd() + '…' : line;
}

interface YtDlpInfo {
  title?: string;
  description?: string;
  uploader?: string;
  channel?: string;
  creator?: string;
  thumbnail?: string;
  duration?: number;
}

// Titel, Urheber und Vorschaubild ueber yt-dlp (dauert ein paar Sekunden).
export async function fetchInfo(link: Link, binaries: Binaries): Promise<MediaInfo | null> {
  let bins = binaries.getStatus();
  if (!bins.ytDlp || bins.busy) bins = await binaries.ready();
  const ytDlp = bins.ytDlp;
  if (!ytDlp) return null;
  const args = ['--no-warnings', '--no-colors', '--no-playlist', '-J', '--no-js-runtimes', '--js-runtimes', `node:${process.execPath}`, '--', link.url];
  const stdout = await new Promise<string>((resolve) => {
    execFile(ytDlp.path, args, { env: ytDlpEnv(), windowsHide: true, maxBuffer: 32 * 1024 * 1024, timeout: 30000 }, (err, out) => resolve(err ? '' : String(out)));
  });
  let data: YtDlpInfo;
  try {
    data = JSON.parse(stdout);
  } catch {
    return null;
  }
  const author = data.uploader || data.channel || data.creator || null;
  let title = data.title || '';
  if (link.source === 'instagram') title = firstLine(data.description) || title;
  return {
    title: firstLine(title) || genericTitle(link),
    author,
    thumbnail: data.thumbnail || null,
    duration: data.duration || null,
  };
}
