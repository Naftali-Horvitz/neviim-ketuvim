import { describe, expect, it } from 'vitest';
import {
  buildDays,
  countStudyDays,
  dateOfStudyDay,
  daysBehind,
  isDayComplete,
  placeStarts,
  portionOfDay,
} from '../src/services/scheduleEngine.ts';

const sizes = (leaves: number, days: number) =>
  Array.from({ length: days }, (_, i) => {
    const { from, to } = portionOfDay(i, leaves, days);
    return to - from;
  });

describe('portionOfDay (D11)', () => {
  it('gives the extra units to the first days', () => {
    expect(sizes(8, 3)).toEqual([3, 3, 2]);
    expect(sizes(10, 4)).toEqual([3, 3, 2, 2]);
  });

  it('handles N = D and N < D', () => {
    expect(sizes(3, 3)).toEqual([1, 1, 1]);
    expect(sizes(2, 5)).toEqual([1, 1, 0, 0, 0]);
  });

  it('covers every unit exactly once, in order', () => {
    for (const [n, d] of [
      [929, 385],
      [742, 354],
      [150, 60],
      [1, 1],
      [5, 7],
    ] as const) {
      let next = 0;
      for (let i = 0; i < d; i++) {
        const { from, to } = portionOfDay(i, n, d);
        expect(from).toBe(next);
        next = to;
      }
      expect(next).toBe(n);
    }
  });

  it('spreads the Tanakh over 5787 (385 days): 159 days of 3 chapters, then 2', () => {
    const s = sizes(929, 385);
    expect(s.filter((x) => x === 3)).toHaveLength(159);
    expect(s.filter((x) => x === 2)).toHaveLength(226);
    expect(portionOfDay(82, 929, 385)).toEqual({ from: 246, to: 249 });
  });
});

describe('study days (D22)', () => {
  const SUN_TO_THU = [0, 1, 2, 3, 4] as const;

  it('spreads the units only over the chosen days of the week', () => {
    // 2026-12-03 is a Thursday.
    const days = buildDays(8, '2026-12-03', '2026-12-07', SUN_TO_THU);
    expect(days.map((d) => [d.date.slice(-2), d.to - d.from])).toEqual([
      ['03', 3],
      ['04', 0],
      ['05', 0],
      ['06', 3],
      ['07', 2],
    ]);
    // Days without learning are never "behind", and the order of the units is kept.
    expect(days.map((d) => d.from)).toEqual([0, 3, 3, 3, 6]);
    expect(daysBehind(days, Array(8).fill(false), '2026-12-06')).toBe(1);
  });

  it('counts study days and finds the date of the last one', () => {
    expect(countStudyDays('2026-12-03', '2026-12-07', SUN_TO_THU)).toBe(3);
    expect(countStudyDays('2026-12-04', '2026-12-05', SUN_TO_THU)).toBe(0);
    expect(dateOfStudyDay('2026-12-04', 1, SUN_TO_THU)).toBe('2026-12-06');
    for (const count of [1, 5, 30, 61]) {
      for (const start of ['2026-12-03', '2026-12-05', '2026-12-06']) {
        const end = dateOfStudyDay(start, count, SUN_TO_THU);
        expect(countStudyDays(start, end, SUN_TO_THU)).toBe(count);
      }
    }
    expect(dateOfStudyDay('2026-12-03', 30, [0, 1, 2, 3, 4, 5, 6])).toBe('2027-01-01');
  });
});

describe('buildDays / daysBehind', () => {
  const days = buildDays(8, '2026-12-01', '2026-12-03');

  it('dates every day of the range', () => {
    expect(days).toEqual([
      { index: 0, date: '2026-12-01', from: 0, to: 3 },
      { index: 1, date: '2026-12-02', from: 3, to: 6 },
      { index: 2, date: '2026-12-03', from: 6, to: 8 },
    ]);
  });

  it('counts past days that are not fully learned', () => {
    const completed = [true, true, true, true, false, true, false, false];
    expect(isDayComplete(days[0]!, completed)).toBe(true);
    expect(isDayComplete(days[1]!, completed)).toBe(false);
    expect(daysBehind(days, completed, '2026-12-01')).toBe(0);
    expect(daysBehind(days, completed, '2026-12-03')).toBe(1);
    expect(daysBehind(days, completed, '2027-01-01')).toBe(2);
  });

  it('never counts a day without units', () => {
    const empty = buildDays(1, '2026-12-01', '2026-12-03');
    expect(daysBehind(empty, [true], '2026-12-10')).toBe(0);
  });
});

describe('joined leaves (the daily Rambam)', () => {
  it('spreads places: a joined leaf goes with the leaf before it', () => {
    expect(placeStarts(5)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(placeStarts(5, [2])).toEqual([0, 1, 3, 4, 5]);
    // 7 leaves, leaf 4 joined to 3: 6 places over 2 days, 3 each.
    const days = buildDays(7, '2027-01-01', '2027-01-02', undefined, [4]);
    expect(days.map((d) => [d.from, d.to])).toEqual([
      [0, 3],
      [3, 7],
    ]);
  });
});
