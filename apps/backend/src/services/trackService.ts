import type {
  Schedule,
  ScheduleInput,
  Track,
  TrackCreate,
  TrackSummary,
  TrackTemplate,
  TrackUpdate,
} from '@learning-tracker/shared';
import type { AuthUser } from '../auth/verifyToken.ts';
import { withUser } from '../auth/withUser.ts';
import type { TemplateRepository } from '../repositories/templateRepository.ts';
import {
  trackRepository as repo,
  type TrackRow,
  type UnitPlacement,
} from '../repositories/trackRepository.ts';
import type { Db } from '../types/db.ts';
import { badRequest, conflict, notFound } from '../types/errors.ts';
import {
  annualRange,
  daysBetween,
  isIsoDate,
  MAX_HEBREW_YEAR,
  MIN_HEBREW_YEAR,
} from './hebrewCalendar.ts';

export const TITLE_MAX = 120;
export const UNITS_MAX = 1000;
/** Longest custom schedule, in days (about ten years). */
export const SCHEDULE_DAYS_MAX = 3660;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function checkKeys(body: Record<string, unknown>, allowed: string[], where: string) {
  const unknown = Object.keys(body).find((k) => !allowed.includes(k));
  if (unknown !== undefined) throw badRequest(`Unknown field in ${where}: ${unknown}`);
}

function parseTitle(value: unknown): string {
  if (typeof value !== 'string') throw badRequest('title must be a string');
  const title = value.trim();
  if (title.length < 1 || [...title].length > TITLE_MAX) {
    throw badRequest(`title must be 1-${TITLE_MAX} characters`);
  }
  return title;
}

function parseSchedule(value: unknown): ScheduleInput {
  if (!isObject(value)) throw badRequest('schedule must be an object');
  switch (value.kind) {
    case 'none':
      checkKeys(value, ['kind'], 'schedule');
      return { kind: 'none' };
    case 'annual': {
      checkKeys(value, ['kind', 'hebrewYear'], 'schedule');
      const year = value.hebrewYear;
      if (
        !Number.isInteger(year) ||
        (year as number) < MIN_HEBREW_YEAR ||
        (year as number) > MAX_HEBREW_YEAR
      ) {
        throw badRequest(`hebrewYear must be an integer ${MIN_HEBREW_YEAR}-${MAX_HEBREW_YEAR}`);
      }
      return { kind: 'annual', hebrewYear: year as number };
    }
    case 'custom': {
      checkKeys(value, ['kind', 'startDate', 'endDate'], 'schedule');
      const { startDate, endDate } = value;
      if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
        throw badRequest('startDate and endDate must be dates (YYYY-MM-DD)');
      }
      const days = daysBetween(startDate, endDate) + 1;
      if (days < 1) throw badRequest('endDate must not be before startDate');
      if (days > SCHEDULE_DAYS_MAX)
        throw badRequest(`A schedule may span at most ${SCHEDULE_DAYS_MAX} days`);
      return { kind: 'custom', startDate, endDate };
    }
    default:
      throw badRequest('schedule.kind must be none, annual or custom');
  }
}

/** Validates a `POST /api/tracks` body. */
export function parseTrackCreate(body: unknown): TrackCreate {
  if (!isObject(body)) throw badRequest('Body must be a JSON object');
  const title = parseTitle(body.title);
  const schedule = parseSchedule(body.schedule);
  if ('templateKey' in body === 'unitIds' in body) {
    throw badRequest('Give exactly one of templateKey or unitIds');
  }
  if ('templateKey' in body) {
    checkKeys(body, ['title', 'schedule', 'templateKey'], 'body');
    if (typeof body.templateKey !== 'string' || body.templateKey.length === 0) {
      throw badRequest('templateKey must be a non-empty string');
    }
    return { title, schedule, templateKey: body.templateKey };
  }
  checkKeys(body, ['title', 'schedule', 'unitIds'], 'body');
  const { unitIds } = body;
  if (!Array.isArray(unitIds) || unitIds.length < 1 || unitIds.length > UNITS_MAX) {
    throw badRequest(`unitIds must be an array of 1-${UNITS_MAX} unit ids`);
  }
  if (!unitIds.every((id) => Number.isInteger(id) && id > 0 && id <= 2_147_483_647)) {
    throw badRequest('unitIds must contain positive integers');
  }
  if (new Set(unitIds).size !== unitIds.length) throw badRequest('unitIds must not repeat');
  return { title, schedule, unitIds: unitIds as number[] };
}

