import type { Profile } from '@learning-tracker/shared';
import { useEffect, useState } from 'react';
import { api } from '../lib/api/client.ts';
import { signInWithGoogle, signOut, useAuth } from '../lib/auth/useAuth.ts';

type ProfileState =
  | { kind: 'ready'; userId: string; profile: Profile }
  | { kind: 'error'; userId: string; detail: string };

/** Sign in with Google / signed-in user's name and sign-out. */
export function AuthPanel() {
  const auth = useAuth();
  const [loaded, setLoaded] = useState<ProfileState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const session = auth.status === 'signed-in' ? auth.session : null;
  const userId = session?.user.id;
  const token = session?.access_token;
  // A profile loaded for another user (before sign-out / switch) counts as loading.
  const profile = loaded && loaded.userId === userId ? loaded : null;

  useEffect(() => {
    if (!userId || !token) return;
    let active = true;
    api
      .getMe(token)
      .then((p) => active && setLoaded({ kind: 'ready', userId, profile: p }))
      .catch(
        (err: unknown) =>
          active &&
          setLoaded({
            kind: 'error',
            userId,
            detail: err instanceof Error ? err.message : String(err),
          }),
      );
    return () => {
      active = false;
    };
    // Reload only when the user changes, not on every token refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const run = (action: () => Promise<void>) => {
    setError(null);
    action().catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  };

  switch (auth.status) {
    case 'disabled':
      return (
        <p className="auth auth--muted">
          ההתחברות אינה מוגדרת (חסרים <code>VITE_SUPABASE_*</code> בקובץ{' '}
          <code>apps/frontend/.env.local</code>).
        </p>
      );
    case 'loading':
      return <p className="auth auth--muted">טוען…</p>;
    case 'signed-out':
      return (
        <div className="auth">
          <button type="button" className="auth__button" onClick={() => run(signInWithGoogle)}>
            התחברות עם Google
          </button>
          {error && <p className="auth__error">{error}</p>}
        </div>
      );
    case 'signed-in':
      return (
        <div className="auth">
          <span className="auth__name">
            {!profile && 'טוען פרופיל…'}
            {profile?.kind === 'ready' && `שלום, ${profile.profile.displayName}`}
            {profile?.kind === 'error' && (
              <span className="auth__error">לא ניתן לטעון את הפרופיל: {profile.detail}</span>
            )}
          </span>
          <button
            type="button"
            className="auth__button auth__button--secondary"
            onClick={() => run(signOut)}
          >
            התנתקות
          </button>
          {error && <p className="auth__error">{error}</p>}
        </div>
      );
  }
}
