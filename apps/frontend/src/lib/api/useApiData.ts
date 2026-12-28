import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session.ts';
import { ApiError } from './client.ts';

export type ApiData<T> = {
  status: 'loading' | 'error' | 'ready';
  /** The loaded data; kept while it is refreshed, and also when a refresh fails. */
  data: T | undefined;
  error: Error | undefined;
  /**
   * Loads again (e.g. after a change or from an error state's "try again"). Resolves to true when
   * fresh data was loaded.
   */
  reload: () => Promise<boolean>;
  /**
   * Changes the data in memory, e.g. with what the server answered to a change. A refresh still
   * running is cancelled first, so it cannot bring back older data.
   */
  update: (change: (data: T) => T) => Promise<void>;
};

const isUnauthorized = (err: unknown) => err instanceof ApiError && err.status === 401;

/**
 * Loads data from the API for `key` (null = do not load), through the app's shared memory
 * (TanStack Query, see queryClient.ts): data loaded before is shown at once and refreshed in the
 * background. Keys are per user, so one account never sees another's data.
 *
 * A 401 answer usually means the access token expired (e.g. an app left open overnight): the
 * session is renewed and the data loaded once more. A second 401 in a row signs this device out.
 */
export function useApiData<T>(
  key: string | null,
  load: () => Promise<T>,
  /** How long loaded data counts as fresh (default: the app's, queryClient.ts). */
  options: { staleTime?: number } = {},
): ApiData<T> {
  const { auth, signOut, renewSession } = useSession();
  const user = auth.status === 'signed-in' ? auth.session.user.id : null;
  const queryClient = useQueryClient();
  const queryKey = [user, key];
  const query = useQuery({
    queryKey,
    queryFn: () => load(),
    enabled: key !== null,
    ...(options.staleTime === undefined ? {} : { staleTime: options.staleTime }),
  });
  const { data, error, refetch } = query;
  const renewed = useRef(false);
  /** The 401 for which renewing failed (offline): shown as an error instead of waiting. */
  const [renewFailed, setRenewFailed] = useState<unknown>(null);

  useEffect(() => {
    if (query.isSuccess) renewed.current = false;
  }, [query.isSuccess, query.dataUpdatedAt]);

  useEffect(() => {
    if (!isUnauthorized(error)) return;
    if (renewed.current) {
      // Rejected even with a fresh token: this device's session is not valid any more.
      void signOut();
      return;
    }
    renewed.current = true;
    let active = true;
    void renewSession().then((ok) => {
      if (!active) return;
      if (ok) return void refetch();
      // Not renewed (offline, or signed out by Supabase): the next attempt may try again.
      renewed.current = false;
      setRenewFailed(error);
    });
    return () => {
      active = false;
    };
  }, [error, refetch, renewSession, signOut]);

  const reload = useCallback(() => refetch().then((r) => !r.isError), [refetch]);
  const update = useCallback(
    async (change: (data: T) => T) => {
      await queryClient.cancelQueries({ queryKey: [user, key] });
      queryClient.setQueryData<T>([user, key], (old) => (old === undefined ? old : change(old)));
    },
    [queryClient, user, key],
  );
  const waiting = isUnauthorized(error) && renewFailed !== error;
  return {
    status: data !== undefined ? 'ready' : error && !waiting ? 'error' : 'loading',
    data,
    error: error ?? undefined,
    reload,
    update,
  };
}
