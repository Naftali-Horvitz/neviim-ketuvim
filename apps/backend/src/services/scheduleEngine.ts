/**
 * Schedule engine (design §3): pure functions, no stored daily rows.
 *
 * A track's leaves (the units that are marked as learned) are spread over its days:
 * with N leaves and D days, q = ⌊N/D⌋ and r = N mod D; the first r days get q + 1 leaves
 * and the others get q (D11: 8 leaves in 3 days → 3, 3, 2). Every day of the range counts
 * (D10); when N < D the last days have no leaves. The schedule never re-plans (D12).
 */
import { addDays, daysBetween } from './hebrewCalendar.ts';

/** One day of a schedule: its 0-based index, date and leaf range `[from, to)`. */
export type DayPortion = { index: number; date: string; from: number; to: number };

/** The leaf range of day `index` (0-based) when `leafCount` leaves are spread over `dayCount` days. */
export function portionOfDay(index: number, leafCount: number, dayCount: number) {
  const q = Math.floor(leafCount / dayCount);
  const r = leafCount % dayCount;
  const from = index < r ? index * (q + 1) : r * (q + 1) + (index - r) * q;
  return { from, to: from + (index < r ? q + 1 : q) };
}

/** Every day from `startDate` to `endDate` (inclusive) with its portion of `leafCount` leaves. */
export function buildDays(leafCount: number, startDate: string, endDate: string): DayPortion[] {
  const dayCount = daysBetween(startDate, endDate) + 1;
  return Array.from({ length: dayCount }, (_, index) => ({
    index,
    date: addDays(startDate, index),
    ...portionOfDay(index, leafCount, dayCount),
  }));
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
