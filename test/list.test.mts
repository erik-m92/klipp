import test from 'node:test';
import assert from 'node:assert/strict';
import { filterItems, sortItems } from '../src/renderer/shared/lib.ts';
import type { QueueItem } from '../src/renderer/shared/types.ts';

type Item = Pick<QueueItem, 'title' | 'author' | 'source' | 'format' | 'status' | 'percent'> & { id: number };

const items: Item[] = [
  { id: 1, title: 'Beta', author: 'Ann', source: 'youtube', format: 'mp4', status: 'running', percent: 40 },
  { id: 2, title: 'alpha', author: 'Bob', source: 'spotify', format: 'mp3', status: 'done', percent: 100 },
  { id: 3, title: 'Gamma', author: null, source: 'youtube', format: 'mp4', status: 'cancelled', percent: 70 },
];
const ids = (list: Item[]) => list.map(i => i.id);

test('filterItems: tab, source and search combine', () => {
  assert.deepEqual(ids(filterItems(items)), [1, 2, 3]);
  assert.deepEqual(ids(filterItems(items, { tab: 'active' })), [1]);
  assert.deepEqual(ids(filterItems(items, { tab: 'failed' })), [3]);
  assert.deepEqual(ids(filterItems(items, { source: 'youtube', query: ' GAM ' })), [3]);
  assert.deepEqual(ids(filterItems(items, { query: 'bob' })), [2]);
});

test('sortItems: keeps queue order without a column, sorts both ways', () => {
  assert.equal(sortItems(items, null), items);
  assert.deepEqual(ids(sortItems(items, 'title', 'asc')), [2, 1, 3]);
  assert.deepEqual(ids(sortItems(items, 'progress', 'desc')), [2, 1, 3]);
  assert.deepEqual(ids(items), [1, 2, 3]);
});
