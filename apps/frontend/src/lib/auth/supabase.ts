import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/*
 * Supabase is used ONLY for sign-in (Google). All data comes from our backend API,
 * which receives the access token. The publishable key is public by design;
 * a secret key must never reach the browser.
 */
const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

if (key?.startsWith('sb_secret_')) {
  throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Use the publishable key.');
}

/** null when sign-in is not configured (no VITE_SUPABASE_* variables). */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true },
      })
    : null;
