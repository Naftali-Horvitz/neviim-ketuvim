import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './client.ts';

/**
 * Whether a failed load is tried again: only when the API could not be reached or failed on its
 * side (5xx), at most twice. A 4xx answer will not change by asking again (401 is handled by
 * useApiData).
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (!(error instanceof ApiError)) return false;
  return error.status === undefined || error.status >= 500;
}

/**
 * The app's memory of data loaded from the API, shared by all screens. A screen that was seen
 * before shows its data at once and refreshes it in the background when it is older than
 * `staleTime` (also when the user returns to the app, e.g. on a new day).
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 30 * 60_000,
        retry: shouldRetry,
        refetchOnWindowFocus: true,
      },
    },
  });
}

export const queryClient = createQueryClient();
