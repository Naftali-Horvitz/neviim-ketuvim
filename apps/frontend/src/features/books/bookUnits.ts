import type { CustomUnitType } from '@learning-tracker/shared';
import { hebrewNumeral } from '../../lib/dates.ts';
import { countUnits } from '../../lib/learning.ts';

/** The limits that the server accepts. */
export const BOOK_TITLE_MAX = 120;
export const BOOK_UNITS_MAX = 900;

export const isUnitCount = (n: number) => Number.isInteger(n) && n >= 1 && n <= BOOK_UNITS_MAX;

const label = (type: CustomUnitType, position: number) => {
  if (type === 'page' || type === 'lesson') return String(position);
  return hebrewNumeral(type === 'daf' ? position + 1 : position);
};

/** How the server will number the units: `26 פרקים: א׳–כ״ו`. A tractate starts at daf ב׳. */
export function previewUnits(type: CustomUnitType, count: number): string {
  const [first, last] = [label(type, 1), label(type, count)];
  return `${countUnits(count, type)}: ${count === 1 ? first : `${first}–${last}`}`;
}
