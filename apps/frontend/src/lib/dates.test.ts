import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  formatGregorianDate,
  formatHebrewDate,
  hebrewDate,
  hebrewMonthRange,
  hebrewNumeral,
  hebrewYearRange,
  todayIso,
} from './dates.ts';

describe('hebrewNumeral', () => {
  it.each([
    [1, 'א׳'],
    [10, 'י׳'],
    [15, 'ט״ו'],
    [16, 'ט״ז'],
    [23, 'כ״ג'],
    [30, 'ל׳'],
    [119, 'קי״ט'],
    [150, 'ק״נ'],
    [787, 'תשפ״ז'],
    [900, 'תת״ק'],
  ])('%i → %s', (n, expected) => {
    expect(hebrewNumeral(n)).toBe(expected);
  });

  it('rejects numbers out of range', () => {
    expect(() => hebrewNumeral(0)).toThrow(RangeError);
    expect(() => hebrewNumeral(1000)).toThrow(RangeError);
  });
});

describe('Hebrew and Gregorian dates', () => {
  it('formats a civil date in the Hebrew calendar', () => {
    expect(hebrewDate('2026-12-03')).toEqual({
      weekday: 'יום חמישי',
      day: 'כ״ג',
      month: 'כסלו',
      year: 'תשפ״ז',
    });
    expect(formatHebrewDate('2026-12-03')).toBe('כ״ג בכסלו');
    expect(formatHebrewDate('2026-09-12', { withYear: true })).toBe('א׳ בתשרי תשפ״ז');
    expect(formatHebrewDate('2027-03-10')).toBe('א׳ באדר ב׳');
  });

  it('formats the Gregorian date', () => {
    expect(formatGregorianDate('2026-12-03')).toBe('3.12.2026');
  });
});

describe('calendar ranges', () => {
  it('finds the Hebrew month and year of a date', () => {
    // Kislev 5787 has 30 days, Tevet 29.
    expect(hebrewMonthRange('2026-12-03')).toEqual({ start: '2026-11-11', end: '2026-12-10' });
    expect(hebrewMonthRange('2026-12-11')).toEqual({ start: '2026-12-11', end: '2027-01-08' });
    const year = { year: 5787, start: '2026-09-12', end: '2027-10-01' };
    expect(hebrewYearRange('2026-12-03')).toEqual(year);
    expect(hebrewYearRange('2026-09-12')).toEqual(year);
    expect(hebrewYearRange('2027-10-01')).toEqual(year);
    expect(hebrewYearRange('2027-10-02').year).toBe(5788);
  });

  it('counts days, also over the DST change', () => {
    expect(daysBetween('2026-12-03', '2027-10-01') + 1).toBe(303);
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
  });

  it("changes the day at midnight in Israel, whatever the browser's time zone", () => {
    expect(todayIso(new Date('2026-12-03T21:59:00Z'))).toBe('2026-12-03');
    expect(todayIso(new Date('2026-12-03T22:01:00Z'))).toBe('2026-12-04');
  });
});
