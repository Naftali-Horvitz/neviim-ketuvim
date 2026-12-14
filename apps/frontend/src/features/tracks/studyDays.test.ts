import type { Weekday } from '@learning-tracker/shared';
import { describe, expect, it } from 'vitest';
import { ALL_DAYS, countStudyDays, dateOfStudyDay, describeStudyDays } from './studyDays.ts';

const SUN_TO_THU: Weekday[] = [0, 1, 2, 3, 4];

describe('study days', () => {
  it('ends 30 study days after today, without Fridays and Saturdays', () => {
    // 14 December 2026 is a Monday.
    expect(dateOfStudyDay('2026-12-14', 30, ALL_DAYS)).toBe('2027-01-12');
    expect(dateOfStudyDay('2026-12-14', 30, SUN_TO_THU)).toBe('2027-01-24');
  });

  it('counts back the same number of days, from any day of the week', () => {
    for (const days of [ALL_DAYS, SUN_TO_THU, [5] as Weekday[], [1, 3] as Weekday[]]) {
      for (let d = 10; d < 17; d++) {
        for (const count of [1, 2, 7, 30]) {
          const start = `2026-12-${d}`;
          expect(countStudyDays(start, dateOfStudyDay(start, count, days), days)).toBe(count);
        }
      }
    }
    expect(countStudyDays('2026-12-18', '2026-12-19', SUN_TO_THU)).toBe(0);
    expect(countStudyDays('2026-12-18', '2026-12-17', ALL_DAYS)).toBe(0);
  });

  it('describes the choice', () => {
    expect(describeStudyDays(SUN_TO_THU)).toBe('בלי שישי ושבת');
    expect(describeStudyDays([1, 3])).toBe('בימים ב׳, ד׳');
    expect(describeStudyDays([6])).toBe('ביום ש׳');
  });
});
