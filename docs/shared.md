# Shared package

`packages/shared` (`@learning-tracker/shared`) holds the API contract: TypeScript types used by both
the backend (to produce responses) and the frontend (to consume them).

```text
src/
├── content.ts   ContentUnit, ContentUnitRef, ContentUnitWithAncestors, CollectionStats
├── customContent.ts  CustomBook, CustomBookCreate, CustomBookUpdate, CustomUnitType
├── catalog.ts   CatalogStats; legacy BookSection, Book, Chapter, ChapterWithBook
├── api.ts       ApiSuccess<T>, ApiErrorBody, ApiErrorCode, HealthStatus
└── index.ts     Re-exports
```

## Rules

- **Type-only.** Import with `import type { … } from '@learning-tracker/shared'`. No runtime code, so
  no build step and nothing from it is loaded at runtime.
- Add only what both sides actually need — do not move app-specific code here.
- If runtime validation schemas are ever shared, this package will need a build step; update this
  document when that happens.
