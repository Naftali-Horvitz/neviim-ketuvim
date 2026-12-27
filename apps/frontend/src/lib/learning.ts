import type { LeafUnit } from '@learning-tracker/shared';

/** Nouns of the units that are marked as learned, by unit type code: singular, one, plural. */
const UNIT_NOUNS: Record<string, { singular: string; one: string; plural: string }> = {
  chapter: { singular: 'פרק', one: 'פרק אחד', plural: 'פרקים' },
  daf: { singular: 'דף', one: 'דף אחד', plural: 'דפים' },
  siman: { singular: 'סימן', one: 'סימן אחד', plural: 'סימנים' },
  page: { singular: 'עמוד', one: 'עמוד אחד', plural: 'עמודים' },
  amud: { singular: 'עמוד', one: 'עמוד אחד', plural: 'עמודים' },
  lesson: { singular: 'שיעור', one: 'שיעור אחד', plural: 'שיעורים' },
  mishnah: { singular: 'משנה', one: 'משנה אחת', plural: 'משניות' },
  seif: { singular: 'סעיף', one: 'סעיף אחד', plural: 'סעיפים' },
  halacha: { singular: 'הלכה', one: 'הלכה אחת', plural: 'הלכות' },
  mitzvah: { singular: 'מצווה', one: 'מצווה אחת', plural: 'מצוות' },
  paragraph: { singular: 'פסקה', one: 'פסקה אחת', plural: 'פסקאות' },
};
const MIXED = { singular: 'יחידת לימוד', one: 'יחידת לימוד אחת', plural: 'יחידות לימוד' };

/** The nouns of a unit type; general ones for null (units of different types) or a new type. */
export const unitNouns = (type: string | null) => (type && UNIT_NOUNS[type]) || MIXED;

/** `פרק אחד`, `3 דפים`, by the `leafType` (or `unitType`) that the API reports. */
export const countUnits = (n: number, type: string | null) =>
  n === 1 ? unitNouns(type).one : `${n.toLocaleString('he-IL')} ${unitNouns(type).plural}`;

/** The type that all the given ones share, or null when they differ. */
export const commonType = (types: (string | null)[]): string | null =>
  types.length > 0 && types.every((t) => t === types[0]) ? types[0]! : null;

/** `יום אחד`, `3 ימים`. */
export const countDays = (n: number) => (n === 1 ? 'יום אחד' : `${n.toLocaleString('he-IL')} ימים`);

/** Whole percents; never shows 100% before everything is learned. */
export const percent = (done: number, total: number) =>
  total === 0 ? 0 : Math.floor((done / total) * 100);

/** Consecutive units as a short title: `שמואל א ט״ו–י״ז`, `רות ד׳ · איכה א׳–ב׳`. */
export function portionTitle(units: Pick<LeafUnit, 'titleHe' | 'labelHe' | 'parentTitleHe'>[]) {
  const groups: (typeof units)[] = [];
  for (const unit of units) {
    const last = groups.at(-1);
    if (last && last[0]!.parentTitleHe === unit.parentTitleHe) last.push(unit);
    else groups.push([unit]);
  }
  return groups
    .map((group) => {
      const [first, last] = [group[0]!, group.at(-1)!];
      if (first === last || !last.labelHe) return first.titleHe;
      return `${first.titleHe}–${last.labelHe}`;
    })
    .join(' · ');
}

/**
 * How the server spreads units over days (D11), for previews: the first `extraDays` days get
 * `perDay + 1` units, the others `perDay`.
 */
export function splitEvenly(units: number, days: number) {
  const extraDays = units % days;
  const perDay = Math.floor(units / days);
  return {
    perDay,
    extraDays,
    /** Units scheduled before day number `day` (0-based). */
    unitsBefore: (day: number) => perDay * day + Math.min(day, extraDays),
  };
}

/** The class of a grid of units: wider cells when a label is long (פ״ד–קס״ו, ד׳, ח׳). */
export const gridClass = (units: { labelHe: string | null; titleHe: string }[]) =>
  units.some((u) => (u.labelHe ?? u.titleHe).length > 4) ? 'chapters chapters--wide' : 'chapters';
