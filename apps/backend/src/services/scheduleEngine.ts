/**
 * Schedule engine (design §3): pure functions, no stored daily rows.
 *
 * A track's leaves (the units that are marked as learned) are spread over its days:
 * with N leaves and D days, q = ⌊N/D⌋ and r = N mod D; the first r days get q + 1 leaves
 * and the others get q (D11: 8 leaves in 3 days → 3, 3, 2). D counts the study days: those of
 * the range that fall on the chosen days of the week (D22; every day by default). The other days
 * stay in the schedule without leaves. When N < D the last study days have no leaves. The schedule never re-plans (D12).
 *
 * A few daily cycles learn two leaves on one day (the daily Rambam: סדר התפילה 4 and 5). Such a
 * leaf is joined to the leaf before it: the leaves are spread as places, a joined leaf sharing the
 * place of the one before it.
 */
import type { Weekday } from '@learning-tracker/shared';
import { addDays, daysBetween, weekdayOf } from './hebrewCalendar.ts';

export const ALL_DAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** One day of a schedule: its 0-based index, date and leaf range `[from, to)`. */
export type DayPortion = { index: number; date: string; from: number; to: number };

/** The leaf range of day `index` (0-based) when `leafCount` leaves are spread over `dayCount` days. */
export function portionOfDay(index: number, leafCount: number, dayCount: number) {
  const q = Math.floor(leafCount / dayCount);
  const r = leafCount % dayCount;
  const from = index < r ? index * (q + 1) : r * (q + 1) + (index - r) * q;
  return { from, to: from + (index < r ? q + 1 : q) };
}

/**
 * The first leaf of every place, then `leafCount`: a leaf whose index is in `joined` shares the
 * place of the leaf before it.
 */
export function placeStarts(leafCount: number, joined: readonly number[] = []): number[] {
  const isJoined = new Set(joined);
  const starts: number[] = [];
  for (let i = 0; i < leafCount; i++) if (i === 0 || !isJoined.has(i)) starts.push(i);
  starts.push(leafCount);
  return starts;
}

/** Number of study days from `startDate` to `endDate` (inclusive). */
export function countStudyDays(
  startDate: string,
  endDate: string,
  studyDays: readonly Weekday[],
): number {
  const total = daysBetween(startDate, endDate) + 1;
  let count = Math.floor(total / 7) * studyDays.length;
  for (let i = total - (total % 7); i < total; i++) {
    if (studyDays.includes(weekdayOf(addDays(startDate, i)))) count++;
  }
  return count;
}

/** The date of study day number `count` (1-based), counting from `startDate`. */
export function dateOfStudyDay(
  startDate: string,
  count: number,
  studyDays: readonly Weekday[],
): string {
  let date = startDate;
  for (let left = count; ; date = addDays(date, 1)) {
    if (studyDays.includes(weekdayOf(date)) && --left === 0) return date;
  }
}

/**
 * Every day from `startDate` to `endDate` (inclusive) with its portion of `leafCount` leaves.
 * A day that is not a study day gets an empty portion. `joined`: the indexes of the leaves learned
 * with the leaf before them.
 */
export function buildDays(
  leafCount: number,
  startDate: string,
  endDate: string,
  studyDays: readonly Weekday[] = ALL_DAYS,
  joined: readonly number[] = [],
): DayPortion[] {
  const studyDayCount = countStudyDays(startDate, endDate, studyDays);
  const starts = placeStarts(leafCount, joined);
  let studied = 0;
  let next = 0;
  return Array.from({ length: daysBetween(startDate, endDate) + 1 }, (_, index) => {
    const date = addDays(startDate, index);
    let portion = { from: next, to: next };
    if (studyDays.includes(weekdayOf(date))) {
      const places = portionOfDay(studied++, starts.length - 1, studyDayCount);
      portion = { from: starts[places.from]!, to: starts[places.to]! };
    }
    next = portion.to;
    return { index, date, ...portion };
  });
}

/** True when the day has leaves and all of them are completed. */
export function isDayComplete(day: DayPortion, completed: readonly boolean[]): boolean {
  if (day.to === day.from) return false;
  for (let i = day.from; i < day.to; i++) if (!completed[i]) return false;
  return true;
}

/** Days before `today` that have leaves and are not fully completed (D12: "behind by X days"). */
export function daysBehind(
  days: readonly DayPortion[],
  completed: readonly boolean[],
  today: string,
) {
  return days.filter((d) => d.date < today && d.to > d.from && !isDayComplete(d, completed)).length;
}

/**
 * A daily cycle (design: daily-learning-and-reading.md §3): its content is spread over `days`
 * study days from `firstStart`, and a new cycle starts every `period` days.
 */
export type CycleRule = { firstStart: string; period: number; days: number; studyDays: Weekday[] };

/** The cycle that contains `today`, or the next one when `today` falls between two cycles. */
export function currentCycle(rule: CycleRule, today: string) {
  const passed = Math.max(0, Math.floor(daysBetween(rule.firstStart, today) / rule.period));
  for (let n = passed; ; n++) {
    const startDate = addDays(rule.firstStart, n * rule.period);
    const endDate = dateOfStudyDay(startDate, rule.days, rule.studyDays);
    if (endDate >= today) return { startDate, endDate, studyDays: [...rule.studyDays] };
  }
}
