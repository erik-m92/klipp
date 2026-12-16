import { net } from 'electron';
import type { Link, MediaInfo } from './types';

const HOSTS = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com',
]);

// Erkennt eine YouTube-URL. Gibt null zurueck, wenn der Text keine (einzelne) URL ist.
export function parseYouTubeUrl(text: unknown): Link | null {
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
  if (!HOSTS.has(host)) return null;
  const p = url.pathname;

  if (host.endsWith('youtu.be')) {
    const id = p.slice(1).split('/')[0];
    return isId(id) ? { source: 'youtube', url: url.href, kind: 'video', id } : null;
  }
  if (p === '/watch') {
    const id = url.searchParams.get('v');
    if (isId(id)) return { source: 'youtube', url: url.href, kind: 'video', id };
    const list = url.searchParams.get('list');
    return list ? { source: 'youtube', url: url.href, kind: 'playlist', id: list } : null;
  }
  if (p === '/playlist') {
    const list = url.searchParams.get('list');
    return list ? { source: 'youtube', url: url.href, kind: 'playlist', id: list } : null;
  }
  const m = p.match(/^\/(shorts|live|embed|v)\/([\w-]+)/);
  if (m && isId(m[2])) return { source: 'youtube', url: url.href, kind: 'video', id: m[2] };
  return null;
}

function isId(id: unknown): id is string {
  return typeof id === 'string' && /^[\w-]{6,}$/.test(id);
}

// Holt die erste YouTube-URL aus beliebigem Text (fuer den Einfuegen-Button).
export function extractYouTubeUrl(text: unknown): Link | null {
  const direct = parseYouTubeUrl(text);
  if (direct) return direct;
  const tokens = String(text || '').match(/https?:\/\/\S+|(?:www\.)?youtu(?:\.be|be\.com)\/\S+/gi) || [];
  for (const token of tokens) {
    const link = parseYouTubeUrl(token.replace(/[)>\]"',.]+$/, ''));
    if (link) return link;
  }
  return null;
}

export function thumbnailFor(link: Link | null): string | null {
  return link && link.kind === 'video' ? `https://i.ytimg.com/vi/${link.id}/mqdefault.jpg` : null;
}

// Titel, Kanal und Thumbnail per oEmbed (schnell, braucht kein yt-dlp).
export async function fetchInfo(url: string): Promise<MediaInfo | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await net.fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(url), { signal: ctrl.signal });
    if (!res.ok) return null;
    const j = await res.json() as { title?: string; author_name?: string; thumbnail_url?: string };
    return { title: j.title || null, author: j.author_name || null, thumbnail: j.thumbnail_url || null };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
