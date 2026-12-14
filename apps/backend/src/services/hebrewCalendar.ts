/**
 * Hebrew calendar helpers on civil ISO dates (`YYYY-MM-DD`), using the built-in
 * Intl Hebrew calendar (design decision D16: no extra dependency).
 *
 * Dates are handled as UTC midnights, so arithmetic never crosses a DST change.
 */

import type { Weekday } from '@learning-tracker/shared';

const HEBREW = new Intl.DateTimeFormat('en-u-ca-hebrew', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const DAY_MS = 86_400_000;
/** Hebrew year minus Gregorian year in the autumn (5787 − 2026). */
const YEAR_OFFSET = 3761;

export const MIN_HEBREW_YEAR = 5700;
export const MAX_HEBREW_YEAR = 6000;

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toIso = (date: Date) => date.toISOString().slice(0, 10);

/** Adds `days` (may be negative) to an ISO date. */
export function addDays(iso: string, days: number): string {
  return toIso(new Date(toDate(iso).getTime() + days * DAY_MS));
}

/** Number of days from `from` to `to` (0 when equal, negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY_MS);
}

/** Day of the week: 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (iso: string) => toDate(iso).getUTCDay() as Weekday;

/** True for a real calendar date written as `YYYY-MM-DD`. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = toDate(value);
  return !Number.isNaN(date.getTime()) && toIso(date) === value;
}

function hebrewParts(iso: string) {
  const parts = HEBREW.formatToParts(toDate(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { day: Number(get('day')), month: get('month'), year: Number(get('year')) };
}

/** 1 Tishrei of a Hebrew year, as a civil date. It always falls between 5 Sep and 5 Oct. */
export function roshHashanah(hebrewYear: number): string {
  const first = `${hebrewYear - YEAR_OFFSET}-09-01`;
  for (let i = 0; i < 40; i++) {
    const iso = addDays(first, i);
    const h = hebrewParts(iso);
    if (h.day === 1 && h.month === 'Tishri' && h.year === hebrewYear) return iso;
  }
  throw new Error(`1 Tishrei ${hebrewYear} not found`);
}

/** The dates of an annual plan (D9): 1 Tishrei until 29 Elul of the same Hebrew year. */
export function annualRange(hebrewYear: number): { startDate: string; endDate: string } {
  return {
    startDate: roshHashanah(hebrewYear),
    endDate: addDays(roshHashanah(hebrewYear + 1), -1),
  };
}

const JERUSALEM = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The civil date in Israel at the moment `now` (D16: days change at midnight, Asia/Jerusalem). */
export function jerusalemDate(now: Date): string {
  return JERUSALEM.format(now);
}
