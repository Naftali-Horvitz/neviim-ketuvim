# Frontend

React 19 + TypeScript + Vite, in `apps/frontend`. Hebrew, RTL, responsive.

## Structure

```text
src/
├── app/            App root, routes (AppRoutes), signed-in shell (AppShell), public layout, nav items
├── components/     Shared UI: Icon, ProgressBar/ProgressRing, PageHeader/BackHeader, Sheet (dialog),
│                   CheckButton, RowLink/BookTile, CatchUpCard, SearchField/Chips/Segmented,
│                   Loading/Error/Empty states, BooksArt, GoogleLogo, components.css
├── features/       Screens, one folder per area: landing, home, today, catalog, books, tracks, stats,
│                   profile, settings, common
├── lib/api/        REST client (client.ts), useApiData (loading), useAction and useMarks (changes)
├── lib/auth/       Sign-in (auth-js), SessionProvider + useSession/useToken
├── lib/preferences/ Theme and Gregorian date (kept in localStorage, per device)
├── lib/dates.ts    Hebrew / Gregorian dates, month and year ranges, "today" in Israel (Intl)
├── lib/learning.ts Portion titles (`שמואל א ט״ו–י״ז`), counts, percents, even-spread preview
├── styles/         tokens.css (design tokens, light + dark) + global.css
└── main.tsx        Entry point
```

## Installing on a phone

`public/manifest.json` and the icons in `public/icons/` make the app installable on the home screen, where it
opens without the browser's address bar. There is no service worker yet (it comes with the reminder, H2), so
the app does not work offline.

## Routing and layout

`react-router` (pinned exactly). `App` = `BrowserRouter` › `PreferencesProvider` ›
`QueryClientProvider` › `SessionProvider` › `AppRoutes`.

- **Signed out:** `/` landing page, `/catalog` and `/catalog/:unitId` open catalog (inside `PublicLayout`, with a
  "התחברות" button that opens the Google sign-in sheet); anything else redirects to `/`.
- **Signed in:** `AppShell` with five destinations (`app/nav.ts`): בית `/`, היום `/today`,
  קטלוג `/catalog`, סטטיסטיקות `/stats`, פרופיל `/profile`. Mobile: bottom tab bar; desktop
  (≥ 900px): side menu. Unknown paths show a not-found page.

Screens inside the shell:

| Path                                | Screen                                                                                                               |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `/`                                 | Overview: daily card, most overdue track, all tracks                                                                 |
| `/today`                            | Today's portions: mark a whole day, "well done" sheet, tomorrow                                                      |
| `/catalog`, `/catalog/:unitId`      | Collections, templates, search; a shelf of books, or a book's chapters                                               |
| `/catalog/:unitId/read`             | Reading mode: the unit's division, every cell a link; the last level opens the reader                                |
| `/read/:unitId`                     | Reader: the text from Sefaria, opened at the unit, scrolling on through the collection                               |
| `/catalog/my-books/new`             | Adding a private book: name, division, number of units                                                               |
| `/catalog/my-books/:bookId`         | A private book: its units and progress; menu to edit or delete it                                                    |
| `/tracks/new`                       | Template or self-build                                                                                               |
| `/tracks/new/template/:templateKey` | Annual template with the mid-year choice (D18)                                                                       |
| `/tracks/new/build?unit=`           | Self-build: content (books, or parts of them), then pace and study days; `unit` (a book or a part of one) preselects |
| `/tracks/:trackId?view=behind`      | Board (all days / to catch up), single-chapter marking, "learned up to here", menu                                   |
| `/tracks/:trackId/edit`             | Edit the content                                                                                                     |
| `/stats`                            | Totals, learning days, Hebrew-month calendar, per track                                                              |
| `/profile`, `/settings`             | Name, sign-out; display name, theme, Gregorian date                                                                  |

**Reading** ([design/reading-screen.md](design/reading-screen.md), `features/reading`), signed-in
users only:

