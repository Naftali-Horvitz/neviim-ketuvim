/** Daily schedule and progress of tracks. Dates are ISO `YYYY-MM-DD` civil dates (Asia/Jerusalem). */

/** A leaf of a track: the unit that is marked as learned (a chapter, a daf, …). */
export type LeafUnit = {
  id: number;
  /** Code from unit types, e.g. `chapter`. */
  unitType: string;
  /** Full title, e.g. `שמואל א ט״ו`. */
  titleHe: string;
  /** Label within the parent, e.g. `ט״ו`. */
  labelHe: string | null;
  /** Title of the parent unit, e.g. `שמואל א`. */
  parentTitleHe: string | null;
  /**
   * Title of the book the unit is in: the parent, or the grandparent when the parent is numbered
   * (a mishnah's tractate, not its chapter; a se'if's part of the Shulchan Aruch).
   */
  bookTitleHe: string | null;
  /** The topic the unit is in (הלכות שבת), when its book has topics. */
  topicTitleHe: string | null;
  completed: boolean;
};

/**
 * - `done`: every unit of the day is learned (any date, also ahead of time).
 * - `missed`: a past day that is not fully learned (counts as "behind").
 * - `today`, `upcoming`: today / a future day that is not fully learned.
 * - `rest`: a day without units (when a track has fewer units than days).
 */
export type DayStatus = 'done' | 'missed' | 'today' | 'upcoming' | 'rest';

export type ScheduleDay = {
  date: string;
  /** 1-based day number in the track. */
  dayNumber: number;
  status: DayStatus;
  units: LeafUnit[];
  completedCount: number;
};

/** `GET /api/tracks/:trackId/schedule`. */
export type TrackSchedule = {
  trackId: string;
  today: string;
  startDate: string;
  endDate: string;
  dayCount: number;
  leafCount: number;
  /** Type of the leaves, or null when they are of different types. */
  leafType: string | null;
  completedCount: number;
  daysBehind: number;
  /** Every day of the schedule, or the days between `from` and `to` when given. */
  days: ScheduleDay[];
};

/**
 * Answer to marking a day or a unit (`PUT` / `DELETE …/days/:date`, `…/progress/:unitId`): the
 * track's totals after the change, and the day that changed — null when the track has no schedule
 * or the unit is not on any day — so screens update without loading the board again.
 */
export type ProgressChange = {
  trackId: string;
  completedCount: number;
  daysBehind: number;
  day: ScheduleDay | null;
};

/**
 * The answer to marking (or unmarking) several days at once: the track's totals after the change
 * and the days that changed, in the order of the schedule.
 */
export type DaysChange = {
  trackId: string;
  completedCount: number;
  daysBehind: number;
  days: ScheduleDay[];
};

/** The body of `PUT /api/tracks/:trackId/days`: the days to mark, or to unmark. */
export type DaysUpdate = {
  dates: string[];
  completed: boolean;
};

/**
 * Where a track stands today: `active` (today is a study day), `notStarted`, `ended`,
 * or `unscheduled` (a track without dates).
 */
export type TodayTrackStatus = 'active' | 'notStarted' | 'ended' | 'unscheduled';

export type TodayTrack = {
  id: string;
  title: string;
  status: TodayTrackStatus;
  leafCount: number;
  /** Type of the leaves, or null when they are of different types. */
  leafType: string | null;
  completedCount: number;
  daysBehind: number;
  /** Today's portion; null unless the status is `active`. */
  day: ScheduleDay | null;
  /** Tomorrow's portion; null when tomorrow is not a day of the schedule. */
  tomorrow: ScheduleDay | null;
};

/** `GET /api/today`: today's portion of every track of the user. */
export type Today = { date: string; tracks: TodayTrack[] };
