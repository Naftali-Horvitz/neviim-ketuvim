# REST API

See also [design/generic-learning-tracker.md](design/generic-learning-tracker.md#5-api-design).

Base path: `/api`. All responses are JSON.

- Success: `{ "data": <payload> }`
- Error: `{ "error": { "code": "BAD_REQUEST" | "UNAUTHORIZED" | "NOT_FOUND" | "CONFLICT" | "SERVICE_UNAVAILABLE" | "INTERNAL_ERROR", "message": "..." } }`

Endpoints marked **auth** need `Authorization: Bearer <Supabase access token>` (see
[auth.md](auth.md)); without a valid token they return `401 UNAUTHORIZED`. Their responses are
sent with `Cache-Control: private, no-store`.

Shared content, the same for everyone (`/api/catalog/collections`, `units/:unitId`,
`units/:unitId/children`, `units/:unitId/topics`, `stats`, `templates`, `search`), is sent with
`Cache-Control: public, max-age=60, stale-while-revalidate=86400`: browsers keep it for a minute
and then show it at once while they check for a newer one, so a change in the catalog
(`npm run db:setup`) reaches the screens at the next visit. Errors are always `no-store`.

Types: `packages/shared/src` (`ContentUnit`, `ContentUnitWithAncestors`, `CollectionStats`,
`Profile`, `ProfileUpdate`, `CustomBook`, `CustomBookCreate`, `CustomBookUpdate`,
`CatalogStats`, `HealthStatus`, …).
Path parameters must be positive integers written without leading zeros, signs or decimals
(`12` ✓ — `012`, `+12`, `1.5`, `-1`, `abc` ✗ → `400`).

## `GET /api/health`

Backend and database status. `200` when the database answers, `503` otherwise. Not cached.

```json
{
  "data": {
    "status": "ok",
    "database": "ok",
    "uptimeSeconds": 42,
    "timestamp": "2026-12-01T10:00:00.000Z"
  }
}
```

`status` is `"degraded"` and `database` is `"unavailable"` when the database is down.

## Catalog (content tree)

Only **shared** units are served here (a user's own books: [My books](#my-books)); private custom content is never returned (`404`, as if it did not
exist). Unit ids may differ between environments — use `catalogKey` (`tanakh.joshua.1`) as the
stable identifier.

A unit (`ContentUnit`):

```json
{
  "id": 1015,
  "catalogKey": "tanakh.psalms.119",
  "parentId": 615,
  "rootId": 1,
  "unitType": "chapter",
  "titleHe": "תהילים קי״ט",
  "labelHe": "קי״ט",
  "number": 119,
  "position": 119,
  "depth": 3,
  "isLeaf": true,
  "leafCount": 1,
  "leafType": "chapter",
  "sefariaRef": "Psalms 119"
}
```

`isLeaf` marks the units that have no children. `leafCount` is the number of units the unit is
counted as, at its collection's counting level (the leaves when the collection has none): `50` for
Genesis and `929` for the Tanakh (chapters, its leaves); dafim, not amudim, in the Talmud.
`leafType` is the unit type of those leaves (`chapter`, `daf`, `siman`, …), or `null` when they are of
different types. Tracks, templates, schedules, today and statistics report it next to their
`leafCount` as well, so that a client can say "63 dapim" instead of "63 chapters".

### `GET /api/catalog/collections`

Top-level shared collections, in catalog order: `{ "data": [ContentUnit, …] }` (today: Tanakh).

### `GET /api/catalog/units/:unitId`

A unit with its breadcrumbs, from the collection down to the parent.

| Status | When                           |
| ------ | ------------------------------ |
| `200`  | Shared unit exists             |
| `400`  | `unitId` is not a valid id     |
| `404`  | No such unit, or it is private |

```json
{
  "data": {
    "id": 1015,
    "catalogKey": "tanakh.psalms.119",
    "…": "other ContentUnit fields",
    "ancestors": [
      { "id": 1, "catalogKey": "tanakh", "unitType": "collection", "titleHe": "תנ״ך" },
      { "id": 4, "catalogKey": "tanakh.ketuvim", "unitType": "section", "titleHe": "כתובים" },
      { "id": 615, "catalogKey": "tanakh.psalms", "unitType": "book", "titleHe": "תהילים" }
    ]
  }
}
```

### `GET /api/catalog/units/:unitId/children`

The unit's children in order (`[]` for a leaf). Same `400` / `404` as above.
Tanakh → Torah, Nevi'im, Ketuvim → books → chapters.

### `GET /api/catalog/units/:unitId/topics`

The topics of a unit, in order: named runs of its children (`[]` for most units). Same `400` /
`404` as above.

```json
[{ "id": 14, "titleHe": "הלכות שבת", "firstUnitId": 9512, "lastUnitId": 9614 }]
```

## `GET /api/catalog/stats`

Statistics per shared collection.

```json
{
  "data": {
    "collections": [
      {
        "id": 1,
        "catalogKey": "tanakh",
        "titleHe": "תנ״ך",
        "unitCount": 972,
        "leafCount": 929,
        "unitTypeCounts": { "book": 39, "chapter": 929, "collection": 1, "section": 3 }
      }
    ]
  }
}
```

## `GET /api/me`

**auth** — the signed-in user's profile.

| Status | When                                           |
| ------ | ---------------------------------------------- |
| `200`  | Valid token                                    |
| `401`  | Missing, malformed, expired or foreign token   |
| `404`  | Valid token but no profile (should not happen) |
| `503`  | The project's signing keys cannot be fetched   |

```json
{
  "data": {
    "id": "8f5e…-…",
    "email": "yossi@example.com",
    "displayName": "יוסי כהן",
    "createdAt": "2026-12-08T10:00:00.000Z"
  }
}
```

`email` comes from the token; `displayName` starts as the Google account name.

## `PATCH /api/me`

**auth** — rename the signed-in user. Body (`Content-Type: application/json`, at most 10 KB):

```json
{ "displayName": "יוסי" }
```

Exactly one field, `displayName`: a string, trimmed, 1–80 characters. Returns the updated profile.
`400` for invalid JSON, a missing/blank/long name, a non-string or any other field; `413` for an
oversized body; `401` as above (checked before the body is read).

## `GET /api/catalog/search?q=`

**public** — shared units that are not leaves (collections, sections, books, …) whose Hebrew title
contains `q`: shallowest first, then in catalog order, at most 20. Each result is a unit with its
`ancestors` (as in `GET /api/catalog/units/:unitId`), e.g. `q=תהילים` → the book תהילים with
ancestors תנ״ך › כתובים. `q` is trimmed and must be 1–50 characters (`400` otherwise); `%` and `_`
match literally.

## `GET /api/catalog/templates`

**public** — predefined tracks, in catalog order.

```json
{
  "data": [
    {
      "id": 2,
      "catalogKey": "tanakh.neviim-ketuvim.annual",
      "titleHe": "נביאים וכתובים בשנה",
      "descriptionHe": "נביאים וכתובים, מא׳ בתשרי עד כ״ט באלול",
      "scheduleKind": "annual",
      "studyLevel": null,
      "cycle": null,
      "units": [
        {
          "id": 3,
          "catalogKey": "tanakh.neviim",
          "unitType": "section",
          "titleHe": "נביאים",
          "labelHe": null,
          "position": 2,
          "leafCount": 380
        },
        {
          "id": 4,
          "catalogKey": "tanakh.ketuvim",
          "unitType": "section",
          "titleHe": "כתובים",
          "labelHe": null,
          "position": 3,
          "leafCount": 362
        }
      ],
      "leafCount": 742
    }
  ]
}
```

A daily cycle (`scheduleKind: "fixed_cycle"`: Daf Yomi, Mishnah Yomit, Perek Yomi in Mishnah, 929,
Nach Yomi) has `cycle`: the dates of the cycle a new track joins, the current one or, between two
cycles, the next one, e.g. `{ "startDate": "2020-01-05", "endDate": "2027-06-07", "studyDays":
[0,1,2,3,4,5,6] }`. Other templates have `cycle: null`.

## Tracks

**auth** — the signed-in user's tracks. Responses are never cached. Another user's track answers
`404`, exactly like a missing one. `trackId` must be a UUID (`400` otherwise).

A track (`GET /api/tracks/:trackId`, and the response of `POST` and `PATCH`):

```json
{
  "data": {
    "id": "5b0c…",
    "title": "תנ״ך בשנה",
    "templateKey": "tanakh.annual",
    "schedule": { "kind": "annual", "startDate": "2026-09-12", "endDate": "2027-10-01" },
    "leafCount": 929,
    "completedCount": 243,
    "createdAt": "2026-12-13T10:00:00.000Z",
    "units": [
      {
        "id": 1,
        "parentId": null,
        "catalogKey": "tanakh",
        "unitType": "collection",
        "titleHe": "תנ״ך",
        "labelHe": null,
        "leafCount": 929
      }
    ]
  }
}
```

`schedule` is `{ "kind": "none" }`, or `annual` / `custom` / `fixed_cycle` with ISO `startDate`
and `endDate` (inclusive); `custom` and `fixed_cycle` also have `studyDays`. `units` is the content in learning order. `studyLevel` is the unit type the track is
divided and marked by (`daf`, `chapter`, `mishnah`…), or `null` for the leaves of its content (every
track made before the counting level existed). `leafCount` is the number of units at that level.

### `GET /api/tracks`

The user's tracks, oldest first, without `units`.

### `POST /api/tracks`

Body (at most 64 KB): a title, a schedule, and **one** source — a template or catalog units.

```json
{
  "title": "תנ״ך בשנה",
  "templateKey": "tanakh.annual",
  "schedule": { "kind": "annual", "hebrewYear": 5787 }
}
```

```json
{
  "title": "תהילים א׳–ע׳",
  "unitIds": [1012, 1013, 1014],
  "schedule": { "kind": "custom", "startDate": "2026-12-03", "endDate": "2027-01-31" }
}
```

- `title`: trimmed, 1–120 characters.
- `schedule`: `{ "kind": "none" }`; `{ "kind": "annual", "hebrewYear": 5787 }` (1 Tishrei – 29 Elul,
  computed by the server); or `{ "kind": "custom", "startDate", "endDate", "studyDays" }` (at most 3660 days). `studyDays`
  (optional, default every day) are the days of the week with learning, 0 = Sunday … 6 = Saturday, e.g.
  `[0,1,2,3,4]` without Friday and Saturday; the range must include at least one of them. The units are
  spread only over these days; the others appear in the board with status `rest`. A
  template may be started with a custom schedule (joining mid-year and spreading from today). A
  daily-cycle template, and only it, is joined with `{ "kind": "fixed_cycle", "join": "start" }`
  (every portion since the cycle began; the days that passed are behind until marked) or
  `"join": "today"` (today's portion until the end of the cycle; the
  content is the rest of the cycle, e.g. the rest of a tractate and the tractates after it), or
  `"join": "next"` (the cycle after the current one, from its start: joining it ahead of time). Every
  way the track learns the same portion as everyone on every day.
- `unitIds`: 1–1000 distinct catalog unit ids of any level, in learning order. A range of chapters
  is sent as its chapter ids.
- `studyLevel` (optional, with `unitIds` only): the unit type to count by, e.g. `"amud"` instead of
  `"daf"`. Every unit must contain units of that type (`400` otherwise: a track counted by dafim
  cannot hold a single amud). Default: the counting level of the units' collection when they all
  come from collections with the same level, otherwise the leaves. A template brings its own level.

`201` with the new track. `400` for invalid input, an unknown template or unit; `409` when one unit
contains another (e.g. a book and one of its chapters). Different tracks may contain the same
content.

### `PATCH /api/tracks/:trackId`

Exactly `{ "title": "…" }`. Returns the track.

### `PUT /api/tracks/:trackId/content`

Body: exactly `{ "unitIds": [...] }`, the whole new content in learning order (same rules as in
`POST`: 1–1000 ids, no repeats, no overlap → `409`, units of the track's level → `400`). Returns the track. Progress on units that stay
is kept; progress on removed units is deleted. The days are laid out again over the same dates.
A daily-cycle track keeps the content of its cycle: `409`.

### `POST /api/tracks/:trackId/restart`

Starts over: deletes the track's progress and returns the track. A `custom` schedule moves to start
today with the same study days and as many of them; an `annual` or `fixed_cycle` schedule keeps its
dates.

### `GET /api/catalog/units/:unitId/progress`

Signed in. The user's tracks that contain the unit (or part of it):
`[{ trackId, title, leafCount, completedCount, completedUnitIds }]`, counting the units inside it
at each track's own level that are in the track. Empty when no track contains it.

### `GET /api/catalog/units/:unitId/text`

Signed in (decision R-4 of [the reading screen](design/reading-screen.md)). The Hebrew text of a
unit, fetched from Sefaria when asked for and kept only in the server's memory (12 hours, at most
300 passages); `Cache-Control: private, max-age=3600`. Units have `readable: true` when it can be
asked for.

A **passage** is one text section of Sefaria: a Tanakh chapter, an amud, a Mishnah chapter, a
siman, a Mishneh Torah chapter. A segment (a mishnah, a se'if, a halacha) returns its passage, with
`focusUnitId`; a passage returns itself; a unit just above passages (a daf) returns its passages, at
most 4. After answering, the server fetches the passages before and after into its memory.

```json
{
  "data": {
    "focusUnitId": 1046,
    "passages": [
      {
        "unitId": 1043,
        "titleHe": "ברכות א׳",
        "sefariaUrl": "https://www.sefaria.org/Mishnah_Berakhot.1",
        "segments": [{ "unitId": 1044, "labelHe": "א׳", "text": "מאימתי קורין את שמע בערבית…" }],
        "version": {
          "title": "Mishnah, ed. Romm, Vilna 1913",
          "license": "Public Domain",
          "sourceUrl": "https://www.nli.org.il/…"
        },
        "prevUnitId": null,
        "nextUnitId": 1049
      }
    ]
  }
}
```

`segments[].unitId` is null for paragraphs that are not units (an amud's); `labelHe` is null there,
and a verse number in a Tanakh chapter. `prevUnitId` / `nextUnitId` are the neighbouring passages of
the collection, across books.

| Status | Code                 | When                                                                   |
| ------ | -------------------- | ---------------------------------------------------------------------- |
| `401`  | `UNAUTHORIZED`       | Not signed in                                                          |
| `404`  | `NOT_FOUND`          | No such shared unit                                                    |
| `404`  | `TEXT_UNAVAILABLE`   | No reference, a collection without text, or no version that is allowed |
| `422`  | `TEXT_TOO_LONG`      | More than 4 passages (a tractate): the reader never asks for one       |
| `502`  | `TEXT_SOURCE_FAILED` | Sefaria failed or took more than 8 seconds                             |

### `DELETE /api/tracks/:trackId`

Deletes the track and its content. `204`.

## My books

**auth**: private books that the user adds, e.g. "a new book with 20 chapters". A book is a root unit
of the content tree owned by the user, with one level of leaves. It has the shape of a catalog unit
(`ContentUnit`) with `catalogKey: null`. Its id, or the ids of its units, can be used in
`POST /api/tracks` and `PUT /api/tracks/:trackId/content` like those of the catalog. Books of other
users, and catalog units, answer `404`.

| Endpoint                          | Purpose                                                    |
| --------------------------------- | ---------------------------------------------------------- |
| `GET /api/my-books`               | The user's books, in the order they were added             |
| `POST /api/my-books`              | Body `{ title, unitType, unitCount }`. `201` with the book |
| `GET /api/my-books/:bookId`       | One book                                                   |
| `GET /api/my-books/:bookId/units` | Its units, in order                                        |
| `PATCH /api/my-books/:bookId`     | Body with `title` and / or `unitCount`. Returns the book   |
| `DELETE /api/my-books/:bookId`    | `204`                                                      |

- `title`: 1–120 characters. `unitCount`: 1–900. `unitType`: `chapter`, `daf`, `siman`, `page` or
  `lesson`; it cannot be changed later. At most 100 books per user (`409`).
- The server names the units: Hebrew numerals (`א׳`, `ב׳`, …), starting at `ב׳` for `daf`; digits for
  `page` and `lesson`. Renaming the book renames its units.
- `unitCount` adds or removes units at the end. Progress on removed units is deleted. A track that
  holds the whole book follows the change; `409` when a track lists a removed unit one by one.
- `DELETE` answers `409` while a track contains the book or part of it.

## Schedule and progress

**auth** — days are civil dates in Israel (`Asia/Jerusalem`); a new day starts at midnight. The
units of a track (chapters, …) are spread evenly over its days, the extra units on the first days
(8 chapters in 3 days: 3, 3, 2). The schedule is fixed: it never re-plans; days that were not
learned count as "behind".

Changes to a track's progress (marking and unmarking days or units) lock the track for their
transaction, so they apply one after another in the order they reach the database: a mark and an
unmark sent at the same moment from two devices end as the later one.

A day:

```json
{
  "date": "2026-12-03",
  "dayNumber": 83,
  "status": "today",
  "completedCount": 0,
  "units": [
    {
      "id": 512,
      "titleHe": "שמואל א ט״ו",
      "labelHe": "ט״ו",
      "parentTitleHe": "שמואל א",
      "bookTitleHe": "שמואל א",
      "topicTitleHe": null,
      "completed": false
    }
  ]
}
```

`status`: `done` (all units learned, any date), `missed` (a past day not fully learned), `today`,
`upcoming`, or `rest` (no units — a track with fewer units than days).

### `GET /api/today`

Today's portion of every track of the user, in creation order:

```json
{
  "data": {
    "date": "2026-12-03",
    "tracks": [
      {
        "id": "5b0c…",
        "title": "תנ״ך בשנה",
        "status": "active",
        "leafCount": 929,
        "leafType": "chapter",
        "completedCount": 243,
        "daysBehind": 2,
        "day": { "…": "a day" },
        "tomorrow": { "…": "a day" }
      }
    ]
  }
}
```

`status` is `active` (today is in the schedule; `day` is set), `notStarted`, `ended`, or
`unscheduled` (a track without dates); `day` is `null` unless `active`. `tomorrow` is tomorrow's day
of the schedule (statuses as of today), or `null` when tomorrow is not in it, so the Today screen
needs no further request for its "tomorrow" line.

### `GET /api/tracks/:trackId/schedule?from=&to=`

The daily board: `today`, `startDate`, `endDate`, `dayCount`, `leafCount`, `leafType`,
`completedCount`, `daysBehind` and `days` — every day, or only those between the optional `from` and `to`
(`YYYY-MM-DD`). `400` for a track without a schedule or an invalid date.

### `PUT` / `DELETE /api/tracks/:trackId/days/:date`

Marks / unmarks every unit of one day. Any day of the schedule may be marked: past, today or ahead
of time. Idempotent. `400` for a date outside the schedule. Returns a `ProgressChange`, the track
after the change, so screens update without loading the board again:

```json
{ "data": { "trackId": "…", "completedCount": 246, "daysBehind": 1, "day": { "date": "2026-12-01", "status": "done", … } } }
```

### `PUT /api/tracks/:trackId/days`

Marks (`completed: true`) or unmarks (`false`) every unit of several days in one request, all or
none (one transaction). Body: `{ "dates": ["2026-12-01", "2026-12-02"], "completed": true }`, 1 to
1000 dates; repeated dates count once, rest days are allowed and change nothing. `400` for an invalid
body or when any date is outside the schedule (nothing is changed then). Returns a `DaysChange`: the
track's totals after the change and the days chosen, in the order of the schedule:

```json
{ "data": { "trackId": "…", "completedCount": 249, "daysBehind": 0, "days": [{ "date": "2026-12-01", "status": "done", … }, …] } }
```

### `PUT /api/tracks/:trackId/days/:date/through`

Marks every unit from the start of the track through `date` (inclusive); units already marked stay
as they are. `204`. A date outside the schedule → `400`.

### `PUT` / `DELETE /api/tracks/:trackId/progress/:unitId`

Marks / unmarks one unit (also in a track without a schedule). Idempotent. Returns a
`ProgressChange` like the day above; `day` is the day the unit is on, or `null` in a track without a
schedule. `404` when the unit is not a unit of the track.

Progress belongs to the track: the same chapter in two tracks is marked separately.

## `GET /api/stats?trackId=&from=&to=`

**auth** — statistics over all the user's tracks, or one track (`trackId`, a UUID; `404` when it is
not the user's). The calendar covers `from`–`to` (default: the 35 days ending today; at most 400).

```json
{
  "data": {
    "today": "2026-12-03",
    "trackId": null,
    "leafCount": 1079,
    "leafType": "chapter",
    "completedCount": 309,
    "activeDays": 83,
    "completedDays": 80,
    "partialDays": 2,
    "skippedDays": 0,
    "tracks": [
      {
        "id": "5b0c…",
        "title": "תנ״ך בשנה",
        "leafCount": 929,
        "leafType": "chapter",
        "completedCount": 243,
        "daysBehind": 2
      }
    ],
    "calendar": [
      { "date": "2026-12-01", "status": "partial", "scheduledCount": 6, "completedCount": 3 }
    ]
  }
}
```

- `activeDays`: dates (in Israel) on which the user marked something — from the time of marking,
  so marking many past days at once counts as one day. History before marking is not invented.
- For each scheduled date up to today, over the tracks in scope: `completedDays` — everything
  scheduled was learned; `partialDays` — part of it; `skippedDays` — a past date with nothing
  learned. A skipped day is never counted as a learned day.
- `calendar[].status`: `done`, `partial`, `skipped`, `today`, `upcoming` or `rest` (nothing
  scheduled).
- `tracks[].daysBehind`: past days of the track that are not fully learned.

## Other behavior

- Unknown route or method → `404 NOT_FOUND`.
- Unexpected server error → `500 INTERNAL_ERROR` with a generic message.
- CORS: only origins in `CORS_ORIGINS`; methods `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`; headers `Authorization`,
  `Content-Type`.

## Quick check

```powershell
curl.exe -s http://localhost:3001/api/health
curl.exe -s http://localhost:3001/api/catalog/stats
curl.exe -s http://localhost:3001/api/catalog/collections
```