- A readable unit (`readable`) has the book icon (`ReadLink`): next to a book in a shelf, and in the
  header of a catalog unit. It opens the unit in reading mode (`UnitPage reading`): its division,
  where a unit with children opens its own division (a tractate → its dafim → a daf's amudim), and
  the last level opens the reader. The marks of the user's tracks stay on the cells. Links carry
  `state.back`, so the back arrow returns to where the user came from.
- The reader (`ReaderPage`) opens at the unit: a segment (a mishnah) at the top of its passage (the
  chapter), softly highlighted. The user scrolls back and on: about one screen before an edge, the
  next passage is added on that side (`IntersectionObserver`), and at most 6 stay on the screen. The
  passage being read stays in place when text is added or loads above it (its position is kept and
  restored; `overflow-anchor` is off). Every loaded passage fetches its neighbours ahead
  (`prefetchQuery`), and the server fetches them ahead too, so the edges do not wait.
- Texts are loaded once per opening of the app (`staleTime: Infinity`) and are never kept on the
  device (`savedCache.ts`). They are shown as plain text; the menu (⋯) sets the text size (four
  steps) and the vowels (with te'amim / vowels / none: `textDisplay.ts`, only the choices the text
  has), kept in the preferences, and opens the place at Sefaria. Every passage ends with its source
  line: Sefaria, the version and its license.

The catalog screens are generic: `features/catalog/shelf.ts` shows a collection's books grouped by
the level above them, if there is one; a unit whose children are counted units (chapters, dafim) shows
them as a grid. The names of the units (פרקים, דפים, סימנים…) are set in
one place (`unitNouns` / `countUnits` in `lib/learning.ts`), by the `leafType` that the API returns;
content of different types is counted in general "יחידות לימוד". A new unit type needs a line there.

The catalog screen shows, from the top: the "ספר חדש" button in the header, the user's own books
("הספרים שלי", only when there are some), the ready-made templates (annual plans and daily cycles),
then the shared collections. A unit's children are shown as a grid when they are numbered (chapters,
dafim, simanim) or leaves, otherwise as a list of books. A grid has wider cells when a label is long
(`פ״ד–קס״ו`). A book with topics (a part of the Shulchan Aruch) shows its topics instead, each
opening the grid of its units.

The content picker (`features/tracks/ContentPicker.tsx`) works like the catalog: the collections,
then the books of one (with its sections as chips, and "choose all the books shown"). A book opens
a sheet: the whole book, or chosen parts — a grid where each tap adds or removes a chapter, daf or
siman, and a from–to range adds many. A book with topics is chosen by topic first (one tap, all its
simanim), or by siman. Parts need not be one range (`א׳–ה׳, ט׳`, `selection.ts`).
Search looks for a book in every collection. The user's own books (`features/books`) also appear in the catalog's
search, and in the content picker as a last group, "הספרים שלי". They are recognized by `catalogKey === null`; their units are
loaded from `/my-books/:id/units`, because the catalog endpoints serve only shared content.

Both screens that create a custom schedule use `StudyDaysField` (days of the week, with quick choices
such as "בלי שישי ושבת"). `features/tracks/studyDays.ts` computes the end date and the number of study
days for the preview, like the server's `scheduleEngine`.

## Session and data loading

- `SessionProvider` owns the Supabase session; screens read it with `useSession()` and pass
  `useToken()` to authenticated API calls.
- **Shared memory of loaded data:** `@tanstack/react-query` (pinned exactly), set up in
  `lib/api/queryClient.ts`. A screen that was seen before shows its data at once (no skeleton, no
  request) and refreshes it in the background when it is older than 30 seconds, also when the user
  returns to the app (e.g. on a new day). Data is kept for 30 minutes after its last screen
  closes. Loads are tried again (at most twice) only when the API cannot be reached or fails on
  its side. Keys include the user id, and the memory is emptied on sign-out.
