import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hebrewMonthRange, todayIso } from '../dates.ts';
import { api } from './client.ts';
import {
  calendarData,
  collectionsData,
  myBooksData,
  prefetchTabs,
  statsData,
  templatesData,
  todayData,
  tracksData,
} from './tabData.ts';

afterEach(() => vi.restoreAllMocks());

function stubApi() {
  return {
    today: vi.spyOn(api, 'getToday').mockResolvedValue({ date: '2026-12-22', tracks: [] }),
    tracks: vi.spyOn(api, 'getTracks').mockResolvedValue([]),
    stats: vi.spyOn(api, 'getStats').mockResolvedValue({} as never),
    collections: vi.spyOn(api, 'getCollections').mockResolvedValue([]),
    myBooks: vi.spyOn(api, 'getMyBooks').mockResolvedValue([]),
    templates: vi.spyOn(api, 'getTemplates').mockResolvedValue([]),
  };
}

describe('prefetchTabs', () => {
  it('loads what the tabs show, under the keys the screens read', async () => {
    const calls = stubApi();
    const client = new QueryClient();
    prefetchTabs(client, 'user-a', 'token');
    await vi.waitFor(() => expect(client.isFetching()).toBe(0));

    const month = hebrewMonthRange(todayIso());
    for (const { key } of [
      todayData('token'),
      tracksData('token'),
      statsData('token', null),
      calendarData('token', null, month),
      collectionsData(),
      myBooksData('token'),
      templatesData(),
    ]) {
      expect(client.getQueryData(['user-a', key]), key).toBeDefined();
    }
    expect(calls.stats).toHaveBeenCalledWith('token', { trackId: undefined });
    expect(calls.stats).toHaveBeenCalledWith('token', {
      trackId: undefined,
      from: month.start,
      to: month.end,
    });
  });

  it('does not ask again for data loaded a moment ago', async () => {
    const calls = stubApi();
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
    prefetchTabs(client, 'user-a', 'token');
    await vi.waitFor(() => expect(client.isFetching()).toBe(0));
    prefetchTabs(client, 'user-a', 'token');
    await vi.waitFor(() => expect(client.isFetching()).toBe(0));
    expect(calls.today).toHaveBeenCalledOnce();
    expect(calls.collections).toHaveBeenCalledOnce();
  });
});
