import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { supabase } from './supabase.ts';

export type AuthState =
  | { status: 'disabled' }
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; session: Session };

/** The current sign-in state; updates on sign-in, sign-out and token refresh. */
export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>(
    supabase ? { status: 'loading' } : { status: 'disabled' },
  );

  useEffect(() => {
    if (!supabase) return;
    // Fires INITIAL_SESSION first, then every change (including token refresh).
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState(session ? { status: 'signed-in', session } : { status: 'signed-out' });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return state;
}

/** Redirects to Google; Supabase brings the user back to this page signed in. */
export async function signInWithGoogle(): Promise<void> {
  if (!supabase) throw new Error('Sign-in is not configured');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
  if (error) throw error;
}

/**
 * Signs out this device only. Supabase removes the session from the device before it tells the
 * server, so signing out works offline too. Other devices stay signed in.
 */
export async function signOut(): Promise<void> {
  await supabase?.auth.signOut({ scope: 'local' });
}

let renewing: Promise<boolean> | null = null;

/**
 * After the API answered 401: gets a fresh access token (one request at a time for the whole app).
 * Resolves to true when a new session is in place, so the caller may try again. When Supabase
 * rejects the refresh, it removes the session from this device itself (the app shows sign-in);
 * when it cannot be reached, the session is kept and this resolves to false.
 */
export function renewSession(): Promise<boolean> {
  if (!supabase) return Promise.resolve(false);
  const auth = supabase.auth;
  renewing ??= auth
    .refreshSession()
    .then(({ data, error }) => !error && data.session !== null)
    .catch(() => false)
    .finally(() => {
      renewing = null;
    });
  return renewing;
}
