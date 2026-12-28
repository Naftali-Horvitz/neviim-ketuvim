import { dehydrate, hydrate, type Query, type QueryClient } from '@tanstack/react-query';
import { todayIso } from '../dates.ts';

/**
 * Keeps the app's memory of loaded data (queryClient.ts) on the device, so a screen shows at once
 * when the app is opened again, and is refreshed in the background as usual.
 *
 * - Only the signed-in user's data is kept (query keys start with the user id), and it is
 *   removed on sign-out (SessionProvider).
 * - Data that depends on the day (today, a track's board, stats) is restored only on the day it
 *   was loaded: yesterday's "today" could otherwise be marked by mistake.
 * - Search results and texts of the reading screen are not kept (texts are never stored: see
 *   docs/design/reading-screen.md); nothing older than a week is restored.
 */

const STORAGE_KEY = 'maakav:cache';
const VERSION = 1;
const MAX_AGE_MS = 7 * 24 * 60 * 60_000;
const SAVE_DELAY_MS = 1000;

/** Keys (see useApiData) whose data is valid for the day it was loaded only. */
const DAILY = ['today', 'track:', 'stats:', 'calendar:'];
const NOT_KEPT = ['search:', 'text:'];

type Saved = { version: number; queries: ReturnType<typeof dehydrate>['queries'] };

const matches = (key: string, list: string[]) =>
  list.some((p) => (p.endsWith(':') ? key.startsWith(p) : key === p));

/** The screen key of a query, when it holds a signed-in user's data. */
function screenKey(queryKey: readonly unknown[]): string | null {
  const [user, key] = queryKey;
  return typeof user === 'string' && typeof key === 'string' ? key : null;
}

const isKept = (query: Query) => {
  const key = screenKey(query.queryKey);
  return key !== null && !matches(key, NOT_KEPT) && query.state.status === 'success';
};

function defaultStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined; // blocked by the browser's settings
  }
}

/** Puts the data kept on the device back into memory. Call before the first render. */
export function restoreCache(client: QueryClient, storage = defaultStorage(), now = Date.now()) {
  if (!storage) return;
  let saved: Saved;
  try {
    saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null') as Saved;
  } catch {
    saved = { version: 0, queries: [] };
  }
  if (!saved) return;
  if (saved.version !== VERSION || !Array.isArray(saved.queries)) {
    storage.removeItem(STORAGE_KEY);
    return;
  }
  const today = todayIso(new Date(now));
  const queries = saved.queries.filter((q) => {
    const key = screenKey(q.queryKey);
    const loadedAt = q.state.dataUpdatedAt;
    if (key === null || now - loadedAt > MAX_AGE_MS) return false;
    return !matches(key, DAILY) || todayIso(new Date(loadedAt)) === today;
  });
  hydrate(client, { mutations: [], queries });
}

/** Writes the memory to the device after it changes (once a second at most). Returns a stop. */
export function saveCacheOnChange(client: QueryClient, storage = defaultStorage()) {
  if (!storage) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    timer = undefined;
    const { queries } = dehydrate(client, { shouldDehydrateQuery: isKept });
    try {
      if (queries.length === 0) storage.removeItem(STORAGE_KEY);
      else storage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, queries }));
    } catch {
      // The device's storage is full: the app works as before, from memory only.
    }
  };
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type === 'observerAdded' || event.type === 'observerRemoved') return;
    timer ??= setTimeout(save, SAVE_DELAY_MS);
  });
  // Closing the app (or leaving it) right after a change: write it now.
  const flush = () => {
    if (timer && document.visibilityState === 'hidden') {
      clearTimeout(timer);
      save();
    }
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', flush);
  return () => {
    unsubscribe();
    if (timer) clearTimeout(timer);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', flush);
  };
}

/** Removes the data kept on the device (on sign-out). */
export function clearSavedCache(storage = defaultStorage()) {
  storage?.removeItem(STORAGE_KEY);
}
