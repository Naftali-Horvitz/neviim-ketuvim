/** Private books that a user adds. */
import type { ContentUnit } from './content.ts';

/** What a custom book can be divided into. */
export type CustomUnitType = 'chapter' | 'daf' | 'siman' | 'page' | 'lesson';

/**
 * A custom book: a root unit whose children are the units that are marked as learned.
 * It has the shape of a catalog unit, with a null `catalogKey`.
 */
export type CustomBook = ContentUnit;

/** `POST /api/my-books`. */
export type CustomBookCreate = { title: string; unitType: CustomUnitType; unitCount: number };

/** `PATCH /api/my-books/:bookId`: at least one field. */
export type CustomBookUpdate = { title?: string; unitCount?: number };
