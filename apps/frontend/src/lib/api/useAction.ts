import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useSession } from '../auth/session.ts';
import { ApiError } from './client.ts';

/**
 * Runs a change (marking, saving, deleting) and tracks it: `busy` while it runs, `failed` after
 * an error, and `conflict` when the server refused because of the data as it is now (409). `run` resolves to true when the change succeeded.
 */
export function useAction() {
  const { renewSession } = useSession();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        await action();
        // Anything loaded before may have changed: other screens load again when they are next
        // shown. The current screen reloads itself (most screens call `reload` after a change).
        void queryClient.invalidateQueries({ refetchType: 'none' });
        return true;
      } catch (err) {
        // The token expired: get a fresh one, so trying again works. Not retried here, since
        // `action` still holds the old token.
        if (err instanceof ApiError && err.status === 401) void renewSession();
        setError(err);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [renewSession, queryClient],
  );

  return {
    busy,
    failed: error !== null,
    conflict: error instanceof ApiError && error.status === 409,
    run,
  };
}
