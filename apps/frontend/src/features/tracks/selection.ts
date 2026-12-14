import type { ContentUnit, TrackUnit } from '@learning-tracker/shared';
import { commonType } from '../../lib/learning.ts';
import type { ShelfGroup } from '../catalog/shelf.ts';

/** What was chosen of one book: all of it, or a range of its units. */
export type BookChoice = { count: number; leafType: string | null } & (
  { whole: true } | { whole: false; unitIds: number[]; label: string }
);

/** Chosen books by book id. */
export type Selection = ReadonlyMap<number, BookChoice>;

export const wholeBook = (book: ContentUnit): BookChoice => ({
  whole: true,
  count: book.leafCount,
  leafType: book.leafType,
});

/** Units of a book as a range, e.g. `א׳–ע׳`. */
export function rangeOf(units: Pick<ContentUnit, 'id' | 'labelHe' | 'leafType'>[]): BookChoice {
  const [first, last] = [units[0]!, units.at(-1)!];
  return {
    whole: false,
    unitIds: units.map((u) => u.id),
    count: units.length,
    leafType: commonType(units.map((u) => u.leafType)),
    label: first === last ? (first.labelHe ?? '') : `${first.labelHe}–${last.labelHe}`,
  };
}

/** The selection that stands for a track's content (a collection or section means its books). */
export function toSelection(
  library: ShelfGroup[],
  units: Pick<TrackUnit, 'id' | 'parentId' | 'labelHe' | 'leafType'>[],
): Selection {
  const ids = new Set(units.map((u) => u.id));
  const selection = new Map<number, BookChoice>();
  for (const { id, parentId, books } of library) {
    const all = ids.has(id) || (parentId !== null && ids.has(parentId));
    for (const book of books) {
      const chapters = units.filter((u) => u.parentId === book.id);
      if (all || ids.has(book.id)) selection.set(book.id, wholeBook(book));
      else if (chapters.length > 0) selection.set(book.id, rangeOf(chapters));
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
