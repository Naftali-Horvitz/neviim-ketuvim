# REST API

> **Two catalogs.** The `/api/catalog/*` endpoints serve the generic content tree (phase G2).
> `/api/books` and `/api/chapters` are the legacy Tanakh-specific endpoints, still used by the
> current UI and removed in G10. See
> [design/generic-learning-tracker.md](design/generic-learning-tracker.md#5-api-design).

Base path: `/api`. All responses are JSON.

- Success: `{ "data": <payload> }`
- Error: `{ "error": { "code": "BAD_REQUEST" | "NOT_FOUND" | "SERVICE_UNAVAILABLE" | "INTERNAL_ERROR", "message": "..." } }`

Types: `packages/shared/src` (`ContentUnit`, `ContentUnitWithAncestors`, `CollectionStats`,
`CatalogStats`, `HealthStatus`; legacy `Book`, `Chapter`, `ChapterWithBook`).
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

Only **shared** units are served; private custom content is never returned (`404`, as if it did not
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
  "sefariaRef": "Psalms 119"
}
```

`isLeaf` marks the units that are learned (chapters in Tanakh); `leafCount` is the number of leaves in
the unit's subtree (`50` for Genesis, `929` for Tanakh).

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

## `GET /api/catalog/stats`

Statistics per shared collection, plus the legacy totals (removed in G10).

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
    ],
    "totalBooks": 34,
    "neviimBooks": 21,
    "ketuvimBooks": 13,
    "totalChapters": 742
  }
}
```

## Legacy: `GET /api/books`

All 34 books in traditional order (21 Neviim, then 13 Ketuvim).

```json
{
  "data": [
    {
      "id": 1,
      "slug": "joshua",
      "nameHe": "יהושע",
      "section": "neviim",
      "orderIndex": 1,
      "chapterCount": 24
    }
  ]
}
```

## Legacy: `GET /api/books/:bookId/chapters`

Chapters of one book, ordered by chapter number.

| Status | When                       |
| ------ | -------------------------- |
| `200`  | Book exists                |
| `400`  | `bookId` is not a valid id |
| `404`  | No book with this id       |

```json
{ "data": [{ "id": 1001, "bookId": 1, "chapterNumber": 1, "globalSequence": 1 }] }
```

## Legacy: `GET /api/chapters/:sequence`

A chapter by its global position (1–742), with its book.

| Status | When                                 |
| ------ | ------------------------------------ |
| `200`  | Chapter exists                       |
| `400`  | `sequence` is not a valid number     |
| `404`  | Beyond the last chapter (e.g. `743`) |

```json
{
  "data": {
    "id": 34036,
    "bookId": 34,
    "chapterNumber": 36,
    "globalSequence": 742,
    "book": {
      "id": 34,
      "slug": "chronicles-2",
      "nameHe": "דברי הימים ב",
      "section": "ketuvim",
      "orderIndex": 34,
      "chapterCount": 36
    }
  }
}
```

## Other behavior

- Unknown route or method → `404 NOT_FOUND`.
- Unexpected server error → `500 INTERNAL_ERROR` with a generic message.
- CORS: only origins in `CORS_ORIGINS`; methods `GET`, `OPTIONS`.

## Quick check

```powershell
curl.exe -s http://localhost:3001/api/health
curl.exe -s http://localhost:3001/api/catalog/stats
curl.exe -s http://localhost:3001/api/catalog/collections
curl.exe -s http://localhost:3001/api/chapters/742
```
