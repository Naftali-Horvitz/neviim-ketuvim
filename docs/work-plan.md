# Work plan: user experience (December 2026)

What the owner noticed while using the live app on 22 December 2026, and how it is handled. Each task is
one branch; its status is kept here.

The goal: in everyday use, every tab (Home, Today, Catalog, Stats) and every mark appears **at once**. A
loading state is shown only when something really has to wait (a cold server, a slow network, the first
visit).

| #   | Task                                                | Status |
| --- | --------------------------------------------------- | ------ |
| U1  | Tabs open at once (Today, Catalog, Stats)           | done   |
| U2  | Marking and unmarking feel instant, totals included | done   |
| U3  | Mark or unmark several days together                | done   |
| U4  | Deleting a track is easy to find                    | done   |

## U1. Tabs open at once

What was seen: opening Today, Catalog or Stats shows a moment of loading.

- After sign-in, when the app is idle, load in the background what the tabs show (today, tracks, stats,
  the calendar month, the catalog collections), into the same memory the screens use. A tab then opens
  with data already there and refreshes it in the background.
- Stats: its three requests run one after another (tracks → stats → calendar). Show the totals and the
  calendar without waiting for the list of tracks, so they load together.
- Measure every tab: the first visit after opening the app, and a later one.

Done: the tabs are loaded a second after sign-in (`tabData.ts`), Stats loads its parts together, and the
catalog's "my books" and templates are loaded with it. Measured in Chrome against the local test server
with network latency, opening each tab after Home: before, Stats about 0.6 s and Catalog about 0.5 s with a
loading state (Today was already at once); after, every tab 30–47 ms without a loading state, also with
a phone-like slow CPU and network.

## U2. Marking and unmarking feel instant

What was seen: marking feels slow and unmarking takes about two seconds.

- The ✓ already changes at once; the totals (percent, days behind, "done n of m") wait for the server,
  which on the free plan can take seconds. Compute them at once from the marks, as the ✓ is, and keep the
  server's answer as the final word.
- Check on a phone-like setup (slow CPU, network latency) that nothing else waits: rendering, the
  saved memory on the device, the preflight request before the first change of a day.

Done. Measured with a phone-like setup (4× slower CPU, network latency): on a track's board the ✓
changed at once but the tiles (percent, days behind) waited for the server, 350–380 ms locally and
seconds on the free server; that was the "two seconds" seen. Now the tiles follow the marks at once
(`withMarkedTotals`), 27–55 ms after the click for marking and unmarking. Today was already at once.
Nothing else waited: rendering, the saved memory and the preflight do not delay the screen.

## U3. Mark or unmark several days together

What was seen: there is no way to mark (or unmark) several days at once.

- On a track's board: a "select" mode, choosing days, then "mark selected" / "unmark selected".
- The server gets one request for all the chosen days (one transaction), not one per day.

Done. "בחירת כמה ימים" on a track's board turns the ✓ of every day into a box to choose it, with
"בחירת כל הימים המוצגים" (e.g. all the days to catch up). A bar at the bottom marks or unmarks the
chosen days. It goes through the same marks as a single day: the board and the tiles change at once,
and one request (`PUT /api/tracks/:trackId/days`) sends all the days; its answer (`DaysChange`) goes
into the board without loading it again. Checked in a browser: 17 days marked and unmarked, one
request each time, and the board after a reload shows the same.

## U4. Deleting a track is easy to find

What was seen: it took a while to find how to delete a track (it is in the ⋯ menu of the track screen).

- Make the track's actions visible: a labeled "track options" button, and the actions (edit, rename,
  restart, delete) also at the bottom of the track screen.

Done. The ⋯ button of the track screen is now "אפשרויות" with a label, and a "ניהול המסלול" section at
the bottom of the screen lists the same actions (rename, edit books, start over, delete), each opening
its confirmation directly. Checked in a browser: rename and delete from the bottom, and the options
sheet.

## Backlog (23 December 2026)

Everything raised and not done yet, from the [performance audit](performance-audit.md), the design
documents and our conversations. Items already fixed (P01–P06, P08, P10, P12a, P18, P23, P26 and the
track screen part of P07) are not listed.

