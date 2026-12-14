import type { ContentUnit } from '@learning-tracker/shared';
import { describe, expect, it } from 'vitest';
import type { ShelfGroup } from '../catalog/shelf.ts';
import {
  countSelected,
  rangeOf,
  selectedType,
  toSelection,
  toUnitIds,
  wholeBook,
} from './selection.ts';

const unit = (id: number, parentId: number | null, leafCount: number, labelHe = '') =>
  ({ id, parentId, leafCount, labelHe, leafType: 'chapter' }) as ContentUnit;

const [A, B, C] = [unit(10, 2, 5), unit(11, 2, 3), unit(12, 3, 4)];
const library: ShelfGroup[] = [
  { id: 2, parentId: 1, title: 'תורה', books: [A!, B!] },
  { id: 3, parentId: 1, title: 'נביאים', books: [C!] },
];
const chapters = [unit(101, 10, 1, 'א׳'), unit(102, 10, 1, 'ב׳')];

describe('track content selection', () => {
  it('expands a collection or a section to its books', () => {
    expect([...toSelection(library, [unit(1, null, 12)]).keys()]).toEqual([10, 11, 12]);
    expect([...toSelection(library, [unit(2, 1, 8)]).keys()]).toEqual([10, 11]);
  });

  it('keeps ranges, and sends units in catalog order whatever the order of choosing', () => {
    const selection = new Map([
      [12, wholeBook(C!)],
      [10, rangeOf(chapters)],
    ]);
    expect(toUnitIds(library, selection)).toEqual([101, 102, 12]);
    expect(countSelected(selection)).toBe(6);
    expect(selectedType(selection)).toBe('chapter');
  });

  it('round-trips the content of a track', () => {
    const selection = toSelection(library, [...chapters, B!]);
    expect(selection.get(10)).toMatchObject({ whole: false, count: 2, label: 'א׳–ב׳' });
    expect(toUnitIds(library, selection)).toEqual([101, 102, 11]);
  });
});
