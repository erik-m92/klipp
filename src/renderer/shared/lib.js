export const VIDEO_QUALITIES = [
  ['best', 'Best available (up to 4K/8K)'],
  ['2160', '2160p · 4K'],
  ['1440', '1440p'],
  ['1080', '1080p · Full HD (recommended)'],
  ['720', '720p'],
  ['480', '480p'],
];
export const AUDIO_QUALITIES = [
  ['0', 'Best (VBR, approx. 250 kbps)'],
  ['320K', '320 kbps'],
  ['192K', '192 kbps'],
  ['128K', '128 kbps'],
];
export const STATUS_LABEL = { queued: 'Queued', running: 'Running', done: 'Done', error: 'Error', cancelled: 'Cancelled' };
export const SOURCE_LABEL = { youtube: 'YouTube', spotify: 'Spotify', tiktok: 'TikTok', instagram: 'Instagram' };
// Farbpunkte je Quelle: die einzige Farbe in der Oberflaeche ausser Rot fuer Fehler und Loeschen.
export const SOURCE_DOT = { youtube: 'bg-foreground', spotify: 'bg-green-500', tiktok: 'bg-cyan-400', instagram: 'bg-pink-500' };
export const TABS = [['all', 'All'], ['active', 'Active'], ['done', 'Done'], ['failed', 'Failed']];
const TAB_STATUS = { active: ['queued', 'running'], done: ['done'], failed: ['error', 'cancelled'] };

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

export function formatLabel(item) {
  const q = qualityLabel(item);
  return `${item.format.toUpperCase()}${q ? ' · ' + q : ''}`;
}

export function progressOf(item) {
  return item.status === 'done' ? 100 : item.status === 'running' ? item.percent : 0;
}

export function filterItems(items, { tab = 'all', source = 'all', query = '' } = {}) {
  const q = query.trim().toLowerCase();
  return items.filter(i =>
    (tab === 'all' || TAB_STATUS[tab].includes(i.status))
    && (source === 'all' || i.source === source)
    && (!q || [i.title, i.author].some(t => String(t || '').toLowerCase().includes(q))));
}

const SORT_VALUE = {
  title: i => String(i.title || '').toLowerCase(),
  format: i => i.format,
  status: i => STATUS_LABEL[i.status] || i.status,
  progress: progressOf,
};

// Ohne Spalte bleibt die Reihenfolge der Warteschlange (neueste zuerst).
export function sortItems(items, key, dir) {
  const value = SORT_VALUE[key];
  if (!value) return items;
  const sign = dir === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    return (x < y ? -1 : x > y ? 1 : 0) * sign;
  });
}
