import type { LeafUnit } from '@learning-tracker/shared';

/**
 * `פרק אחד`, `3 פרקים`. Every collection in the catalog is learned by chapters for now; when
 * one with other units is added (daf, siman…), the API has to say which unit a track counts.
 */
export const countUnits = (n: number) =>
  n === 1 ? 'פרק אחד' : `${n.toLocaleString('he-IL')} פרקים`;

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
