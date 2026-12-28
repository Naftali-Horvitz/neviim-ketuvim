import type {
  Schedule,
  ScheduleInput,
  Track,
  TrackContentUpdate,
  TrackCreate,
  TrackSummary,
  TrackTemplate,
  TrackUpdate,
  UnitProgress,
  Weekday,
} from '@learning-tracker/shared';
import type { AuthUser } from '../auth/verifyToken.ts';
import { readAsUser, withUser } from '../auth/withUser.ts';
import type { TemplateRecord, TemplateRepository } from '../repositories/templateRepository.ts';
import {
  trackRepository as repo,
  type TrackRow,
  type UnitPlacement,
} from '../repositories/trackRepository.ts';
import type { Db } from '../types/db.ts';
import { badRequest, conflict, notFound } from '../types/errors.ts';
import {
  addDays,
  annualRange,
  daysBetween,
  isIsoDate,
  jerusalemDate,
  MAX_HEBREW_YEAR,
  MIN_HEBREW_YEAR,
} from './hebrewCalendar.ts';
import {
  ALL_DAYS,
  countStudyDays,
  currentCycle,
  dateOfStudyDay,
  placeStarts,
  portionOfDay,
} from './scheduleEngine.ts';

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

/** The days of the week, ascending; every day when not given. */
function parseStudyDays(value: unknown): Weekday[] {
  if (value === undefined) return [...ALL_DAYS];
  const valid =
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((d) => ALL_DAYS.includes(d)) &&
    new Set(value).size === value.length;
  if (!valid) throw badRequest('studyDays must be 1-7 different days, 0 (Sunday) to 6 (Saturday)');
  return ALL_DAYS.filter((d) => value.includes(d));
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
      checkKeys(value, ['kind', 'startDate', 'endDate', 'studyDays'], 'schedule');
      const { startDate, endDate } = value;
      if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
        throw badRequest('startDate and endDate must be dates (YYYY-MM-DD)');
      }
      const days = daysBetween(startDate, endDate) + 1;
      if (days < 1) throw badRequest('endDate must not be before startDate');
      if (days > SCHEDULE_DAYS_MAX)
        throw badRequest(`A schedule may span at most ${SCHEDULE_DAYS_MAX} days`);
      const studyDays = parseStudyDays(value.studyDays);
      if (countStudyDays(startDate, endDate, studyDays) === 0) {
        throw badRequest('There is no study day between startDate and endDate');
      }
      return { kind: 'custom', startDate, endDate, studyDays };
    }
    case 'fixed_cycle': {
      checkKeys(value, ['kind', 'join'], 'schedule');
      if (value.join !== 'start' && value.join !== 'today' && value.join !== 'next') {
        throw badRequest('schedule.join must be start, today or next');
      }
      return { kind: 'fixed_cycle', join: value.join };
    }
    default:
      throw badRequest('schedule.kind must be none, annual, custom or fixed_cycle');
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
  checkKeys(body, ['title', 'schedule', 'unitIds', 'studyLevel'], 'body');
  const unitIds = parseUnitIds(body.unitIds);
  if (body.studyLevel === undefined) return { title, schedule, unitIds };
  if (typeof body.studyLevel !== 'string' || !/^[a-z][a-z_]{0,29}$/.test(body.studyLevel)) {
    throw badRequest('studyLevel must be a unit type, e.g. chapter or daf');
  }
  return { title, schedule, unitIds, studyLevel: body.studyLevel };
}

function parseUnitIds(unitIds: unknown): number[] {
  if (!Array.isArray(unitIds) || unitIds.length < 1 || unitIds.length > UNITS_MAX) {
    throw badRequest(`unitIds must be an array of 1-${UNITS_MAX} unit ids`);
  }
  if (!unitIds.every((id) => Number.isInteger(id) && id > 0 && id <= 2_147_483_647)) {
    throw badRequest('unitIds must contain positive integers');
  }
  if (new Set(unitIds).size !== unitIds.length) throw badRequest('unitIds must not repeat');
  return unitIds as number[];
}

/** Validates a `PUT /api/tracks/:trackId/content` body: exactly `{ unitIds }`. */
export function parseTrackContent(body: unknown): TrackContentUpdate {
  if (!isObject(body)) throw badRequest('Body must be a JSON object');
  checkKeys(body, ['unitIds'], 'body');
  return { unitIds: parseUnitIds(body.unitIds) };
}

