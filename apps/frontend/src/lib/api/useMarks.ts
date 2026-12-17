import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/session.ts';
import { ApiError } from './client.ts';

type MarkQueueOptions = {
  /** Loads the screen again; resolves to true when it got fresh data. */
  refresh: () => Promise<boolean>;
  /** A change failed. */
  onError: (err: unknown) => void;
  /** At least one change was saved. */
  onSaved: () => void;
  /**
   * Everything was sent and the screen loaded again, with no click since: the marks can go. When
   * the screen did not load (`fresh` false), only the marks in `failed` go.
   */
  onDone: (fresh: boolean, failed: ReadonlySet<string>) => void;
};

/**
 * Sends changes one at a time, in the order chosen, so quick clicks are never lost and a second
 * click on the same row (undo) is sent after the first. A change still waiting to be sent is
 * replaced by a newer one for the same key.
 */
export function createMarkQueue({ refresh, onError, onSaved, onDone }: MarkQueueOptions) {
  const queue: { key: string; send: () => Promise<unknown> }[] = [];
  let running = false;
  /** Counts the clicks, to know whether one came while the screen was loading again. */
  let clicks = 0;
  /** Keys whose last change failed, since the marks were last dropped. */
  let failed = new Set<string>();

  async function drain() {
    running = true;
    let saved = false;
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      try {
        await entry.send();
        saved = true;
        failed.delete(entry.key);
      } catch (err) {
        failed.add(entry.key);
        onError(err);
      }
    }
    running = false;
    if (saved) onSaved();
    const at = clicks;
    const fresh = await refresh();
    // A newer click: its own round loads again and drops the marks.
    if (clicks !== at) return;
    const failedNow = failed;
    failed = new Set();
    onDone(fresh, failedNow);
  }

  return {
    add(key: string, send: () => Promise<unknown>) {
      clicks += 1;
      const waiting = queue.find((e) => e.key === key);
      if (waiting) waiting.send = send;
      else queue.push({ key, send });
      if (!running) void drain();
    },
  };
}

/**
 * Marks (learned / not learned) shown at once, before the server confirms them.
 *
 * `marks` holds what the user chose, by key (see lib/marks.ts), in the order chosen; the screen
 * shows the loaded data with these applied. The changes are sent through `createMarkQueue`. Once
 * the screen loaded again the marks are dropped, since the data shows them now. A mark that failed
 * is dropped as well, so the row returns to what the server has, and `failed` is set.
 */
export function useMarks(refresh: () => Promise<boolean>) {
  const { renewSession } = useSession();
  const queryClient = useQueryClient();
  const [marks, setMarks] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [failed, setFailed] = useState(false);
  const latest = useRef({ refresh, renewSession });
  useEffect(() => {
    latest.current = { refresh, renewSession };
  }, [refresh, renewSession]);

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
        // Other screens load again when they are next shown.
        onSaved: () => void queryClient.invalidateQueries({ refetchType: 'none' }),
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
    (key: string, done: boolean, send: () => Promise<unknown>) => {
      setFailed(false);
      setMarks((current) => {
        const next = new Map(current);
        next.delete(key); // re-added last: marks apply in the order chosen
        return next.set(key, done);
      });
      queue.current ??= createQueue();
      queue.current.add(key, send);
    },
    [createQueue],
  );

  return { marks, failed, mark };
}
