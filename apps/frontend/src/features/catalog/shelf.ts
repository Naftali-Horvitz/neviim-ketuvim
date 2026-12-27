import type { ContentUnit } from '@learning-tracker/shared';
import { api } from '../../lib/api/client.ts';

/** Books shown together, under a section (`תורה`) or directly under their collection. */
export type ShelfGroup = {
  id: number;
  parentId: number | null;
  title: string;
  /** The collection the group belongs to (the group itself when it is a collection). */
  collection: { id: number; title: string };
  books: ContentUnit[];
};

const groupOf = (
  unit: ContentUnit,
  books: ContentUnit[],
  collection = { id: unit.id, title: unit.titleHe },
): ShelfGroup => ({
  id: unit.id,
  parentId: unit.parentId,
  title: unit.titleHe,
  collection,
  books,
});

/** The group of the user's own books: not a unit, so its id is one that no unit has. */
const MY_BOOKS = {
  id: 0,
  parentId: null,
  title: 'הספרים שלי',
  collection: { id: 0, title: 'הספרים שלי' },
};

/**
 * The books below a unit. A collection may have a level of sections above its books
 * (Tanakh → section → book); then there is one group for each section. When what is below the
 * sections is numbered (the simanim of the Shulchan Aruch's parts), the sections are the books.
 */
export async function loadShelf(
  unit: ContentUnit,
  children?: ContentUnit[],
): Promise<ShelfGroup[]> {
  const units = children ?? (await api.getChildren(unit.id));
  const first = units[0];
  if (unit.depth === 0 && first && !first.isLeaf && first.number === null) {
    // All the sections at once (one wait, not two): their children are the books when they are
    // not numbered (the simanim of the Shulchan Aruch's parts are numbered: the parts are books).
    const sections = await Promise.all(units.map((u) => api.getChildren(u.id)));
    const books = sections[0]!;
    if (books[0] && !books[0].isLeaf && books[0].number === null) {
      const collection = { id: unit.id, title: unit.titleHe };
      return units.map((section, i) => groupOf(section, sections[i]!, collection));
    }
  }
  return [groupOf(unit, units)];
}

/** Everything a track can be built from: the catalog, in order, then the user's own books. */
export async function loadLibrary(token: string): Promise<ShelfGroup[]> {
  const [collections, myBooks] = await Promise.all([api.getCollections(), api.getMyBooks(token)]);
  const groups = (await Promise.all(collections.map((c) => loadShelf(c)))).flat();
  return myBooks.length > 0 ? [...groups, { ...MY_BOOKS, books: myBooks }] : groups;
}

/** The units of a book; the user's own books (without a catalog key) are private. */
export const loadBookUnits = (token: string, book: ContentUnit) =>
  book.catalogKey === null ? api.getMyBookUnits(token, book.id) : api.getChildren(book.id);
