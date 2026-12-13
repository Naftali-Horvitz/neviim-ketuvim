import { describe, expect, it } from 'vitest';
import {
  buildDays,
  daysBehind,
  isDayComplete,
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
