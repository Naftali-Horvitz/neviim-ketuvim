# Authentication

Sign-in with **Google only**, through Supabase Auth (phase G3). Design decisions D1 and D7 in
[design/generic-learning-tracker.md](design/generic-learning-tracker.md#decisions-log).

## Flow

```text
Browser ──(1) "התחברות עם Google"──► Supabase Auth ──► Google ──► back to the app, signed in
   │  auth-js keeps the session (access token + refresh token) in the browser
   │
   └─(2) GET /api/me   Authorization: Bearer <access token> ──► Backend
                                                                  │ (3) verify token (JWKS)
                                                                  │ (4) withUser: run SQL as the user
                                                                  ▼
                                                           PostgreSQL + RLS
```

1. The frontend uses the Supabase auth client (`@supabase/auth-js`, the sign-in part of supabase-js)
   **only** to sign in and keep the session (`src/lib/auth/`; ESLint forbids it anywhere else).
   PKCE flow, publishable key. It is set up the way supabase-js sets it up (address
   `<VITE_SUPABASE_URL>/auth/v1`, storage key `sb-<project>-auth-token`), so sessions saved before
   the switch from supabase-js stay valid. The rest of supabase-js (database, storage, realtime) is
   not loaded: the app never uses it, and it was about a fifth of the JavaScript.
2. Every call that needs the user sends the access token to **our** backend. All data still comes
   from the backend API.
3. The backend verifies the token (`src/auth/verifyToken.ts`, library `jose`).
4. Queries on user data run through `withUser` (`src/auth/withUser.ts`), so RLS applies.

## Token verification (backend)

The project signs access tokens with an asymmetric key (ES256). The backend fetches the public
keys from `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`, caches them for 10 minutes and refetches
on an unknown key id (key rotation). A token is accepted only if:

- the signature is valid (ES256/RS256 only — symmetric `HS256` and unsigned tokens are rejected);
- `iss` is `${SUPABASE_URL}/auth/v1`, `aud` is `authenticated`, and it has not expired;
- `sub` is a UUID, `role` is `authenticated` and the user is not anonymous.

Otherwise the response is `401 UNAUTHORIZED`. When the keys cannot be fetched or read (timeout,
refused connection, an error answer, a broken key set) the response is `503 SERVICE_UNAVAILABLE`:
a problem on our side must not look like a bad token, because the app treats 401 as "session
ended". A token with an unknown key id is still a 401.

**Signed out means signed out** (`src/auth/sessionCheck.ts`). An access token stays valid until it
expires (up to an hour), also after the user signed out. Signing out deletes the sign-in session
(`auth.sessions`), so the API also checks that the token's `session_id` still exists for its user;
a token of an ended session gets `401` ("The session has ended"). A session found is remembered for
a minute, so a signed-in user costs one small query a minute, and a token stops working at most a
minute after sign-out. If the database user cannot read `auth.sessions` (plain PostgreSQL without
Supabase Auth), the check is off and a warning is logged at the first request.
`requireAuth` (`src/auth/requireAuth.ts`) is added per route; it also sets
`Cache-Control: private, no-store`. Request bodies are parsed only after authentication.

## Running queries as the user: `withUser`

The backend connects with a privileged role that **bypasses RLS**. `withUser(db, user, fn)` runs
`fn` in a transaction that starts with:

```sql
select set_config('request.jwt.claims', '<verified claims>', true),
       set_config('role', 'authenticated', true);
```

— the same mechanism Supabase's Data API uses. `auth.uid()` returns the user id, RLS policies
apply, and both settings end with the transaction (also after an error). Authorization is enforced
twice: in the services and by RLS. **Every query on user data must go through `withUser`** (or
`readAsUser`).

The start of the transaction and these settings go to the database together, as one simple query
(the values escaped by the driver), so they cost one round trip. `readAsUser(db, user, fn)` is the
same for requests that only read: the transaction is `read only` (PostgreSQL rejects any write), and
the answer is sent without waiting for the commit. A read costs two round trips (start, query) and
a change three or more, instead of four and five before.

## Profiles

`public.profiles` (see [database.md](database.md#profiles)) is created by a trigger when a user
signs up, with the Google account name. Users read and rename only their own profile
(`GET` / `PATCH /api/me`, see [api.md](api.md#get-apime)). User metadata is user-editable, so it is
used only for the display name — never for authorization.

## Setup (once per Supabase project)

1. **Google Cloud Console** → APIs & Services → Credentials → Create credentials → OAuth client ID
   → _Web application_.
   - Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
   - (If asked, configure the OAuth consent screen first: app name, support e-mail.)
2. **Supabase Dashboard** → Authentication → Sign In / Providers → **Google** → enable, paste the
   Client ID and Client Secret. The secret stays in Supabase; it is never in this repository.
3. **Supabase Dashboard** → Authentication → URL Configuration:
   - Site URL: the public address (until there is one, `http://localhost:5173`).
   - Redirect URLs: the public address and `http://localhost:5173`. See [hosting.md](hosting.md).
4. `apps/backend/.env`: `SUPABASE_URL=https://<project-ref>.supabase.co`.
5. `apps/frontend/.env.local`: `VITE_SUPABASE_URL` (same URL) and `VITE_SUPABASE_PUBLISHABLE_KEY`
   (Project Settings → API Keys → publishable key, `sb_publishable_…`).
6. `npm run db:setup` (creates `profiles`), then `npm run dev`.

Without the `VITE_SUPABASE_*` variables the app runs without sign-in and says so on the page.

## Session in the app (frontend)

- **Sign-in.** "המשך עם Google" (`SignInSheet.tsx`) shows at once that it is going ("מעבירים
  ל־Google…" with a spinner, button disabled), because the browser needs a second or two to
  reach Google through Supabase. If the user comes back with Back, the button is usable again.
  Back from Google, the app shows a loading state until Supabase has exchanged the code.
- **Expired token (401).** Usually an access token that expired while the app was open (e.g.
  overnight). `useApiData` asks Supabase for a fresh token (`renewSession`, one request at a time
  for the whole app) and loads once more. A second 401 in a row signs this device out. When
  Supabase rejects the refresh token it removes the session itself and the app shows sign-in;
  when it cannot be reached the session is kept and the screen shows its error. `useAction` only
  renews (the change is not repeated; trying again uses the new token).
- **Sign-out** (`signOut`, profile screen) signs out **this device only** (`scope: 'local'`).
  Supabase removes the session from the device before it calls the server, so it works offline
  and when the auth server fails. Other devices stay signed in. The data kept on the device for quick opening
  (`savedCache.ts`) is removed as well. The sign-out button is shown even while the profile is
  loading or failed to load, so one can sign out when the API is down.
- **Another account in another tab.** The signed-in routes are keyed by the user id
  (`AppRoutes.tsx`), so when the user changes every screen starts over and nothing loaded for the
  previous user stays on screen.

## Security notes

- The publishable key is public by design. A **secret** key (`sb_secret_…`, service role) must
  never be in the frontend; the app refuses to start if one is put in
  `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Deleting a user, or signing out, ends their sessions; their access tokens stop working within a
  minute (the session check above).
- Anonymous sign-ins are rejected even if they are enabled in the project.

## Tests

- `auth.test.ts` — token verification (valid, expired, foreign key, wrong issuer/audience/role,
  anonymous, non-UUID subject, HS256, unsigned, garbage; 503 when the keys cannot be fetched,
  401 for an unknown key id) and `withUser` (role, `auth.uid()`, RLS,
  no catalog writes, settings reset after errors, rollback).
- `sessionCheck.test.ts` — tokens of an ended session, another user's session or no session are
  rejected; one query a minute per session; skipped without `auth.sessions`; 503 when the database
  is down.
- `me.api.test.ts` — `/api/me` over HTTP: 200, 401 cases, 404, validation (400), 413, no caching.
- `profiles.db.test.ts` — trigger and RLS of `profiles`.

Tokens are signed in the tests with a locally generated ES256 key (`test/helpers/auth.ts`); no
Supabase project is needed. The real Google sign-in is verified manually.
