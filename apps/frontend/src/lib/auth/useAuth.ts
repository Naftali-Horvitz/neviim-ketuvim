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

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
}
