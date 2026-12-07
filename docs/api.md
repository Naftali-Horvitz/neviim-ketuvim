# REST API

> **Legacy endpoints.** `/api/books` and `/api/chapters` are Tanakh-specific. They are replaced by
> the generic catalog API in phase G2 and removed in G10; `/api/catalog/stats` is generalized in G2.
> See [design/generic-learning-tracker.md](design/generic-learning-tracker.md#5-api-design).

Base path: `/api`. All responses are JSON.

- Success: `{ "data": <payload> }`
- Error: `{ "error": { "code": "BAD_REQUEST" | "NOT_FOUND" | "SERVICE_UNAVAILABLE" | "INTERNAL_ERROR", "message": "..." } }`

Types: `packages/shared/src` (`Book`, `Chapter`, `ChapterWithBook`, `CatalogStats`, `HealthStatus`).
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

## `GET /api/books`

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

## `GET /api/books/:bookId/chapters`

Chapters of one book, ordered by chapter number.

| Status | When                       |
| ------ | -------------------------- |
| `200`  | Book exists                |
| `400`  | `bookId` is not a valid id |
| `404`  | No book with this id       |

```json
{ "data": [{ "id": 1001, "bookId": 1, "chapterNumber": 1, "globalSequence": 1 }] }
```

## `GET /api/chapters/:sequence`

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

## `GET /api/catalog/stats`

```json
{ "data": { "totalBooks": 34, "neviimBooks": 21, "ketuvimBooks": 13, "totalChapters": 742 } }
```

## Other behavior

- Unknown route or method → `404 NOT_FOUND`.
- Unexpected server error → `500 INTERNAL_ERROR` with a generic message.
- CORS: only origins in `CORS_ORIGINS`; methods `GET`, `OPTIONS`.

## Quick check

```powershell
curl.exe -s http://localhost:3001/api/health
curl.exe -s http://localhost:3001/api/catalog/stats
curl.exe -s http://localhost:3001/api/chapters/742
```
