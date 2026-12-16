import type { QueueItem, Source, Status } from './types';

export type Option = readonly [value: string, label: string];

export const VIDEO_QUALITIES: Option[] = [
  ['best', 'Best available (up to 4K/8K)'],
  ['2160', '2160p · 4K'],
  ['1440', '1440p'],
  ['1080', '1080p · Full HD (recommended)'],
  ['720', '720p'],
  ['480', '480p'],
];
export const AUDIO_QUALITIES: Option[] = [
  ['0', 'Best (VBR, approx. 250 kbps)'],
  ['320K', '320 kbps'],
  ['192K', '192 kbps'],
  ['128K', '128 kbps'],
];
export const STATUS_LABEL: Record<Status, string> = { queued: 'Queued', running: 'Running', done: 'Done', error: 'Error', cancelled: 'Cancelled' };
export const SOURCE_LABEL: Record<Source, string> = { youtube: 'YouTube', spotify: 'Spotify', tiktok: 'TikTok', instagram: 'Instagram' };
// Farbpunkte je Quelle: die einzige Farbe in der Oberflaeche ausser Rot fuer Fehler und Loeschen.
export const SOURCE_DOT: Record<Source, string> = { youtube: 'bg-foreground', spotify: 'bg-green-500', tiktok: 'bg-cyan-400', instagram: 'bg-pink-500' };
export type TabKey = 'all' | 'active' | 'done' | 'failed';
export type SortKey = 'title' | 'format' | 'status' | 'progress';
export type SortDir = 'asc' | 'desc';

export const TABS: [TabKey, string][] = [['all', 'All'], ['active', 'Active'], ['done', 'Done'], ['failed', 'Failed']];
const TAB_STATUS: Record<Exclude<TabKey, 'all'>, Status[]> = { active: ['queued', 'running'], done: ['done'], failed: ['error', 'cancelled'] };

export function baseName(p: string | null | undefined): string {
  return String(p || '').split(/[\\/]/).pop() || '';
}

export function qualityLabel(item: Pick<QueueItem, 'format' | 'quality'>): string {
  const list = item.format === 'mp3' ? AUDIO_QUALITIES : VIDEO_QUALITIES;
  const found = list.find(([v]) => v === String(item.quality));
  return found ? found[1].replace(/\s*\(.*\)$/, '').replace(/ · .*$/, '') : '';
}

export function cleanIpcError(err: unknown): string {
  return String((err instanceof Error && err.message) || err).replace(/^Error invoking remote method '[^']+': Error: /, '');
}

export function hasEta(eta: string | null | undefined): boolean {
  return Boolean(eta) && eta !== 'Unknown' && eta !== 'N/A';
}

export function formatLabel(item: Pick<QueueItem, 'format' | 'quality'>): string {
  const q = qualityLabel(item);
  return `${item.format.toUpperCase()}${q ? ' · ' + q : ''}`;
}

export function progressOf(item: Pick<QueueItem, 'status' | 'percent'>): number {
  return item.status === 'done' ? 100 : item.status === 'running' ? item.percent : 0;
}

interface Filter { tab?: TabKey; source?: Source | 'all'; query?: string }

export function filterItems<T extends Pick<QueueItem, 'status' | 'source' | 'title' | 'author'>>(items: T[], { tab = 'all', source = 'all', query = '' }: Filter = {}): T[] {
  const q = query.trim().toLowerCase();
  return items.filter(i =>
    (tab === 'all' || TAB_STATUS[tab].includes(i.status))
    && (source === 'all' || i.source === source)
    && (!q || [i.title, i.author].some(t => String(t || '').toLowerCase().includes(q))));
}

type Sortable = Pick<QueueItem, 'title' | 'format' | 'status' | 'percent'>;

const SORT_VALUE: Record<SortKey, (i: Sortable) => string | number> = {
  title: i => String(i.title || '').toLowerCase(),
  format: i => i.format,
  status: i => STATUS_LABEL[i.status] || i.status,
  progress: progressOf,
};

// Ohne Spalte bleibt die Reihenfolge der Warteschlange (neueste zuerst).
export function sortItems<T extends Sortable>(items: T[], key: SortKey | null, dir?: SortDir): T[] {
  const value = key && SORT_VALUE[key];
  if (!value) return items;
  const sign = dir === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    return (x < y ? -1 : x > y ? 1 : 0) * sign;
  });
}
