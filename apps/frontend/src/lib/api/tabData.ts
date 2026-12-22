import type { QueryClient } from '@tanstack/react-query';
import { hebrewMonthRange, todayIso } from '../dates.ts';
import { api } from './client.ts';

/**
 * What the main tabs load: the memory key (see useApiData) and the request. The screens and
 * `prefetchTabs` use the same definitions, so data loaded in advance is the data a tab shows.
 */
export const todayData = (token: string) => ({ key: 'today', load: () => api.getToday(token) });

export const tracksData = (token: string) => ({
  key: 'tracks',
  load: () => api.getTracks(token),
});

export const statsData = (token: string, trackId: string | null) => ({
  key: `stats:${trackId}`,
  load: () => api.getStats(token, { trackId: trackId ?? undefined }),
});

/** One month of the stats calendar (`start`, `end`: see hebrewMonthRange). */
export const calendarData = (
  token: string,
  trackId: string | null,
  { start, end }: { start: string; end: string },
) => ({
  key: `calendar:${trackId}:${start}`,
  load: () => api.getStats(token, { trackId: trackId ?? undefined, from: start, to: end }),
});

export const collectionsData = () => ({ key: 'collections', load: () => api.getCollections() });

/** The user's own books (catalog tab, and where a book is chosen). */
export const myBooksData = (token: string) => ({
  key: 'my-books',
  load: () => api.getMyBooks(token),
});

export const templatesData = () => ({ key: 'templates', load: () => api.getTemplates() });

/** How long after sign-in the tabs are loaded: the screen being opened goes first. */
export const PREFETCH_DELAY_MS = 1000;

/**
 * Loads in advance what the tabs show (Home and Today, Stats with this month's calendar, the
 * catalog with the user's books and the templates), so opening a tab does not wait. Data loaded recently is not asked for again.
 */
export function prefetchTabs(client: QueryClient, user: string, token: string) {
  const tabs: { key: string; load: () => Promise<unknown> }[] = [
    todayData(token),
    tracksData(token),
    statsData(token, null),
    calendarData(token, null, hebrewMonthRange(todayIso())),
    collectionsData(),
    myBooksData(token),
    templatesData(),
  ];
  for (const { key, load } of tabs) {
    void client.prefetchQuery({ queryKey: [user, key], queryFn: load });
  }
}
