import { describe, expect, it } from 'vitest';
import { formatGregorianDate, formatHebrewDate, hebrewDate, hebrewNumeral } from './dates.ts';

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
