import { Navigate, Route, Routes } from 'react-router';
import { LoadingState } from '../components/States.tsx';
import { MyBookPage } from '../features/books/MyBookPage.tsx';
import { NewBookPage } from '../features/books/NewBookPage.tsx';
import { CatalogPage } from '../features/catalog/CatalogPage.tsx';
import { UnitPage } from '../features/catalog/UnitPage.tsx';
import { NotFoundPage } from '../features/common/NotFoundPage.tsx';
import { HomePage } from '../features/home/HomePage.tsx';
import { LandingPage } from '../features/landing/LandingPage.tsx';
import { ProfilePage } from '../features/profile/ProfilePage.tsx';
import { SettingsPage } from '../features/settings/SettingsPage.tsx';
import { StatsPage } from '../features/stats/StatsPage.tsx';
import { TodayPage } from '../features/today/TodayPage.tsx';
import { BuildTrackPage } from '../features/tracks/BuildTrackPage.tsx';
import { EditContentPage } from '../features/tracks/EditContentPage.tsx';
import { NewTrackPage } from '../features/tracks/NewTrackPage.tsx';
import { ReaderPage } from '../features/reading/ReaderPage.tsx';
import { StartTemplatePage } from '../features/tracks/StartTemplatePage.tsx';
import { TrackPage } from '../features/tracks/TrackPage.tsx';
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
          <Route path="catalog" element={<CatalogPage />} />
          <Route path="catalog/:unitId" element={<UnitPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  // Keyed by the user: when another account signs in (e.g. in another tab), every screen starts
  // over, so nothing loaded for the previous user is shown or kept.
  return (
    <Routes key={auth.session.user.id}>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="today" element={<TodayPage />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="catalog/:unitId" element={<UnitPage />} />
        <Route path="catalog/:unitId/read" element={<UnitPage reading />} />
        <Route path="read/:unitId" element={<ReaderPage />} />
        <Route path="catalog/my-books/new" element={<NewBookPage />} />
        <Route path="catalog/my-books/:bookId" element={<MyBookPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="tracks/new" element={<NewTrackPage />} />
        <Route path="tracks/new/template/:templateKey" element={<StartTemplatePage />} />
        <Route path="tracks/new/build" element={<BuildTrackPage />} />
        <Route path="tracks/:trackId" element={<TrackPage />} />
        <Route path="tracks/:trackId/edit" element={<EditContentPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
