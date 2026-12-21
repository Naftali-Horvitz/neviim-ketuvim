import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearSavedCache, restoreCache, saveCacheOnChange } from './savedCache.ts';

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (k) => items.get(k) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (k) => void items.delete(k),
    setItem: (k, v) => void items.set(k, v),
  };
}

const USER = 'user-a';
// 10:00 in Israel on 21 December 2026.
const MORNING = new Date('2026-12-21T08:00:00Z').getTime();
const HOUR = 60 * 60_000;

/** Loads `data` for each key at `at`, and returns what was kept on the device. */
function saveAt(at: number, entries: [unknown[], unknown][]) {
  vi.setSystemTime(at);
  const storage = memoryStorage();
  const client = new QueryClient();
  const stop = saveCacheOnChange(client, storage);
  for (const [key, data] of entries) client.setQueryData(key, data);
  vi.advanceTimersByTime(1000);
  stop();
  return storage;
}

function restoredAt(at: number, storage: Storage) {
  const client = new QueryClient();
  restoreCache(client, storage, at);
  return (key: unknown[]) => client.getQueryData(key);
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('saved cache', () => {
  it('brings back the data of the last visit', () => {
    const storage = saveAt(MORNING, [
      [[USER, 'me'], { name: 'א' }],
      [[USER, 'today'], { date: '2026-12-21' }],
    ]);
    const get = restoredAt(MORNING + 2 * HOUR, storage);
    expect(get([USER, 'me'])).toEqual({ name: 'א' });
    expect(get([USER, 'today'])).toEqual({ date: '2026-12-21' });
  });

  it('restores data that depends on the day only on the day it was loaded', () => {
    const storage = saveAt(MORNING, [
      [[USER, 'today'], { date: '2026-12-21' }],
      [[USER, 'track:1'], { days: [] }],
      [[USER, 'my-books'], []],
    ]);
    const get = restoredAt(MORNING + 24 * HOUR, storage);
    expect(get([USER, 'today'])).toBeUndefined();
    expect(get([USER, 'track:1'])).toBeUndefined();
    expect(get([USER, 'my-books'])).toEqual([]);
  });

  it('keeps neither search results, nor data loaded while signed out', () => {
    const storage = saveAt(MORNING, [
      [[USER, 'search:רות'], []],
      [[null, 'collections'], []],
    ]);
    expect(storage.length).toBe(0);
  });

  it('restores nothing older than a week, or saved by another version', () => {
    const storage = saveAt(MORNING, [[[USER, 'me'], { name: 'א' }]]);
    expect(restoredAt(MORNING + 8 * 24 * HOUR, storage)([USER, 'me'])).toBeUndefined();

    storage.setItem('maakav:cache', '{"version":99,"queries":[]}');
    restoredAt(MORNING, storage);
    expect(storage.length).toBe(0);

    storage.setItem('maakav:cache', 'not json');
    expect(() => restoredAt(MORNING, storage)).not.toThrow();
  });

  it('is removed on sign-out', () => {
    const storage = saveAt(MORNING, [[[USER, 'me'], { name: 'א' }]]);
    clearSavedCache(storage);
    expect(storage.length).toBe(0);
  });
});
