import type { ContentUnit } from '@learning-tracker/shared';
import { api } from '../../lib/api/client.ts';

/** Books shown together, under a section (`תורה`) or directly under their collection. */
export type ShelfGroup = { unit: ContentUnit; books: ContentUnit[] };

/**
 * The books below a unit. A collection may have a level of sections above its books
 * (Tanakh → section → book); then there is one group for each section.
 */
export async function loadShelf(
  unit: ContentUnit,
  children?: ContentUnit[],
): Promise<ShelfGroup[]> {
  const units = children ?? (await api.getChildren(unit.id));
  const first = units[0];
  if (unit.depth === 0 && first && !first.isLeaf) {
    const books = await api.getChildren(first.id);
    if (books[0] && !books[0].isLeaf) {
      const others = await Promise.all(units.slice(1).map((u) => api.getChildren(u.id)));
      return units.map((section, i) => ({
        unit: section,
        books: i === 0 ? books : others[i - 1]!,
      }));
    }
  }
  return [{ unit, books: units }];
}

/** The books of every collection, in catalog order. */
export async function loadLibrary(): Promise<ShelfGroup[]> {
  const collections = await api.getCollections();
  return (await Promise.all(collections.map((c) => loadShelf(c)))).flat();
}
