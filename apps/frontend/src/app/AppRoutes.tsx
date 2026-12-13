import { Navigate, Route, Routes } from 'react-router';
import { LoadingState } from '../components/States.tsx';
import { NotFoundPage } from '../features/common/NotFoundPage.tsx';
import { UpcomingPage } from '../features/common/UpcomingPage.tsx';
import { LandingPage } from '../features/landing/LandingPage.tsx';
import { ProfilePage } from '../features/profile/ProfilePage.tsx';
import { useSession } from '../lib/auth/session.ts';
import { AppShell } from './AppShell.tsx';
import { PublicLayout } from './PublicLayout.tsx';

/**
 * Signed out: the landing page and the open catalog. Signed in: the app with its navigation.
 * Screens for signed-in users are not reachable when signed out (they redirect to the landing page).
 */
export function AppRoutes() {
  const { auth } = useSession();

  if (auth.status === 'loading') {
    return (
      <main className="public__main">
        <LoadingState />
      </main>
    );
  }

  if (auth.status !== 'signed-in') {
    return (
      <Routes>
        <Route index element={<LandingPage />} />
        <Route element={<PublicLayout />}>
          <Route path="catalog/*" element={<UpcomingPage title="קטלוג ספרים" icon="book" />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<UpcomingPage title="בית" icon="home" />} />
        <Route path="today" element={<UpcomingPage title="היום" icon="today" />} />
        <Route path="catalog/*" element={<UpcomingPage title="קטלוג ספרים" icon="book" />} />
        <Route path="stats" element={<UpcomingPage title="סטטיסטיקות" icon="stats" />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
