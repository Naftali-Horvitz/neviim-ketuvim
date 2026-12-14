import { useCallback, useState } from 'react';
import { useSession } from '../auth/session.ts';
import { ApiError } from './client.ts';

/**
 * Runs a change (marking, saving, deleting) and tracks it: `busy` while it runs, `failed` after
 * an error. `run` resolves to true when the change succeeded.
 */
export function useAction() {
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<boolean> => {
      setBusy(true);
      setFailed(false);
      try {
        await action();
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) void signOut();
        setFailed(true);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [signOut],
  );

  return { busy, failed, run };
}
