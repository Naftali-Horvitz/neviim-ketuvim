import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session.ts';
import { ApiError } from './client.ts';

type MarkQueueOptions = {
  /** Loads the screen again; resolves to true when it got fresh data. Used after a failure. */
  refresh: () => Promise<boolean>;
  /** A change failed. */
  onError: (err: unknown) => void;
  /**
   * A change was saved; `answer` is what the server answered. Resolves to false when the answer
   * could not be used: the screen then loads again at the end.
   */
  onSaved: (answer: unknown) => void | boolean | Promise<void | boolean>;
  /**
   * Everything was sent (and after a failure, the screen loaded again), with no click since: the
   * marks can go. When the screen did not load (`fresh` false), only the marks in `failed` go.
   */
  onDone: (fresh: boolean, failed: ReadonlySet<string>) => void;
};

/**
 * Sends changes one at a time, in the order chosen, so quick clicks are never lost and a second
 * click on the same row (undo) is sent after the first. A change still waiting to be sent is
 * replaced by a newer one for the same key. A change may stand for several keys (several days
 * marked in one request): when it fails, all of them failed.
 */
export function createMarkQueue({ refresh, onError, onSaved, onDone }: MarkQueueOptions) {
  const queue: { id: string; keys: readonly string[]; send: () => Promise<unknown> }[] = [];
  let running = false;
  /** Counts the clicks, to know whether one came while the screen was loading again. */
  let clicks = 0;
  /** Keys whose last change failed, since the marks were last dropped. */
  let failed = new Set<string>();
  /** An answer could not be used since the marks were last dropped. */
  let unused = false;

  async function drain() {
    running = true;
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      try {
        if ((await onSaved(await entry.send())) === false) unused = true;
        for (const key of entry.keys) failed.delete(key);
      } catch (err) {
        for (const key of entry.keys) failed.add(key);
        onError(err);
      }
    }
    running = false;
    const at = clicks;
    // The answers updated the screen's data; load it again only after a failure.
    const fresh = (failed.size === 0 && !unused) || (await refresh());
    // A newer click: its own round drops the marks.
    if (clicks !== at) return;
    const failedNow = failed;
    failed = new Set();
    unused = false;
    onDone(fresh, failedNow);
  }

  return {
    add(key: string | readonly string[], send: () => Promise<unknown>) {
      clicks += 1;
      const keys = typeof key === 'string' ? [key] : key;
      const id = keys.join(' ');
      const waiting = queue.find((e) => e.id === id);
      if (waiting) waiting.send = send;
      else queue.push({ id, keys, send });
      if (!running) void drain();
    },
  };
}

type UseMarksOptions<A> = {
  /** Puts a server's answer into the screen's data (`useApiData().update`). */
  apply: (answer: A) => Promise<void>;
  /** Whether an answer can be applied (a server of an older version answers differently). */
  usable: (answer: unknown) => answer is A;
  /** Loads the screen again (`useApiData().reload`), after a failure only. */
  refresh: () => Promise<boolean>;
};

/**
 * Marks (learned / not learned) shown at once, before the server confirms them.
 *
 * `marks` holds what the user chose, by key (see lib/marks.ts), in the order chosen; the screen
 * shows the loaded data with these applied. The changes are sent through `createMarkQueue`, and
 * each answer is put into the screen's data with `apply`, so the board is not loaded again. When
 * everything was sent the marks are dropped, since the data shows them now. A mark that failed is
 * dropped as well, after the screen loaded again, so the row shows what the server has, and
 * `failed` is set.
 */
export function useMarks<A>({ apply, usable, refresh }: UseMarksOptions<A>) {
  const { renewSession } = useSession();
  const queryClient = useQueryClient();
  const [marks, setMarks] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [failed, setFailed] = useState(false);
  const latest = useRef({ apply, usable, refresh, renewSession });
  useEffect(() => {
    latest.current = { apply, usable, refresh, renewSession };
  }, [apply, usable, refresh, renewSession]);

  const queue = useRef<ReturnType<typeof createMarkQueue>>(null);
  const createQueue = useCallback(
    () =>
      createMarkQueue({
        refresh: () => latest.current.refresh(),
        onError: (err) => {
          // The token expired: get a fresh one, so the next click works.
          if (err instanceof ApiError && err.status === 401) void latest.current.renewSession();
          setFailed(true);
        },
        onSaved: async (answer) => {
          // Other screens load again when they are next shown.
          void queryClient.invalidateQueries({ refetchType: 'none' });
          if (!latest.current.usable(answer)) return false;
          await latest.current.apply(answer);
        },
        onDone: (fresh, failedKeys) =>
          setMarks((current) => {
            if (fresh) return new Map();
            // Not loaded (offline): keep what was saved, drop what failed.
            const next = new Map(current);
            for (const key of failedKeys) next.delete(key);
            return next;
          }),
      }),
    [queryClient],
  );

  const mark = useCallback(
    (key: string | readonly string[], done: boolean, send: () => Promise<unknown>) => {
      setFailed(false);
      setMarks((current) => {
        const next = new Map(current);
        for (const k of typeof key === 'string' ? [key] : key) {
          next.delete(k); // re-added last: marks apply in the order chosen
          next.set(k, done);
        }
        return next;
      });
      queue.current ??= createQueue();
      queue.current.add(key, send);
    },
    [createQueue],
  );

  return { marks, failed, mark };
}
