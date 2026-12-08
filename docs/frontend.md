# Frontend

React 19 + TypeScript + Vite, in `apps/frontend`. Hebrew, RTL, responsive.

## Structure

```text
src/
├── app/            App root, AuthPanel (sign-in / name / sign-out), BackendStatus (temporary)
├── lib/api/        REST client for our backend — the frontend's only data source
├── lib/auth/       Sign-in only: supabase-js client, useAuth, signInWithGoogle, signOut
├── components/     Shared UI components (future)
├── features/       Feature modules (future)
├── styles/         tokens.css (design tokens) + global.css
└── main.tsx        Entry point
```

## Data access

- All data comes from the backend through `src/lib/api/client.ts` (`api.getHealth()`,
  `api.getCatalogStats()`, …). Add new endpoints there.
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

Plain CSS with design tokens (CSS variables) in `src/styles/tokens.css`. Dark mode follows the OS
preference and can be forced with `<html data-theme="dark">` / `"light"`. BEM-style class names
(`app__title`, `backend-status--ok`).

## Build

`npm run build:frontend` → `apps/frontend/dist` (static files). Served by nginx in Docker, which
also proxies `/api` to the backend.

## Tests

`src/lib/api/client.test.ts` — URL building, unwrapping, error mapping, unreachable backend,
degraded health, access token only on authenticated calls, PATCH body. See [testing.md](testing.md).
