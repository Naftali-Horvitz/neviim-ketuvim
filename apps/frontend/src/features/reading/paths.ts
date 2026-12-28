import type { ContentUnit } from '@learning-tracker/shared';

/** Where a reader link was opened from, so the back arrow returns there. */
export type ReaderState = { back?: string } | null;

/** A unit in reading mode: its division, where every cell is a link. */
export const readingPath = (id: number) => `/catalog/${id}/read`;

/** Where a cell of reading mode leads: one level down, or the reading screen on the last level. */
export const readingTarget = (unit: ContentUnit) =>
  unit.isLeaf ? `/read/${unit.id}` : readingPath(unit.id);
