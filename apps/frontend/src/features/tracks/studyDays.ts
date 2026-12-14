import type { Weekday } from '@learning-tracker/shared';
import { addDays, daysBetween, weekdayIndex } from '../../lib/dates.ts';

/** The days of the week, from Sunday. */
export const WEEKDAYS: { day: Weekday; label: string; name: string }[] = [
  { day: 0, label: 'א׳', name: 'ראשון' },
  { day: 1, label: 'ב׳', name: 'שני' },
  { day: 2, label: 'ג׳', name: 'שלישי' },
  { day: 3, label: 'ד׳', name: 'רביעי' },
  { day: 4, label: 'ה׳', name: 'חמישי' },
  { day: 5, label: 'ו׳', name: 'שישי' },
  { day: 6, label: 'ש׳', name: 'שבת' },
];
export const ALL_DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

export type StudyDaysPreset = 'all' | 'noShabbat' | 'noFridayShabbat';
export const PRESETS: { value: StudyDaysPreset; label: string; days: Weekday[] }[] = [
  { value: 'all', label: 'כל יום', days: ALL_DAYS },
  { value: 'noShabbat', label: 'בלי שבת', days: [0, 1, 2, 3, 4, 5] },
  { value: 'noFridayShabbat', label: 'בלי שישי ושבת', days: [0, 1, 2, 3, 4] },
];

export const presetOf = (days: Weekday[]) =>
  PRESETS.find((p) => p.days.length === days.length && p.days.every((d) => days.includes(d)));

/** `בלי שישי ושבת`, or the chosen days: `בימים א׳, ג׳`. */
export function describeStudyDays(days: Weekday[]): string {
  const labels = WEEKDAYS.filter((w) => days.includes(w.day)).map((w) => w.label);
  return (
    presetOf(days)?.label ??
    (labels.length === 1 ? `ביום ${labels[0]}` : `בימים ${labels.join(', ')}`)
  );
}

const isStudyDay = (iso: string, days: Weekday[]) => days.some((d) => d === weekdayIndex(iso));

/** Number of study days from `start` to `end` (inclusive). */
export function countStudyDays(start: string, end: string, days: Weekday[]): number {
  const total = daysBetween(start, end) + 1;
  if (total < 1) return 0;
  let count = Math.floor(total / 7) * days.length;
  for (let i = total - (total % 7); i < total; i++) {
    if (isStudyDay(addDays(start, i), days)) count++;
  }
  return count;
}

/** The date of study day number `count` (1-based), counting from `start`. */
export function dateOfStudyDay(start: string, count: number, days: Weekday[]): string {
  let date = addDays(start, 7 * Math.floor((count - 1) / days.length));
  for (let left = (count - 1) % days.length; ; date = addDays(date, 1)) {
    if (isStudyDay(date, days) && left-- === 0) return date;
  }
}