/** Validates a `PATCH /api/tracks/:trackId` body: exactly `{ title }`. */
export function parseTrackUpdate(body: unknown): TrackUpdate {
  if (!isObject(body)) throw badRequest('Body must be a JSON object');
  checkKeys(body, ['title'], 'body');
  return { title: parseTitle(body.title) };
}

/** The dates a schedule input stands for (a fixed cycle is resolved with its template). */
export function resolveSchedule(input: Exclude<ScheduleInput, { kind: 'fixed_cycle' }>): Schedule {
  if (input.kind === 'annual') return { kind: 'annual', ...annualRange(input.hebrewYear) };
  if (input.kind === 'custom') return { ...input, studyDays: input.studyDays ?? [...ALL_DAYS] };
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

function toSummary({
  scheduleKind,
  startDate,
  endDate,
  studyDays,
  ...row
}: TrackRow): TrackSummary {
  const dates = { startDate: startDate!, endDate: endDate! };
  let schedule: Schedule;
  if (scheduleKind === 'none') schedule = { kind: 'none' };
  else if (scheduleKind === 'annual') schedule = { kind: 'annual', ...dates };
  else if (scheduleKind === 'fixed_cycle') schedule = { kind: 'fixed_cycle', ...dates, studyDays };
  else schedule = { kind: 'custom', ...dates, studyDays };
  return { ...row, schedule };
}

/** A template as the API shows it: with the dates of the cycle a new track would join. */
export function toTemplate(
  { cycleRule, ...template }: TemplateRecord,
  today: string,
): TrackTemplate {
  return { ...template, cycle: cycleRule && currentCycle(cycleRule, today) };
}

/** The signed-in user's tracks and the shared templates. User queries run as the user (RLS). */
export function createTrackService(
  db: Db,
  templates: TemplateRepository,
  now: () => Date = () => new Date(),
) {
  /**
   * Every unit must be visible to the user, none may contain another, and each must contain units
   * of the counting level (a track counted by dafim cannot hold a single amud).
   */
  const checkUnits = async (tx: Db, unitIds: number[], level: string | null): Promise<void> => {
    const units = await repo.findUnitPlacements(tx, unitIds);
    if (units.length !== unitIds.length) {
      const found = new Set(units.map((u) => u.id));
      throw badRequest(`Unknown unit: ${unitIds.find((id) => !found.has(id))}`);
    }
    assertNoOverlap(units);
    if (level === null) return;
    const empty = await repo.findUnitsWithoutLevel(tx, unitIds, level);
    if (empty.length > 0) throw badRequest(`Unit ${empty[0]} has no units of type ${level}`);
  };

  /**
   * The dates (and, from today, the content) of a track that joins a template's cycle. From today,
   * the portions of the days that passed are left out of the content: the rest is spread over the
   * remaining study days exactly as the whole is over the cycle.
   */
  const joinCycle = async (template: TemplateRecord, join: 'start' | 'today' | 'next') => {
    const rule = template.cycleRule!;
    const today = jerusalemDate(now());
    const current = currentCycle(rule, today);
    const cycle = join === 'next' ? currentCycle(rule, addDays(current.endDate, 1)) : current;
    const startDate = join === 'start' || today < cycle.startDate ? cycle.startDate : today;
    const passed =
      startDate > cycle.startDate
        ? countStudyDays(cycle.startDate, addDays(startDate, -1), rule.studyDays)
        : 0;
    // The days that passed learned their places; a joined unit goes with the place before it.
    const starts =
      passed > 0
        ? placeStarts(
            template.leafCount,
            await templates.findJoinedIndexes(template.id, template.studyLevel),
          )
        : [0];
    const skip = starts[portionOfDay(passed, starts.length - 1, rule.days).from]!;
    const schedule: Schedule = { kind: 'fixed_cycle', ...cycle, startDate };
    const unitIds =
      skip > 0 ? await templates.findRest(template.id, template.studyLevel, skip) : null;
    return { schedule, unitIds };
  };

  const get = async (tx: Db, id: string): Promise<Track> => {
    const row = await repo.findById(tx, id);
    if (!row) throw notFound('Track not found');
    const { units, ...rest } = row;
    return { ...toSummary(rest), units };
  };

  return {
    async listTemplates(): Promise<TrackTemplate[]> {
      const today = jerusalemDate(now());
      return (await templates.findAll()).map((t) => toTemplate(t, today));
    },

    list(user: AuthUser): Promise<TrackSummary[]> {
      return readAsUser(db, user, async (tx) => (await repo.findAll(tx)).map(toSummary));
    },

    get(user: AuthUser, id: string): Promise<Track> {
      return readAsUser(db, user, (tx) => get(tx, id));
    },

    async create(user: AuthUser, input: TrackCreate): Promise<Track> {
      let templateId: number | null = null;
      let unitIds: number[];
      let level: string | null | undefined;
      let schedule: Schedule;
      if ('templateKey' in input) {
        const template = await templates.findByKey(input.templateKey);
        if (!template) throw badRequest(`Unknown template: ${input.templateKey}`);
        templateId = template.id;
        unitIds = template.units.map((u) => u.id);
        level = template.studyLevel;
        if ((input.schedule.kind === 'fixed_cycle') !== (template.cycleRule !== null)) {
          throw badRequest('A daily cycle, and only it, is joined with schedule kind fixed_cycle');
        }
        if (input.schedule.kind === 'fixed_cycle') {
          const joined = await joinCycle(template, input.schedule.join);
          schedule = joined.schedule;
          if (joined.unitIds) unitIds = joined.unitIds;
        } else schedule = resolveSchedule(input.schedule);
      } else {
        if (input.schedule.kind === 'fixed_cycle') {
          throw badRequest('Only a daily-cycle template is joined with schedule kind fixed_cycle');
        }
        unitIds = input.unitIds;
        level = input.studyLevel;
        schedule = resolveSchedule(input.schedule);
      }

      return withUser(db, user, async (tx) => {
        const studyLevel = level === undefined ? await repo.findDefaultLevel(tx, unitIds) : level;
        await checkUnits(tx, unitIds, studyLevel);
        const id = await repo.insert(
          tx,
          {
            ownerId: user.id,
            title: input.title,
            templateId,
            scheduleKind: schedule.kind,
            startDate: schedule.kind === 'none' ? null : schedule.startDate,
            endDate: schedule.kind === 'none' ? null : schedule.endDate,
            studyDays:
              schedule.kind === 'custom' || schedule.kind === 'fixed_cycle'
                ? schedule.studyDays
                : [...ALL_DAYS],
            studyLevel,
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

    /** Replaces the content; progress on units that stay in the track is kept. */
    setContent(user: AuthUser, id: string, { unitIds }: TrackContentUpdate): Promise<Track> {
      return withUser(db, user, async (tx) => {
        if (!(await repo.touch(tx, id))) throw notFound('Track not found');
        const track = await get(tx, id);
        if (track.schedule.kind === 'fixed_cycle') {
          throw conflict('A daily-cycle track keeps the content of its cycle');
        }
        await checkUnits(tx, unitIds, track.studyLevel);
        await repo.replaceContent(tx, id, user.id, unitIds);
        return get(tx, id);
      });
    },

    /**
     * Starts over: clears the progress. A track with custom dates restarts today with the same
     * number of study days; an annual plan keeps its dates (they belong to the Hebrew year).
     */
    restart(user: AuthUser, id: string): Promise<Track> {
      const today = jerusalemDate(now());
      return withUser(db, user, async (tx) => {
        if (!(await repo.touch(tx, id))) throw notFound('Track not found');
        await repo.clearProgress(tx, id);
        const track = await get(tx, id);
        if (track.schedule.kind !== 'custom') return track;
        const { startDate, endDate, studyDays } = track.schedule;
        const count = countStudyDays(startDate, endDate, studyDays);
        await repo.setDates(tx, id, today, dateOfStudyDay(today, count, studyDays));
        return get(tx, id);
      });
    },

    /** Where a catalog unit appears in the user's tracks, and what was learned of it there. */
    unitProgress(user: AuthUser, unitId: number): Promise<UnitProgress[]> {
      return readAsUser(db, user, (tx) => repo.findUnitProgress(tx, unitId));
    },

    remove(user: AuthUser, id: string): Promise<void> {
      return withUser(db, user, async (tx) => {
        if (!(await repo.delete(tx, id))) throw notFound('Track not found');
      });
    },
  };
}

export type TrackService = ReturnType<typeof createTrackService>;
