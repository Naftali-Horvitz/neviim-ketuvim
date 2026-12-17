import type { LeafUnit, ScheduleDay } from '@learning-tracker/shared';
import { describe, expect, it } from 'vitest';
import { dayKey, isMarking, markedDay, unitKey } from './marks.ts';

const unit = (id: number, completed = false): LeafUnit => ({
  id,
  unitType: 'chapter',
  titleHe: `פרק ${id}`,
  labelHe: null,
  parentTitleHe: null,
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
