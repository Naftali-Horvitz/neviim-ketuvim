import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session.ts';
import { todayIso } from '../dates.ts';
import { ApiError } from './client.ts';

type Result<T> = { key: string; baseKey: string; data?: T; error?: Error };

export type ApiData<T> = {
  status: 'loading' | 'error' | 'ready';
  /** The loaded data; while reloading the same key, the previous data (if any). */
  data: T | undefined;
  error: Error | undefined;
  /** Loads again (e.g. after a change or from an error state's "try again"). */
  reload: () => void;
};

/**
 * Loads data from the API whenever `key` changes (null = do not load). A 401 answer usually means
 * the access token expired (e.g. an app left open overnight): the session is renewed and the data
 * loaded once more. A second 401 in a row signs this device out.
 */
export function useApiData<T>(key: string | null, load: () => Promise<T>): ApiData<T> {
  const { signOut, renewSession } = useSession();
  const [version, setVersion] = useState(0);
  const renewed = useRef(false);
  const [result, setResult] = useState<Result<T> | null>(null);
  const fullKey = key === null ? null : `${key}#${version}`;

  useEffect(() => {
    if (fullKey === null || key === null) return;
    let active = true;
    const fail = (err: unknown) =>
      setResult({
        key: fullKey,
        baseKey: key,
        error: err instanceof Error ? err : new Error(String(err)),
      });
    load().then(
      (data) => {
        if (!active) return;
        renewed.current = false;
        setResult({ key: fullKey, baseKey: key, data });
      },
      (err: unknown) => {
        if (!active) return;
        if (!(err instanceof ApiError && err.status === 401)) return fail(err);
        if (renewed.current) {
          // Rejected even with a fresh token: this device's session is not valid any more.
          void signOut();
          return fail(err);
        }
        renewed.current = true;
        void renewSession().then((ok) => {
          if (!active) return;
          if (ok) return setVersion((v) => v + 1);
          // Not renewed (offline, or signed out by Supabase): the next attempt may try again.
          renewed.current = false;
          fail(err);
        });
      },
    );
    return () => {
      active = false;
    };
    // `load` is a new function on every render; `key` identifies what it loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullKey]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  // An app left open overnight must not keep showing yesterday as "today".
  useEffect(() => {
    let day = todayIso();
    const onReturn = () => {
      if (document.visibilityState !== 'visible' || todayIso() === day) return;
      day = todayIso();
      reload();
    };
    document.addEventListener('visibilitychange', onReturn);
    return () => document.removeEventListener('visibilitychange', onReturn);
  }, [reload]);

  const current = result?.key === fullKey ? result : null;
  return {
    status: current ? (current.error ? 'error' : 'ready') : 'loading',
    data: current ? current.data : result?.baseKey === key ? result.data : undefined,
    error: current?.error,
    reload,
  };
}
