'use strict';
// Spotify-Links: Erkennung und Metadaten. Spotify-Audio selbst ist DRM-geschuetzt und
// wird nicht geladen; die App sucht den Song mit diesen Daten auf YouTube (wie spotDL).
const { net } = require('electron');

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const ID_RE = /^[A-Za-z0-9]{22}$/;

function parseSpotifyUrl(text) {
  let candidate = String(text || '').trim();
  if (!candidate || /\s/.test(candidate)) return null;
  const uri = candidate.match(/^spotify:(track|album|playlist):([A-Za-z0-9]{22})$/i);
  if (uri) {
    const kind = uri[1].toLowerCase();
    return { source: 'spotify', kind, id: uri[2], url: `https://open.spotify.com/${kind}/${uri[2]}` };
  }
  if (!/^https?:\/\//i.test(candidate)) candidate = 'https://' + candidate;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host === 'spotify.link' || host === 'spotify.app.link') {
    return { source: 'spotify', kind: 'short', id: null, url: url.href };
  }
  if (host !== 'open.spotify.com' && host !== 'play.spotify.com') return null;
  const m = url.pathname.match(/^\/(?:intl-[a-z]{2,3}(?:-[a-z]{2})?\/)?(?:embed\/)?(track|album|playlist)\/([A-Za-z0-9]{22})/i);
  if (!m) return null;
  const kind = m[1].toLowerCase();
  return { source: 'spotify', kind, id: m[2], url: `https://open.spotify.com/${kind}/${m[2]}` };
}

function extractSpotifyUrl(text) {
  const direct = parseSpotifyUrl(text);
  if (direct) return direct;
  const tokens = String(text || '').match(/https?:\/\/\S+|spotify:(?:track|album|playlist):[A-Za-z0-9]{22}/gi) || [];
  for (const token of tokens) {
    const link = parseSpotifyUrl(token.replace(/[)>\]"',.]+$/, ''));
    if (link) return link;
  }
  return null;
}

async function fetchText(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await net.fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'de,en;q=0.8' }, redirect: 'follow', signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { text: await res.text(), url: res.url || url };
  } finally {
    clearTimeout(timer);
  }
}

// spotify.link-Kurzlinks auf den echten Link aufloesen.
async function resolveLink(link) {
  if (!link || link.kind !== 'short') return link;
  const { url } = await fetchText(link.url);
  const resolved = parseSpotifyUrl(url);
  if (!resolved || resolved.kind === 'short') throw new Error('Der Spotify-Kurzlink konnte nicht aufgelöst werden.');
  return resolved;
}

function splitArtists(subtitle) {
  return String(subtitle || '').split(/,\s*/).map(s => s.trim()).filter(Boolean);
}

function largestImage(entity) {
  const list = [
    ...(((entity.visualIdentity || {}).image) || []),
    ...(((entity.coverArt || {}).sources) || []),
  ].filter(img => img && img.url);
  list.sort((a, b) => (b.maxWidth || b.width || 0) - (a.maxWidth || a.width || 0));
  return list.length ? list[0].url : null;
}

function yearOf(entity) {
  const iso = entity && entity.releaseDate && entity.releaseDate.isoString;
  return iso ? String(iso).slice(0, 4) : null;
}

function idFromUri(uri) {
  const id = String(uri || '').split(':').pop();
  return ID_RE.test(id) ? id : null;
}

// Liest die Daten aus der Embed-Seite (enthaelt ein JSON mit dem Objekt).
async function fetchEntity(link) {
  const resolved = await resolveLink(link);
  const { text } = await fetchText(`https://open.spotify.com/embed/${resolved.kind}/${resolved.id}`);
  const m = text.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('Spotify hat keine Daten geliefert (Seite geändert?).');
  let entity;
  try {
    entity = JSON.parse(m[1]).props.pageProps.state.data.entity;
  } catch {
    throw new Error('Spotify-Daten konnten nicht gelesen werden.');
  }
  if (!entity || !entity.name) throw new Error('Dieser Spotify-Inhalt ist nicht verfügbar.');
  const cover = largestImage(entity);
  const year = yearOf(entity);

  if (resolved.kind === 'track') {
    return {
      source: 'spotify',
      kind: 'track',
      id: resolved.id,
      url: resolved.url,
      title: entity.name,
      artists: (entity.artists || []).map(a => a.name).filter(Boolean),
      album: null,
      albumArtist: null,
      year,
      durationMs: entity.duration || null,
      cover,
      trackNumber: null,
      trackTotal: null,
      collection: null,
    };
  }

  const name = entity.name;
  const owner = entity.subtitle || null;
  const trackList = Array.isArray(entity.trackList) ? entity.trackList : [];
  const isAlbum = resolved.kind === 'album';
  const tracks = trackList.map((t, i) => {
    const id = idFromUri(t.uri);
    return {
      source: 'spotify',
      kind: 'track',
      id,
      url: id ? `https://open.spotify.com/track/${id}` : null,
      title: t.title,
      artists: splitArtists(t.subtitle),
      album: isAlbum ? name : null,
      albumArtist: isAlbum ? owner : null,
      year: isAlbum ? year : null,
      durationMs: t.duration || null,
      cover: isAlbum ? cover : null, // Playlist-Cover passt nicht zum Song; wird beim Laden nachgeholt
      trackNumber: isAlbum ? i + 1 : null,
      trackTotal: isAlbum ? trackList.length : null,
      collection: { kind: resolved.kind, name, owner },
    };
  }).filter(t => t.id && t.title);
  return {
    source: 'spotify',
    kind: resolved.kind,
    id: resolved.id,
    url: resolved.url,
    title: name,
    artists: owner ? [owner] : [],
    year,
    cover,
    durationMs: entity.duration || null,
    tracks,
    collection: null,
  };
}

function displayTitle(entity) {
  if (!entity) return 'Spotify';
  if (entity.kind === 'track') return [entity.artists.join(', '), entity.title].filter(Boolean).join(' - ');
  return entity.title;
}

module.exports = { parseSpotifyUrl, extractSpotifyUrl, fetchEntity, displayTitle };
