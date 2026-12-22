import type {
  DaysChange,
  DayStatus,
  LeafUnit,
  ProgressChange,
  ScheduleDay,
  Today,
  TrackSchedule,
} from '@learning-tracker/shared';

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

/** Whether a server's answer to a mark is a `ProgressChange` (servers before it answered less). */
export const isProgressChange = (answer: unknown): answer is ProgressChange =>
  typeof answer === 'object' &&
  answer !== null &&
  'trackId' in answer &&
  'completedCount' in answer &&
  'daysBehind' in answer &&
  'day' in answer;

/** Whether a server's answer is a `DaysChange` (several days marked at once). */
export const isDaysChange = (answer: unknown): answer is DaysChange =>
  typeof answer === 'object' &&
  answer !== null &&
  'trackId' in answer &&
  'completedCount' in answer &&
  'daysBehind' in answer &&
  'days' in answer &&
  Array.isArray(answer.days);

/** The board after a change the server confirmed (see `ProgressChange` and `DaysChange`). */
export function applyToSchedule(
  schedule: TrackSchedule,
  change: ProgressChange | DaysChange,
): TrackSchedule {
  if (change.trackId !== schedule.trackId) return schedule;
  const changed = new Map(
    ('days' in change ? change.days : change.day ? [change.day] : []).map((d) => [d.date, d]),
  );
  return {
    ...schedule,
    completedCount: change.completedCount,
    daysBehind: change.daysBehind,
    days: changed.size > 0 ? schedule.days.map((d) => changed.get(d.date) ?? d) : schedule.days,
  };
}

/** "Today" after a change the server confirmed. */
export function applyToToday(today: Today, change: ProgressChange): Today {
  return {
    ...today,
    tracks: today.tracks.map((t) =>
      t.id !== change.trackId
        ? t
        : {
            ...t,
            completedCount: change.completedCount,
            daysBehind: change.daysBehind,
            day: t.day && change.day?.date === t.day.date ? change.day : t.day,
            tomorrow: t.tomorrow && change.day?.date === t.tomorrow.date ? change.day : t.tomorrow,
          },
    ),
  };
}

/**
 * The board's totals with the marks not saved yet: `days` are the board's days with the marks
 * applied (`markedDay`, in the same order). The changes are added to the server's totals, so they
 * stay its numbers once the answer arrives.
 */
export function withMarkedTotals(schedule: TrackSchedule, days: ScheduleDay[]): TrackSchedule {
  let completed = 0;
  let missed = 0;
  days.forEach((day, i) => {
    const loaded = schedule.days[i]!;
    completed += day.completedCount - loaded.completedCount;
    missed += Number(day.status === 'missed') - Number(loaded.status === 'missed');
  });
  return {
    ...schedule,
    days,
    completedCount: schedule.completedCount + completed,
    daysBehind: schedule.daysBehind + missed,
  };
}