/** Validates a `PATCH /api/tracks/:trackId` body: exactly `{ title }`. */
export function parseTrackUpdate(body: unknown): TrackUpdate {
  if (!isObject(body)) throw badRequest('Body must be a JSON object');
  checkKeys(body, ['title'], 'body');
  return { title: parseTitle(body.title) };
}

/** The dates a schedule input stands for. */
export function resolveSchedule(input: ScheduleInput): Schedule {
  if (input.kind === 'annual') return { kind: 'annual', ...annualRange(input.hebrewYear) };
  return input;
}

/** Throws 409 when one unit contains another (the same content would be learned twice). */
export function assertNoOverlap(units: UnitPlacement[]): void {
  const sorted = [...units].sort((a, b) => {
    if (a.rootId !== b.rootId) return a.rootId - b.rootId;
    const n = Math.min(a.sortPath.length, b.sortPath.length);
    for (let i = 0; i < n; i++) {
      if (a.sortPath[i] !== b.sortPath[i]) return a.sortPath[i]! - b.sortPath[i]!;
    }
    return a.sortPath.length - b.sortPath.length;
  });
  // In tree order, a descendant comes right after its ancestor or after another descendant
  // of it, so comparing neighbours is enough.
  for (let i = 1; i < sorted.length; i++) {
    const [prev, next] = [sorted[i - 1]!, sorted[i]!];
    if (prev.rootId === next.rootId && prev.sortPath.every((p, k) => next.sortPath[k] === p)) {
      throw conflict(`Unit ${next.id} is already included in unit ${prev.id}`);
    }
  }
}

function toSummary({ scheduleKind, startDate, endDate, ...row }: TrackRow): TrackSummary {
  const schedule: Schedule =
    scheduleKind === 'none'
      ? { kind: 'none' }
      : { kind: scheduleKind, startDate: startDate!, endDate: endDate! };
  return { ...row, schedule };
}

/** The signed-in user's tracks and the shared templates. User queries run as the user (RLS). */
export function createTrackService(db: Db, templates: TemplateRepository) {
  const get = async (tx: Db, id: string): Promise<Track> => {
    const row = await repo.findById(tx, id);
    if (!row) throw notFound('Track not found');
    const { units, ...rest } = row;
    return { ...toSummary(rest), units };
  };

  return {
    listTemplates(): Promise<TrackTemplate[]> {
      return templates.findAll();
    },

    list(user: AuthUser): Promise<TrackSummary[]> {
      return withUser(db, user, async (tx) => (await repo.findAll(tx)).map(toSummary));
    },

    get(user: AuthUser, id: string): Promise<Track> {
      return withUser(db, user, (tx) => get(tx, id));
    },

    async create(user: AuthUser, input: TrackCreate): Promise<Track> {
      let templateId: number | null = null;
      let unitIds: number[];
      if ('templateKey' in input) {
        const template = await templates.findByKey(input.templateKey);
        if (!template) throw badRequest(`Unknown template: ${input.templateKey}`);
        templateId = template.id;
        unitIds = template.units.map((u) => u.id);
      } else {
        unitIds = input.unitIds;
      }
      const schedule = resolveSchedule(input.schedule);

      return withUser(db, user, async (tx) => {
        const units = await repo.findUnitPlacements(tx, unitIds);
        if (units.length !== unitIds.length) {
          const found = new Set(units.map((u) => u.id));
          throw badRequest(`Unknown unit: ${unitIds.find((id) => !found.has(id))}`);
        }
        assertNoOverlap(units);
        const id = await repo.insert(
          tx,
          {
            ownerId: user.id,
            title: input.title,
            templateId,
            scheduleKind: schedule.kind,
            startDate: schedule.kind === 'none' ? null : schedule.startDate,
            endDate: schedule.kind === 'none' ? null : schedule.endDate,
          },
          unitIds,
        );
        return get(tx, id);
      });
    },

    rename(user: AuthUser, id: string, update: TrackUpdate): Promise<Track> {
      return withUser(db, user, async (tx) => {
        if (!(await repo.rename(tx, id, update.title))) throw notFound('Track not found');
        return get(tx, id);
      });
    },

    remove(user: AuthUser, id: string): Promise<void> {
      return withUser(db, user, async (tx) => {
        if (!(await repo.delete(tx, id))) throw notFound('Track not found');
      });
    },
  };
}

export type TrackService = ReturnType<typeof createTrackService>;
