import { GoTrueClient } from '@supabase/auth-js';

/*
 * Supabase is used ONLY for sign-in (Google). All data comes from our backend API,
 * which receives the access token. The publishable key is public by design;
 * a secret key must never reach the browser.
 *
 * Only the auth client is loaded (not all of supabase-js, whose database, storage and realtime
 * clients the app never uses). It is set up the way supabase-js sets it up, with the same
 * storage key, so sessions saved on a device stay valid.
 */
const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

if (key?.startsWith('sb_secret_')) {
  throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Use the publishable key.');
}

function createAuth(url: string, key: string): GoTrueClient {
  const base = new URL(url.endsWith('/') ? url : `${url}/`);
  return new GoTrueClient({
    url: new URL('auth/v1', base).href,
    headers: { Authorization: `Bearer ${key}`, apikey: key },
    storageKey: `sb-${base.hostname.split('.')[0]}-auth-token`,
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  });
}

/** null when sign-in is not configured (no VITE_SUPABASE_* variables). */
export const supabase: { auth: GoTrueClient } | null =
  url && key ? { auth: createAuth(url, key) } : null;
