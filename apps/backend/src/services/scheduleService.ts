import type {
  DaysChange,
  DaysUpdate,
  DayStatus,
  LeafUnit,
  ProgressChange,
  ScheduleDay,
  Today,
  TodayTrack,
  TrackSchedule,
} from '@learning-tracker/shared';
import type { AuthUser } from '../auth/verifyToken.ts';
import { readAsUser, withUser } from '../auth/withUser.ts';
import {
  progressRepository as repo,
  type TrackHeader,
} from '../repositories/progressRepository.ts';
import type { Db } from '../types/db.ts';
import { badRequest, notFound } from '../types/errors.ts';
import { addDays, isIsoDate, jerusalemDate } from './hebrewCalendar.ts';
import { buildDays, daysBehind, isDayComplete, type DayPortion } from './scheduleEngine.ts';

/** Parses an optional `from` / `to` query value. */
export function parseOptionalDate(value: unknown, name: string): string | undefined {
  if (value === undefined) return undefined;
  if (!isIsoDate(value)) throw badRequest(`${name} must be a date (YYYY-MM-DD)`);
  return value;
}

/** The most days one request may mark (a little over a year of a daily track would be ~400). */
export const MAX_DAYS = 1000;

/** Validates a `PUT /api/tracks/:trackId/days` body: exactly `{ dates, completed }`. */
export function parseDaysUpdate(body: unknown): DaysUpdate {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw badRequest('Body must be a JSON object');
  }
  const { dates, completed, ...rest } = body as Record<string, unknown>;
  const unknownKey = Object.keys(rest)[0];
  if (unknownKey !== undefined) throw badRequest(`Unknown field in body: ${unknownKey}`);
  if (typeof completed !== 'boolean') throw badRequest('completed must be true or false');
  if (!Array.isArray(dates) || dates.length === 0 || dates.length > MAX_DAYS) {
    throw badRequest(`dates must be a list of 1 to ${MAX_DAYS} dates`);
  }
  if (!dates.every(isIsoDate)) throw badRequest('dates must be dates (YYYY-MM-DD)');
  return { dates: [...new Set(dates)], completed };
}

/** A track's leaves laid out on its days. */
export type Plan = {
  header: TrackHeader & { startDate: string; endDate: string };
  leaves: LeafUnit[];
  completed: boolean[];
  days: DayPortion[];
};

export function makePlan(header: TrackHeader, leaves: LeafUnit[]): Plan | null {
  if (header.scheduleKind === 'none' || !header.startDate || !header.endDate) return null;
  const { startDate, endDate, studyDays } = header;
  const joinedIds = new Set(header.joinedUnitIds.map(Number));
  const joined = leaves.flatMap((l, i) => (i > 0 && joinedIds.has(l.id) ? [i] : []));
  return {
    header: { ...header, startDate, endDate },
    leaves,
    completed: leaves.map((l) => l.completed),
    days: buildDays(leaves.length, startDate, endDate, studyDays, joined),
  };
}

function toDay(plan: Plan, day: DayPortion, today: string): ScheduleDay {
  const units = plan.leaves.slice(day.from, day.to);
  let status: DayStatus;
  if (units.length === 0) status = 'rest';
  else if (isDayComplete(day, plan.completed)) status = 'done';
  else if (day.date < today) status = 'missed';
  else status = day.date === today ? 'today' : 'upcoming';
  return {
    date: day.date,
    dayNumber: day.index + 1,
    status,
    units,
    completedCount: units.filter((u) => u.completed).length,
  };
}

/** The type of all the leaves, or null when there are several (or none). */
export function leafTypeOf(leaves: LeafUnit[]): string | null {
  const type = leaves[0]?.unitType ?? null;
  return leaves.every((l) => l.unitType === type) ? type : null;
}

const countCompleted = (leaves: LeafUnit[]) => leaves.filter((l) => l.completed).length;

/** Records a change of the leaves `[from, to)` in the plan already loaded. */
function setCompleted(plan: Plan, from: number, to: number, completed: boolean) {
  for (let i = from; i < to; i++) {
    plan.completed[i] = completed;
    plan.leaves[i] = { ...plan.leaves[i]!, completed };
  }
}

function changeOf(plan: Plan, day: DayPortion | undefined, today: string): ProgressChange {
  return {
    trackId: plan.header.id,
    completedCount: countCompleted(plan.leaves),
    daysBehind: daysBehind(plan.days, plan.completed, today),
    day: day ? toDay(plan, day, today) : null,
  };
}

