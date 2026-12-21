# Hosting

Phase H1 of [daily-learning-and-reading.md](design/daily-learning-and-reading.md): a public HTTPS address
for the app. **Render** was chosen, starting with the free backend. **Status: deployed on 14 December 2026**;
signing in on a real phone is still to be checked.

## How it is deployed

[render.yaml](../render.yaml) (a Render Blueprint) describes two services, built from `main`:

| Service             | What                                                  | Address                                  |
| ------------------- | ----------------------------------------------------- | ---------------------------------------- |
| `maakav-limudi`     | Static site: `apps/frontend/dist`                     | `https://maakav-limudi.onrender.com`     |
| `maakav-limudi-api` | Node backend in Frankfurt, health check `/api/health` | `https://maakav-limudi-api.onrender.com` |

- **The browser calls the backend directly**, at the address in `VITE_API_BASE_URL`, allowed by the backend's
  `CORS_ORIGINS` and the site's Content-Security-Policy (`connect-src`). Forwarding through the site (a Render
  rewrite) added about 0.3 s to every request ([performance-audit.md](performance-audit.md), P04). The site
  still forwards `/api/*` to the backend, for pages opened before the change and for checks by hand; every
  other unknown path gets `index.html`. The order of the rules matters.
- **Security headers**, with a Content-Security-Policy that allows only this site, the backend, Supabase
  (sign-in) and Google Fonts. A new outside source in the frontend must be added there.
- **A push to `main` deploys.** Only the service whose files changed is rebuilt.
- **The database is never changed by a deployment.** When a version has new migrations, run
  `npm run db:setup` before pushing it.
- **Free backend:** sleeps after 15 minutes without requests. The first screen then waits about a minute.

- **`render.yaml` is not synchronized automatically.** The services were created from it through the Render API,
  not as a Blueprint. A change in that file must also be made in the Render Dashboard (or through the API).
- **`package-lock.json` must be complete for Linux.** If the build fails with "Missing: … from lock file", run
  `npx npm@latest install --package-lock-only` and commit the result.

### Setup from scratch

1. Run `npm run db:setup`, so the database matches the code.
2. Render Dashboard → New → Blueprint → connect this GitHub repository, branch `main`.
3. Enter the values Render asks for. They are never written in the repository:

   | Service             | Variable                        | Value                                                              |
   | ------------------- | ------------------------------- | ------------------------------------------------------------------ |
   | `maakav-limudi-api` | `DATABASE_URL`                  | **Secret.** Supabase → Connect → Session pooler (not Direct: IPv6) |
   | `maakav-limudi-api` | `SUPABASE_URL`                  | `https://<project-ref>.supabase.co`                                |
   | `maakav-limudi`     | `VITE_SUPABASE_URL`             | The same URL                                                       |
   | `maakav-limudi`     | `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` only, never a secret key                        |

4. Check the two addresses. If a name was taken, Render adds a suffix: update the rewrite destination,
   `VITE_API_BASE_URL`, the `connect-src` of the Content-Security-Policy and `CORS_ORIGINS` in `render.yaml`.
5. Supabase → Authentication → URL Configuration: set the site address as the Site URL, and have both it and
   `http://localhost:5173` under Redirect URLs.
6. Google Cloud → OAuth consent screen: while its status is "Testing", only the listed test users can sign in.

### Checks after a deployment

- `https://maakav-limudi.onrender.com/api/health` answers `"database":"ok"`.
- Opening `/today` directly works, and so does signing in with Google.
- On a phone: install (iPhone: Share → Add to Home Screen; Android: browser menu → Install), open, sign in.

## What the app needs

| Part     | Need                                                                                            |
| -------- | ----------------------------------------------------------------------------------------------- |
| Frontend | Static files over HTTPS                                                                         |
| Backend  | One small Node 24 server that is always on, near the Supabase project's region                  |
| Database | Stays in Supabase                                                                               |
| Reminder | A call every few minutes (a timer in the backend, or Supabase Cron)                             |
| Domain   | A permanent one **before H2**: home-screen installs and push subscriptions belong to an address |

## Options

Prices from the official pages on 14 December 2026, in US dollars unless noted, before VAT.

| Option                 | Monthly                 | In favor                                                          | Against                                                             |
| ---------------------- | ----------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------- |
| **Render** (Frankfurt) | $7 backend, $0 frontend | Deploys from GitHub; HTTPS and 2 domains included; simple screens | 5 GB traffic included, then $0.15 per GB                            |
| Render, free backend   | $0                      | Good for a trial                                                  | Sleeps after 15 minutes, about a minute to wake; not for production |
| Railway                | $5 and up               | Simple; $5 of usage included                                      | Price follows usage ($10 per GB of RAM, $20 per vCPU)               |
| Fly.io                 | about $4 (512 MB)       | Cheap                                                             | Operated from the command line; Frankfurt costs a little more       |
| Own server (Hetzner)   | from €5.49              | Full control                                                      | We maintain security updates, HTTPS and recovery ourselves          |

Not priced: Google Cloud Run (the tier of its nearby regions was unclear) and Vercel (the backend would
have to be adapted, and commercial use of its free plan was not confirmed).

## Supabase

| Plan | Monthly  | Matters here                                                 |
| ---- | -------- | ------------------------------------------------------------ |
| Free | $0       | 500 MB; paused after a week without activity; **no backups** |
| Pro  | from $25 | 8 GB; never paused; a daily backup, kept for 7 days          |

## Plan

1. Render with the free backend: check sign-in and the app on a phone (now).
2. Choose a domain and move the backend to the $7 plan before the reminder (H2).
3. Move Supabase to Pro before other people rely on the app, because of the backups. Until then, a manual
   backup.

At first the site forwarded `/api` to the backend with a Render rewrite rule, so the browser saw one address.
It cost about 0.3 s per request, so since December 2026 the browser calls the backend directly
(`VITE_API_BASE_URL`, `CORS_ORIGINS`). To go back, empty `VITE_API_BASE_URL` and rebuild the site.

## Sources

- Render: [pricing](https://render.com/pricing), [free services](https://render.com/docs/free),
  [regions](https://render.com/docs/regions), [rewrites](https://render.com/docs/redirects-rewrites)
- [Railway plans](https://docs.railway.com/reference/pricing/plans)
- [Fly.io pricing](https://fly.io/docs/about/pricing/)
- [Hetzner Cloud](https://www.hetzner.com/cloud/)
- [Supabase pricing](https://supabase.com/pricing)