### Bugs

All four were fixed on 23 December 2026.

| #   | What                                                                                                  | Fix                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| P27 | After sign-out, a token already issued keeps working against the API until it expires (up to an hour) | The API checks that the token's session still exists in `auth.sessions` ([auth.md](auth.md))           |
| P21 | The sign-out button shows only after `/me` loaded; when the API is down, one cannot sign out          | The profile screen always shows the settings link and sign-out; only the name waits for `/me`          |
| P24 | Requests have no time limit: a request that hangs leaves a loading state for ever                     | Every request fails with `TIMEOUT` after 70 s ([frontend.md](frontend.md))                             |
| P25 | A mark and an unmark of the same day from two devices at the same moment always end as marked         | Changes of one track wait for each other (row lock), so the last one to arrive wins ([api.md](api.md)) |

### Performance

Done on 23 December 2026, measured with a 22 ms database round trip (like Frankfurt to Ireland).

| #        | What                                                                            | Result                                                                                                                               |
| -------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| P11      | Every request makes 4–6 database round trips one after another                  | 2–4 round trips; reads do not wait for the commit. `/me` 91 → 47 ms, `/today` 124 → 81 ms, `/stats` 151 → 105 ms                     |
| P13      | Tracks built from a range of chapters use a query that skips the index          | A 70-chapter range track 303 → 51 ms ([database.md](database.md))                                                                    |
| P14, P15 | A private book with 900 chapters takes ~1 s; unit counts are computed per row   | Its units 863 → 78 ms. Creating such a book still takes ~260 ms (rare)                                                               |
| P16, P17 | 10 database connections for the whole server; idle connections close after 30 s | Idle connections are kept for 10 minutes. 10 connections are enough for now                                                          |
| P20      | The Google font blocks the first paint; all the code is one 557 KB file         | Only the sign-in part of supabase-js is loaded: 602 → 483 KB (140 KB compressed). The font no longer holds up the first paint        |
| P22      | Catalog lists push the content down as they arrive                              | The three lists load together and show together: layout shift on a first visit 0.094 → 0 (phone)                                     |
| P07, P12 | Stats and Catalog load data one after another; `/today` and `/stats` load a lot | The catalog now sends its requests together (P22); the rest already did, and comes from memory or the device since U1                |
| P19      | Opening the app with an expired token waits for the refresh before loading data | Left: the data saved on the device shows at once, so the wait is not seen                                                            |
| P30      | The track screen loads the whole year                                           | Left: the board needs the whole year (days to catch up, "learned up to here"); 9.6 KB compressed, loaded once and kept on the device |

### Features not started

| Where                                                                 | What                                                                                                                                                    |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [daily-learning-and-reading.md](design/daily-learning-and-reading.md) | H0 mockup of the new screens                                                                                                                            |
|                                                                       | H2 daily reminder in the browser (no reminder on Shabbat and holidays)                                                                                  |
|                                                                       | Counting level in the form (Talmud chapters: not needed)                                                                                                |
|                                                                       | H5 Rambam cycles and wave 2 (Daf HaYomi B'Halacha: skipped for now, its schedule is known only until 31.8.2027); topics (הלכות …) of the Shulchan Aruch |
|                                                                       | H6 book search and import · H7 reading screen with texts from Sefaria                                                                                   |
|                                                                       | H8 the user's own text (TXT / DOCX, then PDF) · H9 wave 3 of daily tracks                                                                               |
|                                                                       | H10 symbolic payment                                                                                                                                    |
| [generic-learning-tracker.md](design/generic-learning-tracker.md)     | Rounds (learning a track again), study-time estimates, streaks                                                                                          |
|                                                                       | Daily portion weighted by text length; sharing between users                                                                                            |
| [ai-quiz-and-summary.md](design/ai-quiz-and-summary.md) (new)         | A0–A5: AI quizzes on a range and daily summaries                                                                                                        |
| Hosting                                                               | Paid plan (no sleeping server); API and database in the same region                                                                                     |
| Server                                                                | Rate limiting (needed with the AI features: they cost money)                                                                                            |