/** Daily boards, "today" and marking progress. Every query runs as the user (RLS). */
export function createScheduleService(db: Db, now: () => Date = () => new Date()) {
  /** The track's plan; `lock` before changing its progress (see `findHeader`). */
  const loadPlan = async (tx: Db, trackId: string, lock = false): Promise<Plan> => {
    const header = await repo.findHeader(tx, trackId, lock);
    if (!header) throw notFound('Track not found');
    const plan = makePlan(header, (await repo.findLeaves(tx, [trackId])).get(trackId)!);
    if (!plan) throw badRequest('The track has no schedule');
    return plan;
  };

  const findDay = (plan: Plan, date: string): DayPortion => {
    const day = plan.days.find((d) => d.date === date);
    if (!day) throw badRequest('The date is outside the track schedule');
    return day;
  };

  return {
    getSchedule(
      user: AuthUser,
      trackId: string,
      from?: string,
      to?: string,
    ): Promise<TrackSchedule> {
      const today = jerusalemDate(now());
      return readAsUser(db, user, async (tx) => {
        const plan = await loadPlan(tx, trackId, false);
        const days = plan.days.filter((d) => (!from || d.date >= from) && (!to || d.date <= to));
        return {
          trackId,
          today,
          startDate: plan.header.startDate,
          endDate: plan.header.endDate,
          dayCount: plan.days.length,
          leafCount: plan.leaves.length,
          leafType: leafTypeOf(plan.leaves),
          completedCount: countCompleted(plan.leaves),
          daysBehind: daysBehind(plan.days, plan.completed, today),
          days: days.map((d) => toDay(plan, d, today)),
        };
      });
    },

    /** Marks (or unmarks) every unit of one day. Any date of the schedule (D12). */
    setDay(
      user: AuthUser,
      trackId: string,
      date: string,
      completed: boolean,
    ): Promise<ProgressChange> {
      const today = jerusalemDate(now());
      return withUser(db, user, async (tx) => {
        const plan = await loadPlan(tx, trackId, true);
        const day = findDay(plan, date);
        const ids = plan.leaves.slice(day.from, day.to).map((l) => l.id);
        if (completed) await repo.mark(tx, trackId, user.id, ids);
        else await repo.unmark(tx, trackId, ids);
        setCompleted(plan, day.from, day.to, completed);
        return changeOf(plan, day, today);
      });
    },

    /** Marks (or unmarks) every unit of several days, all or none (one transaction). */
    setDays(user: AuthUser, trackId: string, update: DaysUpdate): Promise<DaysChange> {
      const today = jerusalemDate(now());
      return withUser(db, user, async (tx) => {
        const plan = await loadPlan(tx, trackId, true);
        const chosen = new Set(update.dates.map((date) => findDay(plan, date).index));
        const days = plan.days.filter((d) => chosen.has(d.index));
        const ids = days.flatMap((d) => plan.leaves.slice(d.from, d.to).map((l) => l.id));
        if (update.completed) await repo.mark(tx, trackId, user.id, ids);
        else await repo.unmark(tx, trackId, ids);
        for (const d of days) setCompleted(plan, d.from, d.to, update.completed);
        return {
          trackId,
          completedCount: countCompleted(plan.leaves),
          daysBehind: daysBehind(plan.days, plan.completed, today),
          days: days.map((d) => toDay(plan, d, today)),
        };
      });
    },

    /** Marks everything from the start of the track through the given day (inclusive). */
    markThrough(user: AuthUser, trackId: string, date: string): Promise<void> {
      return withUser(db, user, async (tx) => {
        const plan = await loadPlan(tx, trackId, true);
        const day = findDay(plan, date);
        const ids = plan.leaves.slice(0, day.to).map((l) => l.id);
        await repo.mark(tx, trackId, user.id, ids);
      });
    },

    /** Marks (or unmarks) one leaf of the track. Works also for tracks without a schedule. */
    setUnit(
      user: AuthUser,
      trackId: string,
      unitId: number,
      completed: boolean,
    ): Promise<ProgressChange> {
      const today = jerusalemDate(now());
      return withUser(db, user, async (tx) => {
        const header = await repo.findHeader(tx, trackId, true);
        if (!header) throw notFound('Track not found');
        const leaves = (await repo.findLeaves(tx, [trackId])).get(trackId)!;
        const index = leaves.findIndex((l) => l.id === unitId);
        if (index === -1) throw notFound('Unit not found in the track');
        if (completed) await repo.mark(tx, trackId, user.id, [unitId]);
        else await repo.unmark(tx, trackId, [unitId]);
        leaves[index] = { ...leaves[index]!, completed };
        const plan = makePlan(header, leaves);
        if (!plan) {
          return { trackId, completedCount: countCompleted(leaves), daysBehind: 0, day: null };
        }
        const day = plan.days.find((d) => index >= d.from && index < d.to);
        return changeOf(plan, day, today);
      });
    },

    getToday(user: AuthUser): Promise<Today> {
      const date = jerusalemDate(now());
      const tomorrow = addDays(date, 1);
      return readAsUser(db, user, async (tx) => {
        const headers = await repo.findAllHeaders(tx);
        const leaves = await repo.findLeaves(
          tx,
          headers.map((h) => h.id),
        );
        const tracks = headers.map((header): TodayTrack => {
          const trackLeaves = leaves.get(header.id)!;
          const base = {
            id: header.id,
            title: header.title,
            leafCount: trackLeaves.length,
            leafType: leafTypeOf(trackLeaves),
            completedCount: countCompleted(trackLeaves),
          };
          const plan = makePlan(header, trackLeaves);
          if (!plan) {
            return { ...base, status: 'unscheduled', daysBehind: 0, day: null, tomorrow: null };
          }
          const dayOn = (iso: string) => {
            const day = plan.days.find((d) => d.date === iso);
            return day ? toDay(plan, day, date) : null;
          };
          const day = dayOn(date);
          const status = day ? 'active' : date < plan.header.startDate ? 'notStarted' : 'ended';
          return {
            ...base,
            status,
            daysBehind: daysBehind(plan.days, plan.completed, date),
            day,
            tomorrow: dayOn(tomorrow),
          };
        });
        return { date, tracks };
      });
    },
  };
}

export type ScheduleService = ReturnType<typeof createScheduleService>;
