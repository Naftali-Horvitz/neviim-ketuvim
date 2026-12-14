/**
 * Date display. Dates from the API are ISO `YYYY-MM-DD` civil dates (Asia/Jerusalem); they are
 * formatted as UTC midnights so the result never depends on the browser's time zone.
 */

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];

/** A number 1–999 in Hebrew letters with geresh / gershayim: 1 → א׳, 15 → ט״ו, 787 → תשפ״ז. */
export function hebrewNumeral(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 999) throw new RangeError(`Out of range: ${n}`);
  const rest = n % 100;
  const tail =
    rest === 15 ? 'טו' : rest === 16 ? 'טז' : TENS[Math.floor(rest / 10)]! + ONES[rest % 10]!;
  const letters = HUNDREDS[Math.floor(n / 100)]! + tail;
  return letters.length === 1 ? `${letters}׳` : `${letters.slice(0, -1)}״${letters.slice(-1)}`;
}

const HEBREW = new Intl.DateTimeFormat('he-u-ca-hebrew', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

export type HebrewDate = {
  /** `יום חמישי` */
  weekday: string;
  /** `כ״ג` */
  day: string;
  /** `כסלו` */
  month: string;
  /** `תשפ״ז` */
  year: string;
};

export function hebrewDate(iso: string): HebrewDate {
  const parts = HEBREW.formatToParts(toDate(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    weekday: get('weekday'),
    day: hebrewNumeral(Number(get('day'))),
    month: get('month'),
    year: hebrewNumeral(Number(get('year')) % 1000),
  };
}

/** `כ״ג בכסלו`, or `כ״ג בכסלו תשפ״ז` with the year. */
export function formatHebrewDate(iso: string, { withYear = false } = {}): string {
  const h = hebrewDate(iso);
  return `${h.day} ב${h.month}${withYear ? ` ${h.year}` : ''}`;
}

/** `3.12.2026` */
export function formatGregorianDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d}.${m}.${y}`;
}

const DAY_MS = 86_400_000;

/** Adds `days` (may be negative) to an ISO date. */
export function addDays(iso: string, days: number): string {
  return new Date(toDate(iso).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** Number of days from `from` to `to` (0 when equal). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / DAY_MS);
}

const JERUSALEM = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's civil date in Israel (the same "today" as the backend's). */
export const todayIso = (now = new Date()) => JERUSALEM.format(now);

const HEBREW_PARTS = new Intl.DateTimeFormat('en-u-ca-hebrew', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

function hebrewParts(iso: string) {
  const parts = HEBREW_PARTS.formatToParts(toDate(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { day: Number(get('day')), month: get('month'), year: Number(get('year')) };
}

/** First and last day of the Hebrew month that contains `iso`. */
export function hebrewMonthRange(iso: string): { start: string; end: string } {
  const start = addDays(iso, 1 - hebrewParts(iso).day);
  // A Hebrew month has 29 or 30 days.
  const end = addDays(start, hebrewParts(addDays(start, 29)).day === 30 ? 29 : 28);
  return { start, end };
}

/** The Hebrew year that contains `iso`: 1 Tishrei until 29 Elul. */
export function hebrewYearRange(iso: string): { year: number; start: string; end: string } {
  const { year } = hebrewParts(iso);
  let start = hebrewMonthRange(iso).start;
  while (hebrewParts(start).month !== 'Tishri') start = hebrewMonthRange(addDays(start, -1)).start;
  let end = hebrewMonthRange(iso).end;
  while (hebrewParts(end).month !== 'Elul') end = hebrewMonthRange(addDays(end, 1)).end;
  return { year, start, end };
}

/** Day of the week, 0 = Sunday. */
export const weekdayIndex = (iso: string) => toDate(iso).getUTCDay();
