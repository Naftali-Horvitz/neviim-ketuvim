import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { SessionContext, type Session } from '../lib/auth/session.ts';
import type { AuthState } from '../lib/auth/useAuth.ts';
import { AppRoutes } from './AppRoutes.tsx';

const noop = () => Promise.resolve();

function render(path: string, auth: AuthState) {
  const session: Session = {
    auth,
    token: auth.status === 'signed-in' ? 'token' : null,
    signIn: noop,
    signOut: noop,
  };
  return renderToString(
    <MemoryRouter initialEntries={[path]}>
      <SessionContext value={session}>
        <AppRoutes />
      </SessionContext>
    </MemoryRouter>,
  );
}

const signedIn = { status: 'signed-in', session: {} } as AuthState;

describe('AppRoutes', () => {
  it('shows the landing page to signed-out visitors', () => {
    const html = render('/', { status: 'signed-out' });
    expect(html).toContain('התחילו עכשיו');
    expect(html).not.toContain('ניווט ראשי');
  });

  it('keeps the catalog open when signed out, and redirects other screens', () => {
    expect(render('/catalog', { status: 'signed-out' })).toContain('קטלוג ספרים');
    expect(render('/stats', { status: 'signed-out' })).not.toContain('סטטיסטיקות');
  });

  it('shows the app with five destinations when signed in, marking the current one', () => {
    const html = render('/today', signedIn);
    for (const label of ['בית', 'היום', 'קטלוג', 'סטטיסטיקות', 'פרופיל']) {
      expect(html).toContain(label);
    }
    expect(html).toMatch(
      /href="\/today"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/today"/,
    );
    expect(html).not.toContain('התחילו עכשיו');
  });

  it('shows a not-found page for unknown paths when signed in', () => {
    expect(render('/nope', signedIn)).toContain('הדף לא נמצא');
  });

  it('shows a loading state while the session is restored', () => {
    expect(render('/', { status: 'loading' })).toContain('טוען');
  });
});
