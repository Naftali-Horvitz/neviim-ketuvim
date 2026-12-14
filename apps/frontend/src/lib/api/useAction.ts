import { useCallback, useState } from 'react';
import { useSession } from '../auth/session.ts';
import { ApiError } from './client.ts';

/**
 * Runs a change (marking, saving, deleting) and tracks it: `busy` while it runs, `failed` after
 * an error, and `conflict` when the server refused because of the data as it is now (409). `run` resolves to true when the change succeeded.
 */
export function useAction() {
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        await action();
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) void signOut();
        setError(err);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [signOut],
  );

  return {
    busy,
    failed: error !== null,
    conflict: error instanceof ApiError && error.status === 409,
    run,
  };
}
