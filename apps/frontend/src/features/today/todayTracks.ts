import type { ScheduleDay, Today, TodayTrack } from '@learning-tracker/shared';

export type DueTrack = TodayTrack & { day: ScheduleDay };

/** The tracks that have something to learn today, and those not finished yet. */
export function dueToday({ tracks }: Today) {
  const due = tracks.filter((t): t is DueTrack => t.day !== null && t.day.units.length > 0);
  return { due, remaining: due.filter((t) => t.day.status !== 'done') };
}

/** Tracks with missed days, the most behind first. */
export const behind = ({ tracks }: Today) =>
  tracks.filter((t) => t.daysBehind > 0).sort((a, b) => b.daysBehind - a.daysBehind);
