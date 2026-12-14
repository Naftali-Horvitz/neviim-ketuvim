# Hosting

Phase H1 of [daily-learning-and-reading.md](design/daily-learning-and-reading.md): a public HTTPS address
for the app. **Status: comparison ready, no option chosen yet. Nothing is deployed.**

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

## Recommendation

1. Set up on Render with the free backend, and check sign-in and the app on a phone.
2. Choose a domain and move the backend to the $7 plan before the reminder (H2).
3. Move Supabase to Pro before other people rely on the app, because of the backups. Until then, a manual
   backup.

The frontend forwards `/api` to the backend with a Render rewrite rule, so the browser sees one address. If
that does not work as expected, `VITE_API_BASE_URL` and `CORS_ORIGINS` already support two addresses.

## Sources

- Render: [pricing](https://render.com/pricing), [free services](https://render.com/docs/free),
  [regions](https://render.com/docs/regions), [rewrites](https://render.com/docs/redirects-rewrites)
- [Railway plans](https://docs.railway.com/reference/pricing/plans)
- [Fly.io pricing](https://fly.io/docs/about/pricing/)
- [Hetzner Cloud](https://www.hetzner.com/cloud/)
- [Supabase pricing](https://supabase.com/pricing)