- **The tabs are loaded in advance** (`lib/api/tabData.ts`): a second after sign-in, what Home,
  Today, Stats (with this month's calendar) and the Catalog (collections, my books, templates) show
  is loaded in the background, so a tab opens without a loading state. The screens and
  `prefetchTabs` use the same definitions (key and request), so the data matches. A new main tab
  should be added there. Stats loads its totals and calendar together with the list of tracks.
- **The memory is also kept on the device** (`lib/api/savedCache.ts`, `localStorage` key
  `maakav:cache`), so the app opens with the last visit's data at once and refreshes it in the
  background. It is restored in `main.tsx` before the first render and written a second after a
  change (at once when the app is hidden). Only the signed-in user's data is kept: it is removed
  on sign-out, and data of another account is dropped when one signs in. Data that depends on the
  day (`today`, `track:`, `stats:`, `calendar:`) is restored only on the day it was
  loaded, so yesterday's portion is never shown to be marked. Search results are not kept, and
  nothing older than a week is restored. If the device's storage is full, the app works from
  memory only. A change in the shape of saved data must raise `VERSION` there.
- `useApiData(key, load)` returns `{ status: 'loading' | 'error' | 'ready', data, error, reload }`
  on top of TanStack Query. Data stays on screen while it is refreshed and also when a refresh
  fails (`status` stays `ready`; `error` is set). A 401 renews the session and loads once more (see
  [auth.md](auth.md#session-in-the-app-frontend)). Screens render `LoadingState`, `ErrorState`
  (with retry) or `EmptyState` from `components/States.tsx` so every screen behaves the same.
  `ErrorState` mentions the internet connection only for `NETWORK_ERROR`. `reload()` resolves to
  true when fresh data was loaded.
- `useAction()` runs a change: `busy` disables the controls, `failed` shows an error, and
  `conflict` tells that the server refused (409), for screens that explain why. After a
  successful change the screen reloads its data, so progress always comes from the server, and
  everything else in memory is marked out of date, so other screens load again when shown.
- `useMarks(reload)` is for marking learned / not learned (Today, a track's board): the ✓ shows at
  once, before the server answers. The marks chosen (`marks`, by key: a day or a unit of a track,
  `lib/marks.ts`) are applied to the loaded data (`markedDay`), so counts, "next up" and "to catch
  up" follow at once too, and so do the board's tiles (percent, days behind: `withMarkedTotals`
  adds the marks' changes to the server's totals). Changes are sent one at a time in the order clicked: quick clicks are
  never lost, an undo is sent after its mark, and a change still waiting is replaced by a newer one
  for the same row. Only the row waiting for the server is `aria-busy`; nothing is locked. Each
  answer (`ProgressChange`: the day and the track's totals) is put into the screen's data with
  `useApiData().update` (`applyToToday`, `applyToSchedule`), so the board is not loaded again; a
  refresh still running for that screen is cancelled first, so it cannot bring back older data.
  When nothing is left to send the marks are dropped. After a failure the screen loads again and
  the failed mark returns to what the server has, with `SaveError`; if that load fails (offline),
  saved marks stay shown. A mark of tomorrow's portion (from a track's board) also updates the
  "tomorrow" line of Today (`TodayTrack.tomorrow`).
  "Learned up to here" still uses `useAction` and locks the board while it runs.
  Several days chosen on a board ("בחירת כמה ימים") are one change with a key for each day: they
  show at once like single days, go to the server together (`api.setDays`, answered with a
  `DaysChange`; more than 1,000 days in parts of 1,000), and if it fails, all of them return to what
  the server has. They are chosen as a range by default (tap the first day, then the last: every day
  with units between them, also days not shown yet), or one by one.
- The window never scrolls (signed in): the screen area (`.shell__main`) scrolls inside itself,
  from the top of the screen to the bottom bar, never under it. Its header stays at the top, buttons
  that must stay at hand (`.action-bar`, "מסלול חדש") stick to its bottom, and a new screen opens at
  its top (`AppShell`, `lib/screen.ts`). Effects are written with braces (a lint rule): `scrollTo`
  returns a promise in newer browsers (Chrome 159), and an effect that returned it crashed the app on
  every navigation.
- Pages with a long list fill the screen and do not scroll (`.page--fill`): the list scrolls in its
  own area (`.page__scroll`, the days of a board in `.board__scroll`), which takes the rest of the
  screen above the bottom bar and keeps its scrollbar visible. The track board, a catalog unit (its
  books, topics or chapters) and the buttons under the list stay in place. The catch-up list opens
  at the latest days; while days are chosen, the tiles are hidden so the list has room.
- A track's actions (rename, start over, delete) are in its options sheet (the settings button).
- A daily-cycle track shows, in its last month and after it, the offer to join the next cycle (unless
  the user already has a later track of it). It shows only its status (days to catch up) in one
  line: a cycle lasts years, and its progress is in the statistics.
- The status tile only informs (the catch-up list is the tab below it). "Choose several days" and
  "earlier days" are one row above the list (`.board__tools`).

## Data access

- All data comes from the backend through `src/lib/api/client.ts` (catalog, search, templates,
  my books, tracks, schedule, marking, today, stats, me). Add new endpoints there. `204` responses return
  `undefined`.
- Responses are unwrapped from `{ data }`; failures throw `ApiError` with `code` and `status`.
  Network failures use code `NETWORK_ERROR`; non-JSON error responses `HTTP_ERROR`. Every request has a time limit (`REQUEST_TIMEOUT_MS`, 70 s: long enough for the free server to wake up) and then fails with `TIMEOUT`, so a request that hangs never leaves a screen loading or a button waiting for ever.
- Response types come from `@learning-tracker/shared`.
- Calls that need the user pass the access token: `api.getMe(session.access_token)`.
- ESLint forbids importing database libraries (`@supabase/*`, `pg`) or backend code into the
  frontend. The only exception is `src/lib/auth/`, which uses `@supabase/auth-js` for sign-in
  only ([auth.md](auth.md)).
- The catalog is never hardcoded in the frontend.
- Requests a screen needs are sent together, not one after another, when they do not depend on each
  other: the track screen loads the track and its board at once (a track without a schedule answers
  `400` to the board, read as "no board"). The catalog loads collections, the user's books and
  the templates at once and shows them together, so no list pushes the page down as it arrives.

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
errors; font Heebo (Google Fonts, loaded without holding up the first paint: `index.html` links
it as `media="print"` and `main.tsx` switches it to `all`; until it arrives the system font
shows); radii, shadows, `--touch-target` (44px). Dark mode follows the OS preference and can be
forced with `<html data-theme="dark">` / `"light"`. Shared component classes live in `components/components.css` (`card`, `button--primary`, `icon-button`, …); each
feature has its own CSS file. BEM-style class names. `app/App.css` keeps its capitalized name
(Windows file names are case-insensitive).

## Build

`npm run build:frontend` → `apps/frontend/dist` (static files). Served by nginx in Docker, which
also proxies `/api` to the backend.

## Tests

- `lib/api/client.test.ts` — URL building, unwrapping, error mapping, unreachable backend, access
  token only on authenticated calls, PUT/POST/DELETE bodies, 204 responses.
- `lib/learning.test.ts`, `lib/preferences/preferences.test.ts`,
  `features/tracks/selection.test.ts`, `features/tracks/studyDays.test.ts`, `features/books/bookUnits.test.ts`, `features/today/todayTracks.test.ts` — screen logic.
- `lib/dates.test.ts` — Hebrew numerals and dates, Gregorian dates.
- `lib/api/queryClient.test.ts` — which failed loads are tried again.
- `lib/api/tabData.test.ts` — the tabs loaded in advance, under the keys the screens read.
- `lib/api/savedCache.test.ts` — what is kept on the device and restored (day, age, sign-out).
- `lib/api/useMarks.test.ts`, `lib/marks.test.ts` — marks sent in order (quick clicks, undo, answers used,
  failures, a click while reloading) and how a marked day is shown.
- `app/AppRoutes.test.tsx` — routing per session state (loading, signed out, signed in, not
  found), rendered to a string.

See [testing.md](testing.md).
