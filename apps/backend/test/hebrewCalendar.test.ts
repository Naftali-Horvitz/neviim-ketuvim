import { describe, expect, it } from 'vitest';
import {
  addDays,
  annualRange,
  daysBetween,
  isIsoDate,
  roshHashanah,
} from '../src/services/hebrewCalendar.ts';

describe('hebrewCalendar', () => {
  it('finds 1 Tishrei', () => {
    expect(roshHashanah(5786)).toBe('2025-09-23');
    expect(roshHashanah(5787)).toBe('2026-09-12');
    expect(roshHashanah(5788)).toBe('2027-10-02');
  });

  it('gives the annual range from 1 Tishrei to 29 Elul', () => {
    // 5786 is a regular year (354 days), 5787 a leap year (385 days).
    expect(annualRange(5786)).toEqual({ startDate: '2025-09-23', endDate: '2026-09-11' });
    expect(annualRange(5787)).toEqual({ startDate: '2026-09-12', endDate: '2027-10-01' });
    expect(daysBetween('2025-09-23', '2026-09-11') + 1).toBe(354);
    expect(daysBetween('2026-09-12', '2027-10-01') + 1).toBe(385);
  });

  it('does date arithmetic on ISO dates', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(daysBetween('2026-12-03', '2026-12-01')).toBe(-2);
  });

  it('accepts only real ISO dates', () => {
    expect(isIsoDate('2026-12-03')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('2026-2-3')).toBe(false);
    expect(isIsoDate(20261203)).toBe(false);
  });
});
