# Work plan: user experience (December 2026)

What the owner noticed while using the live app on 22 December 2026, and how it is handled. Each task is
one branch; its status is kept here.

The goal: in everyday use, every tab (Home, Today, Catalog, Stats) and every mark appears **at once**. A
loading state is shown only when something really has to wait (a cold server, a slow network, the first
visit).

| #   | Task                                                | Status  |
| --- | --------------------------------------------------- | ------- |
| U1  | Tabs open at once (Today, Catalog, Stats)           | planned |
| U2  | Marking and unmarking feel instant, totals included | planned |
| U3  | Mark or unmark several days together                | planned |
| U4  | Deleting a track is easy to find                    | planned |

## U1. Tabs open at once

What was seen: opening Today, Catalog or Stats shows a moment of loading.

- After sign-in, when the app is idle, load in the background what the tabs show (today, tracks, stats,
  the calendar month, the catalog collections), into the same memory the screens use. A tab then opens
  with data already there and refreshes it in the background.
- Stats: its three requests run one after another (tracks → stats → calendar). Show the totals and the
  calendar without waiting for the list of tracks, so they load together.
- Measure every tab: the first visit after opening the app, and a later one.

## U2. Marking and unmarking feel instant

What was seen: marking feels slow and unmarking takes about two seconds.

- The ✓ already changes at once; the totals (percent, days behind, "done n of m") wait for the server,
  which on the free plan can take seconds. Compute them at once from the marks, as the ✓ is, and keep the
  server's answer as the final word.
- Check on a phone-like setup (slow CPU, network latency) that nothing else waits: rendering, the
  saved memory on the device, the preflight request before the first change of a day.

## U3. Mark or unmark several days together

What was seen: there is no way to mark (or unmark) several days at once.

- On a track's board: a "select" mode, choosing days, then "mark selected" / "unmark selected".
- The server gets one request for all the chosen days (one transaction), not one per day.

## U4. Deleting a track is easy to find

What was seen: it took a while to find how to delete a track (it is in the ⋯ menu of the track screen).

- Make the track's actions visible: a labeled "track options" button, and the actions (edit, rename,
  restart, delete) also at the bottom of the track screen.
