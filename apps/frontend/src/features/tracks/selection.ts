import type { ContentUnit, TrackUnit } from '@learning-tracker/shared';
import { commonType } from '../../lib/learning.ts';
import type { ShelfGroup } from '../catalog/shelf.ts';

/** What was chosen of one book: all of it, or some of its units (chapters, dafim, simanim…). */
export type BookChoice = { count: number; leafType: string | null } & (
  { whole: true } | { whole: false; unitIds: number[]; label: string }
);

/** Chosen books by book id. */
export type Selection = ReadonlyMap<number, BookChoice>;

export const wholeBook = (book: Pick<ContentUnit, 'leafCount' | 'leafType'>): BookChoice => ({
  whole: true,
  count: book.leafCount,
  leafType: book.leafType,
});

/** A unit of a book, as needed to choose it. */
export type PartUnit = Pick<ContentUnit, 'id' | 'labelHe' | 'leafType' | 'leafCount' | 'position'>;

/**
 * Some units of a book, in book order, with a label of their runs: `א׳–ה׳, ט׳, י״ב–ט״ו`.
 * Units next to each other in the book (by position) make one run.
 */
export function partsOf(units: PartUnit[]): BookChoice {
  const sorted = [...units].sort((a, b) => a.position - b.position);
  const runs: PartUnit[][] = [];
  for (const unit of sorted) {
    const run = runs.at(-1);
    if (run && run.at(-1)!.position + 1 === unit.position) run.push(unit);
    else runs.push([unit]);
  }
  return {
    whole: false,
    unitIds: sorted.map((u) => u.id),
    count: sorted.reduce((sum, u) => sum + u.leafCount, 0),
    leafType: commonType(sorted.map((u) => u.leafType)),
    label: runs
      .map((run) =>
        run.length === 1 ? (run[0]!.labelHe ?? '') : `${run[0]!.labelHe}–${run.at(-1)!.labelHe}`,
      )
      .join(', '),
  };
}

/** The selection that stands for a track's content (a collection or section means its books). */
export function toSelection(
  library: ShelfGroup[],
  units: (PartUnit & Pick<TrackUnit, 'parentId'>)[],
): Selection {
  const ids = new Set(units.map((u) => u.id));
  const selection = new Map<number, BookChoice>();
  for (const { id, parentId, books } of library) {
    const all = ids.has(id) || (parentId !== null && ids.has(parentId));
    for (const book of books) {
      const chapters = units.filter((u) => u.parentId === book.id);
      if (all || ids.has(book.id)) selection.set(book.id, wholeBook(book));
      else if (chapters.length > 0) selection.set(book.id, partsOf(chapters));
    }
  }
  return selection;
}

/** The unit ids to send to the API, in catalog order. */
export function toUnitIds(library: ShelfGroup[], selection: Selection): number[] {
  return library
    .flatMap((group) => group.books)
    .flatMap((book) => {
      const choice = selection.get(book.id);
      if (!choice) return [];
      return choice.whole ? [book.id] : choice.unitIds;
    });
}

export const countSelected = (selection: Selection) =>
  [...selection.values()].reduce((sum, choice) => sum + choice.count, 0);

/** Type of the chosen units, or null when they are of different types. */
export const selectedType = (selection: Selection) =>
  commonType([...selection.values()].map((choice) => choice.leafType));
