import { useMemo, type ReactNode } from 'react';
import { SessionContext, type Session } from './session.ts';
import { renewSession, signInWithGoogle, signOut, useAuth } from './useAuth.ts';

/** Makes the sign-in state available to the whole app (see useSession). */
export function SessionProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const token = auth.status === 'signed-in' ? auth.session.access_token : null;
  const value = useMemo<Session>(
    () => ({ auth, token, signIn: signInWithGoogle, signOut, renewSession }),
    [auth, token],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}
