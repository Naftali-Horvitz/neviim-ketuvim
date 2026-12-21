import { useEffect, useMemo, type ReactNode } from 'react';
import { queryClient } from '../api/queryClient.ts';
import { clearSavedCache } from '../api/savedCache.ts';
import { SessionContext, type Session } from './session.ts';
import { renewSession, signInWithGoogle, signOut, useAuth } from './useAuth.ts';

/** Makes the sign-in state available to the whole app (see useSession). */
export function SessionProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const token = auth.status === 'signed-in' ? auth.session.access_token : null;
  const signedOut = auth.status === 'signed-out';
  const user = auth.status === 'signed-in' ? auth.session.user.id : null;

  // Nothing loaded for a user stays in memory, or on the device, after they sign out.
  useEffect(() => {
    if (!signedOut) return;
    queryClient.removeQueries();
    clearSavedCache();
  }, [signedOut]);
  // Another account signed in: only its own data is kept.
  useEffect(() => {
    if (user) queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== user });
  }, [user]);
  const value = useMemo<Session>(
    () => ({ auth, token, signIn: signInWithGoogle, signOut, renewSession }),
    [auth, token],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}
