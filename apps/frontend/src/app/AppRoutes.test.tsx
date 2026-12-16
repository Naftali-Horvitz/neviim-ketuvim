import { QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { createQueryClient } from '../lib/api/queryClient.ts';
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
    renewSession: () => Promise.resolve(false),
  };
  return renderToString(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={createQueryClient()}>
        <SessionContext value={session}>
          <AppRoutes />
        </SessionContext>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

const signedIn = { status: 'signed-in', session: { user: { id: 'user-a' } } } as AuthState;

describe('AppRoutes', () => {
  it('shows the landing page to signed-out visitors', () => {
    const html = render('/', { status: 'signed-out' });
    expect(html).toContain('התחילו עכשיו');
    expect(html).not.toContain('ניווט ראשי');
  });

  it('keeps the catalog open when signed out, and redirects other screens', () => {
    expect(render('/catalog', { status: 'signed-out' })).toContain('קטלוג ספרים');
    for (const path of ['/stats', '/tracks/new', '/settings']) {
      expect(render(path, { status: 'signed-out' })).not.toMatch(/סטטיסטיקות|בנייה עצמית|הגדרות/);
    }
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

  it('opens the new-track and settings screens when signed in', () => {
    expect(render('/tracks/new', signedIn)).toContain('בנייה עצמית');
    expect(render('/settings', signedIn)).toContain('תאריך לועזי');
  });

  it('shows a not-found page for unknown paths when signed in', () => {
    expect(render('/nope', signedIn)).toContain('הדף לא נמצא');
  });

  it('shows a loading state while the session is restored', () => {
    expect(render('/', { status: 'loading' })).toContain('טוען');
  });
});
