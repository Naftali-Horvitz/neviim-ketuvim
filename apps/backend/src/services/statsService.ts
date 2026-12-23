import type { CalendarDay, CalendarStatus, Stats, TrackStats } from '@learning-tracker/shared';
import type { AuthUser } from '../auth/verifyToken.ts';
import { readAsUser } from '../auth/withUser.ts';
import { countActiveDays, progressRepository as repo } from '../repositories/progressRepository.ts';
import type { Db } from '../types/db.ts';
import { badRequest, notFound } from '../types/errors.ts';
import { addDays, daysBetween, jerusalemDate } from './hebrewCalendar.ts';
import { daysBehind } from './scheduleEngine.ts';
import { leafTypeOf, makePlan, type Plan } from './scheduleService.ts';

/** Longest calendar range in one request. */
export const CALENDAR_DAYS_MAX = 400;
/** Calendar range when none is given: the last five weeks, today included. */
const DEFAULT_CALENDAR_DAYS = 35;

type Tally = { scheduled: number; completed: number };

/** Units scheduled and completed per date, over all the given plans. */
function tallyByDate(plans: Plan[]): Map<string, Tally> {
  const byDate = new Map<string, Tally>();
  for (const plan of plans) {
    for (const day of plan.days) {
      if (day.to === day.from) continue;
      const tally = byDate.get(day.date) ?? { scheduled: 0, completed: 0 };
      tally.scheduled += day.to - day.from;
      for (let i = day.from; i < day.to; i++) if (plan.completed[i]) tally.completed++;
      byDate.set(day.date, tally);
    }
  }
  return byDate;
}

function statusOf(date: string, tally: Tally | undefined, today: string): CalendarStatus {
  if (!tally) return 'rest';
  if (tally.completed === tally.scheduled) return 'done';
  if (date > today) return 'upcoming';
  if (date === today) return 'today';
  return tally.completed > 0 ? 'partial' : 'skipped';
}

/** Statistics over all the user's tracks or one of them. Every query runs as the user (RLS). */
export function createStatsService(db: Db, now: () => Date = () => new Date()) {
  return {
    getStats(
      user: AuthUser,
      options: { trackId?: string; from?: string; to?: string } = {},
    ): Promise<Stats> {
      const today = jerusalemDate(now());
      const to = options.to ?? today;
      const from = options.from ?? addDays(to, 1 - DEFAULT_CALENDAR_DAYS);
      const span = daysBetween(from, to) + 1;
      if (span < 1) throw badRequest('to must not be before from');
      if (span > CALENDAR_DAYS_MAX) {
        throw badRequest(`The calendar may span at most ${CALENDAR_DAYS_MAX} days`);
      }

      return readAsUser(db, user, async (tx) => {
        let headers = await repo.findAllHeaders(tx);
        if (options.trackId) {
          headers = headers.filter((h) => h.id === options.trackId);
          if (headers.length === 0) throw notFound('Track not found');
        }
        const ids = headers.map((h) => h.id);
        const leaves = await repo.findLeaves(tx, ids);
        const plans: Plan[] = [];
        const tracks = headers.map((header): TrackStats => {
          const trackLeaves = leaves.get(header.id)!;
          const plan = makePlan(header, trackLeaves);
          if (plan) plans.push(plan);
          return {
            id: header.id,
            title: header.title,
            leafCount: trackLeaves.length,
            leafType: leafTypeOf(trackLeaves),
            completedCount: trackLeaves.filter((l) => l.completed).length,
            daysBehind: plan ? daysBehind(plan.days, plan.completed, today) : 0,
          };
        });

        const tallies = tallyByDate(plans);
        let completedDays = 0;
        let partialDays = 0;
        let skippedDays = 0;
        for (const [date, tally] of tallies) {
          if (date > today) continue;
          const status = statusOf(date, tally, today);
          if (status === 'done') completedDays++;
          else if (status === 'partial') partialDays++;
          else if (status === 'skipped') skippedDays++;
        }

        const calendar: CalendarDay[] = Array.from({ length: span }, (_, i) => {
          const date = addDays(from, i);
          const tally = tallies.get(date);
          return {
            date,
            status: statusOf(date, tally, today),
            scheduledCount: tally?.scheduled ?? 0,
            completedCount: tally?.completed ?? 0,
          };
        });

        return {
          today,
          trackId: options.trackId ?? null,
          leafCount: tracks.reduce((n, t) => n + t.leafCount, 0),
          leafType: leafTypeOf([...leaves.values()].flat()),
          completedCount: tracks.reduce((n, t) => n + t.completedCount, 0),
          activeDays: ids.length > 0 ? await countActiveDays(tx, ids) : 0,
          completedDays,
          partialDays,
          skippedDays,
          tracks,
          calendar,
        };
      });
    },
  };
}

export type StatsService = ReturnType<typeof createStatsService>;
