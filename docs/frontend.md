# Frontend

React 19 + TypeScript + Vite, in `apps/frontend`. Hebrew, RTL, responsive.

## Structure

```text
src/
├── app/            App root, routes (AppRoutes), signed-in shell (AppShell), public layout, nav items
├── components/     Shared UI: Icon, ProgressBar/ProgressRing, PageHeader/BackHeader,
│                   Loading/Error/Empty states, BooksArt, GoogleLogo, components.css
├── features/       Screens, one folder per area: landing (+ sign-in sheet), profile, common
├── lib/api/        REST client (client.ts) and the useApiData hook
├── lib/auth/       Sign-in (supabase-js), SessionProvider + useSession/useToken
├── lib/dates.ts    Hebrew / Gregorian date formatting (Intl, Hebrew calendar)
├── styles/         tokens.css (design tokens, light + dark) + global.css
└── main.tsx        Entry point
```

## Routing and layout

`react-router` (pinned exactly). `App` = `BrowserRouter` › `SessionProvider` › `AppRoutes`.

- **Signed out:** `/` landing page, `/catalog/*` open catalog (inside `PublicLayout`, with a
  "התחברות" button that opens the Google sign-in sheet); anything else redirects to `/`.
- **Signed in:** `AppShell` with five destinations (`app/nav.ts`): בית `/`, היום `/today`,
  קטלוג `/catalog`, סטטיסטיקות `/stats`, פרופיל `/profile`. Mobile: bottom tab bar; desktop
  (≥ 900px): side menu. Unknown paths show a not-found page.
- Screens not built yet render `UpcomingPage` (G8 replaces them).

## Session and data loading

- `SessionProvider` owns the Supabase session; screens read it with `useSession()` and pass
  `useToken()` to authenticated API calls.
- `useApiData(key, load)` returns `{ status: 'loading' | 'error' | 'success', data, error, reload }`.
  Changing `key` reloads; a 401 signs the user out. Screens render `LoadingState`, `ErrorState`
  (with retry) or `EmptyState` from `components/States.tsx` so every screen behaves the same.

## Data access

- All data comes from the backend through `src/lib/api/client.ts` (catalog, search, templates,
  tracks, schedule, marking, today, stats, me). Add new endpoints there. `204` responses return
  `undefined`.
- Responses are unwrapped from `{ data }`; failures throw `ApiError` with `code` and `status`.
  Network failures use code `NETWORK_ERROR`; non-JSON error responses `HTTP_ERROR`.
- Response types come from `@learning-tracker/shared`.
- Calls that need the user pass the access token: `api.getMe(session.access_token)`.
- ESLint forbids importing database libraries (`@supabase/*`, `pg`) or backend code into the
  frontend. The only exception is `src/lib/auth/`, which uses `@supabase/supabase-js` for sign-in
  only ([auth.md](auth.md)).
- The catalog is never hardcoded in the frontend.

## Configuration

`apps/frontend/.env.local` (optional, git-ignored; see `.env.example`):

| Variable                        | Default                 | Description                                           |
| ------------------------------- | ----------------------- | ----------------------------------------------------- |
| `VITE_API_BASE_URL`             | empty → same origin     | Backend URL when deployed on a different domain       |
| `VITE_SUPABASE_URL`             | empty → no sign-in      | Supabase project URL (sign-in only)                   |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | empty → no sign-in      | Publishable key `sb_publishable_…` (public by design) |
| `DEV_API_PROXY_TARGET`          | `http://localhost:3001` | Dev server only: where `/api` is proxied              |

`VITE_*` values are bundled into public JavaScript — never put secrets there (no service-role or
`sb_secret_…` key; the app refuses to start with one).

## Styling

Plain CSS with design tokens (CSS variables) in `src/styles/tokens.css`: light background
`#F8FAFD`, primary blue `#2457D6`, navy daily card, gold for overdue, green for success, red for
errors; font Heebo (Google Fonts); radii, shadows, `--touch-target` (44px). Dark mode follows the
OS preference and can be forced with `<html data-theme="dark">` / `"light"`. Shared component
classes live in `components/components.css` (`card`, `button--primary`, `icon-button`, …); each
feature has its own CSS file. BEM-style class names. `app/App.css` keeps its capitalized name
(Windows file names are case-insensitive).

## Build

`npm run build:frontend` → `apps/frontend/dist` (static files). Served by nginx in Docker, which
also proxies `/api` to the backend.

## Tests

- `lib/api/client.test.ts` — URL building, unwrapping, error mapping, unreachable backend, access
  token only on authenticated calls, PUT/POST/DELETE bodies, 204 responses.
- `lib/dates.test.ts` — Hebrew numerals and dates, Gregorian dates.
- `app/AppRoutes.test.tsx` — routing per session state (loading, signed out, signed in, not
  found), rendered to a string.

See [testing.md](testing.md).
