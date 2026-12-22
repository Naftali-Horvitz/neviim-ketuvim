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
