import type { DayStatus, LeafUnit, ScheduleDay } from '@learning-tracker/shared';

/** Key of a mark for a whole day of a track (see useMarks). */
export const dayKey = (trackId: string, date: string) => `day:${trackId}:${date}`;

/** Key of a mark for one unit (e.g. a chapter) of a track. */
export const unitKey = (trackId: string, unitId: number) => `unit:${trackId}:${unitId}`;

/** The status of a day with something left to learn, as the server gives it. */
function openStatus(date: string, today: string): DayStatus {
  return date < today ? 'missed' : date === today ? 'today' : 'upcoming';
}

function withUnits(
  day: ScheduleDay,
  today: string,
  completed: (unit: LeafUnit) => boolean,
): ScheduleDay {
  const units = day.units.map((u) => ({ ...u, completed: completed(u) }));
  const completedCount = units.filter((u) => u.completed).length;
  const done = units.length > 0 && completedCount === units.length;
  return { ...day, units, completedCount, status: done ? 'done' : openStatus(day.date, today) };
}

/** The day as it will be once the marks chosen for it are saved. */
export function markedDay(
  day: ScheduleDay,
  trackId: string,
  today: string,
  marks: ReadonlyMap<string, boolean>,
): ScheduleDay {
  if (marks.size === 0 || day.units.length === 0) return day;
  let result = day;
  for (const [key, done] of marks) {
    if (key === dayKey(trackId, day.date)) {
      result = withUnits(result, today, () => done);
    } else if (result.units.some((u) => key === unitKey(trackId, u.id))) {
      result = withUnits(result, today, (u) =>
        key === unitKey(trackId, u.id) ? done : u.completed,
      );
    }
  }
  return result;
}

/** Whether a mark for this day, or one of its units, is not confirmed yet. */
export const isMarking = (day: ScheduleDay, trackId: string, marks: ReadonlyMap<string, boolean>) =>
  marks.has(dayKey(trackId, day.date)) || day.units.some((u) => marks.has(unitKey(trackId, u.id)));
