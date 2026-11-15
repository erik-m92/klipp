export const VIDEO_QUALITIES = [
  ['best', 'Beste verfügbare (bis 4K/8K)'],
  ['2160', '2160p · 4K'],
  ['1440', '1440p'],
  ['1080', '1080p · Full HD (empfohlen)'],
  ['720', '720p'],
  ['480', '480p'],
];
export const AUDIO_QUALITIES = [
  ['0', 'Beste (VBR, ca. 250 kbit/s)'],
  ['320K', '320 kbit/s'],
  ['192K', '192 kbit/s'],
  ['128K', '128 kbit/s'],
];
export const STATUS_LABEL = { queued: 'Wartet', running: 'Läuft', done: 'Fertig', error: 'Fehler', cancelled: 'Abgebrochen' };
export const SOURCE_LABEL = { spotify: 'Spotify', tiktok: 'TikTok', instagram: 'Instagram' };

export function baseName(p) {
  return String(p || '').split(/[\\/]/).pop();
}

export function qualityLabel(item) {
  const list = item.format === 'mp3' ? AUDIO_QUALITIES : VIDEO_QUALITIES;
  const found = list.find(([v]) => v === String(item.quality));
  return found ? found[1].replace(/\s*\(.*\)$/, '').replace(/ · .*$/, '') : '';
}

export function cleanIpcError(err) {
  return String((err && err.message) || err).replace(/^Error invoking remote method '[^']+': Error: /, '');
}

export function hasEta(eta) {
  return Boolean(eta) && eta !== 'Unknown' && eta !== 'N/A';
}
