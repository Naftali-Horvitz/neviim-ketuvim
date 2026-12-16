import { createContext, useContext } from 'react';
import type { AuthState } from './useAuth.ts';

export type Session = {
  auth: AuthState;
  /** Access token of the signed-in user, or null. */
  token: string | null;
  signIn: () => Promise<void>;
  /** Signs out this device only. */
  signOut: () => Promise<void>;
  /** After a 401: gets a fresh token; true when the caller may try again. */
  renewSession: () => Promise<boolean>;
};

export const SessionContext = createContext<Session | null>(null);

/** The sign-in state and actions; must be used inside <SessionProvider>. */
export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside <SessionProvider>');
  return session;
}

/** The access token of the signed-in user; for pages that are shown only when signed in. */
export function useToken(): string {
  const { token } = useSession();
  if (!token) throw new Error('useToken requires a signed-in user');
  return token;
}
