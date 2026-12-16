// Start: npm test. Laeuft mit reinem Node; die Parser brauchen Electron nur fuer Netzwerkzugriffe.
// Testet den kompilierten Hauptprozess (out/main), weil der als CommonJS 'electron' laedt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLink, extractLink } from '../out/main/links.js';

const ID22 = '4cOdK2wGLETKBW3PvgPWqT';

test('YouTube', () => {
  assert.deepEqual(parseLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), { source: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', kind: 'video', id: 'dQw4w9WgXcQ' });
  assert.equal(parseLink('youtu.be/dQw4w9WgXcQ')?.id, 'dQw4w9WgXcQ');
  assert.equal(parseLink('https://www.youtube.com/shorts/abcdef12345')?.kind, 'video');
  // Video in einer Playlist bleibt ein einzelnes Video
  assert.equal(parseLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123')?.kind, 'video');
  assert.deepEqual(parseLink('https://www.youtube.com/playlist?list=PL123'), { source: 'youtube', url: 'https://www.youtube.com/playlist?list=PL123', kind: 'playlist', id: 'PL123' });
  assert.equal(parseLink('https://www.youtube.com/feed/subscriptions'), null);
  assert.equal(parseLink('https://evil.example/watch?v=dQw4w9WgXcQ'), null);
});

test('Spotify', () => {
  const track = { source: 'spotify', kind: 'track', id: ID22, url: `https://open.spotify.com/track/${ID22}` };
  assert.deepEqual(parseLink(`https://open.spotify.com/track/${ID22}?si=abc`), track);
  assert.deepEqual(parseLink(`https://open.spotify.com/intl-de/track/${ID22}`), track);
  assert.deepEqual(parseLink(`spotify:track:${ID22}`), track);
  assert.equal(parseLink(`https://open.spotify.com/album/${ID22}`)?.kind, 'album');
  assert.equal(parseLink('https://spotify.link/AbCdEf')?.kind, 'short');
  assert.equal(parseLink('https://open.spotify.com/track/zukurz'), null);
  assert.equal(parseLink(`https://open.spotify.com/artist/${ID22}`), null);
});

test('TikTok und Instagram', () => {
  assert.deepEqual(parseLink('https://www.tiktok.com/@name/video/7300000000000000000?lang=de'), { source: 'tiktok', kind: 'video', id: '7300000000000000000', url: 'https://www.tiktok.com/@name/video/7300000000000000000' });
  assert.equal(parseLink('https://vm.tiktok.com/ZGabc123/')?.source, 'tiktok');
  assert.equal(parseLink('https://www.tiktok.com/@name'), null);
  assert.deepEqual(parseLink('https://www.instagram.com/reels/Cabc12345/?igsh=x'), { source: 'instagram', kind: 'video', id: 'Cabc12345', url: 'https://www.instagram.com/reel/Cabc12345/' });
  assert.equal(parseLink('https://www.instagram.com/name/'), null);
});

test('parseLink nimmt nur einen einzelnen Link, extractLink findet ihn im Text', () => {
  const text = 'Schau mal: https://youtu.be/dQw4w9WgXcQ.';
  assert.equal(parseLink(text), null);
  assert.equal(extractLink(text)?.id, 'dQw4w9WgXcQ');
  assert.equal(extractLink('nur Text'), null);
  assert.equal(parseLink(''), null);
});
