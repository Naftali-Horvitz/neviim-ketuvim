import type { LeafUnit, ScheduleDay } from '@learning-tracker/shared';
import { describe, expect, it } from 'vitest';
import {
  applyToSchedule,
  applyToToday,
  dayKey,
  isDaysChange,
  isMarking,
  isProgressChange,
  markedDay,
  unitKey,
  withMarkedTotals,
} from './marks.ts';

const unit = (id: number, completed = false): LeafUnit => ({
  id,
  unitType: 'chapter',
  titleHe: `פרק ${id}`,
  labelHe: null,
  parentTitleHe: null,
  bookTitleHe: null,
  topicTitleHe: null,
  completed,
});

const day = (date: string, units: LeafUnit[], status: ScheduleDay['status']): ScheduleDay => ({
  date,
  dayNumber: 1,
  status,
  units,
  completedCount: units.filter((u) => u.completed).length,
});

const TODAY = '2026-12-17';
const marks = (...entries: [string, boolean][]) => new Map(entries);

describe('markedDay', () => {
  it('shows a whole day as learned, and back as missed or today when undone', () => {
    const past = day('2026-12-15', [unit(1), unit(2)], 'missed');
    const done = markedDay(past, 't', TODAY, marks([dayKey('t', past.date), true]));
    expect(done.status).toBe('done');
    expect(done.completedCount).toBe(2);
    expect(done.units.every((u) => u.completed)).toBe(true);

    const today = day(TODAY, [unit(3, true)], 'done');
    const undone = markedDay(today, 't', TODAY, marks([dayKey('t', TODAY), false]));
    expect(undone).toMatchObject({ status: 'today', completedCount: 0 });
  });

  it('marks single units, and applies the marks in the order chosen', () => {
    const d = day('2026-12-20', [unit(1), unit(2)], 'upcoming');
    const one = markedDay(d, 't', TODAY, marks([unitKey('t', 1), true]));
    expect(one).toMatchObject({ status: 'upcoming', completedCount: 1 });

    const both = markedDay(d, 't', TODAY, marks([unitKey('t', 1), true], [unitKey('t', 2), true]));
    expect(both.status).toBe('done');

    // The whole day undone after one unit was marked: nothing is left marked.
    const later = marks([unitKey('t', 1), true], [dayKey('t', d.date), false]);
    expect(markedDay(d, 't', TODAY, later).completedCount).toBe(0);
  });

  it('leaves other tracks and days as they are', () => {
    const d = day('2026-12-15', [unit(1)], 'missed');
    const other = marks([dayKey('other', d.date), true], [dayKey('t', '2026-12-16'), true]);
    expect(markedDay(d, 't', TODAY, other)).toBe(d);
    expect(isMarking(d, 't', other)).toBe(false);
    expect(isMarking(d, 't', marks([unitKey('t', 1), false]))).toBe(true);
  });
});

describe('applying what the server answered', () => {
  const done = day('2026-12-15', [unit(1, true)], 'done');
  const missed = day('2026-12-15', [unit(1)], 'missed');
  const other = day('2026-12-16', [unit(2)], 'missed');
  const change = { trackId: 't', completedCount: 7, daysBehind: 1, day: done };

  it('puts the day and the totals into the board', () => {
    const schedule = {
      trackId: 't',
      today: TODAY,
      startDate: '2026-12-01',
      endDate: '2027-01-01',
      dayCount: 2,
      leafCount: 2,
      leafType: 'chapter',
      completedCount: 6,
      daysBehind: 2,
      days: [missed, other],
    };
    const after = applyToSchedule(schedule, change);
    expect(after).toMatchObject({ completedCount: 7, daysBehind: 1, days: [done, other] });
    expect(applyToSchedule({ ...schedule, trackId: 'x' }, change)).toEqual({
      ...schedule,
      trackId: 'x',
    });
    // Several days marked at once.
    const otherDone = day('2026-12-16', [unit(2, true)], 'done');
    const both = { trackId: 't', completedCount: 8, daysBehind: 0, days: [done, otherDone] };
    expect(applyToSchedule(schedule, both)).toMatchObject({
      completedCount: 8,
      daysBehind: 0,
      days: [done, otherDone],
    });
  });

  it("updates the track in today's list, and its day only when it is today's", () => {
    const track = {
      id: 't',
      title: 'תנ״ך',
      status: 'active' as const,
      leafCount: 2,
      leafType: 'chapter',
      completedCount: 6,
      daysBehind: 2,
      day: missed,
      tomorrow: other,
    };
    const today = { date: '2026-12-15', tracks: [track, { ...track, id: 'x' }] };
    const after = applyToToday(today, change);
    expect(after.tracks[0]).toMatchObject({ completedCount: 7, daysBehind: 1, day: done });
    expect(after.tracks[1]).toEqual(today.tracks[1]);
    // Tomorrow's portion was marked: today's portion stays as it is.
    const marked = { ...other, status: 'done' as const };
    const later = applyToToday(today, { ...change, day: marked });
    expect(later.tracks[0]!.day).toBe(missed);
    expect(later.tracks[0]!.tomorrow).toBe(marked);
  });
});

describe('isProgressChange', () => {
  it('tells the answer of this server from those of older ones', () => {
    expect(isProgressChange({ trackId: 't', completedCount: 1, daysBehind: 0, day: null })).toBe(
      true,
    );
    expect(isProgressChange({ date: '2026-12-15', status: 'done' })).toBe(false); // a day
    expect(isProgressChange(undefined)).toBe(false); // 204
    expect(isDaysChange({ trackId: 't', completedCount: 1, daysBehind: 0, days: [] })).toBe(true);
    expect(isDaysChange({ trackId: 't', completedCount: 1, daysBehind: 0, day: null })).toBe(false);
  });
});

describe('withMarkedTotals', () => {
  const missed = day('2026-12-15', [unit(1), unit(2)], 'missed');
  const upcoming = day('2026-12-20', [unit(3)], 'upcoming');
  const schedule = {
    trackId: 't',
    today: TODAY,
    startDate: '2026-12-01',
    endDate: '2027-01-01',
    dayCount: 2,
    leafCount: 3,
    leafType: 'chapter',
    completedCount: 10,
    daysBehind: 4,
    days: [missed, upcoming],
  };
  const shown = (m: Map<string, boolean>) =>
    withMarkedTotals(
      schedule,
      schedule.days.map((d) => markedDay(d, 't', TODAY, m)),
    );

  it('counts a marked missed day at once: more learned, one day less behind', () => {
    const after = shown(marks([dayKey('t', missed.date), true]));
    expect(after).toMatchObject({ completedCount: 12, daysBehind: 3 });
  });

  it('counts a unit marked ahead of time, without changing the days behind', () => {
    expect(shown(marks([unitKey('t', 3), true]))).toMatchObject({
      completedCount: 11,
      daysBehind: 4,
    });
  });

  it("keeps the server's totals when nothing is waiting", () => {
    expect(shown(marks())).toMatchObject({ completedCount: 10, daysBehind: 4 });
  });
});
