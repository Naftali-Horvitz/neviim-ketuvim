/** Tracks and templates: a user's learning plans and the predefined plans in the catalog. */
import type { ContentUnitRef } from './content.ts';

/**
 * How a track's units are spread over days.
 * - `annual`: 1 Tishrei of a Hebrew year until 29 Elul of that year.
 * - `custom`: from a start date until an end date (both inclusive).
 * - `fixed_cycle`: a daily cycle that everyone learns at the same pace (Daf Yomi, 929…); the
 *   track's dates are part of the cycle.
 * - `none`: content only, no dates.
 */
export type ScheduleKind = 'none' | 'annual' | 'custom' | 'fixed_cycle';

/** A day of the week: 0 = Sunday … 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Dates are ISO `YYYY-MM-DD` civil dates (Asia/Jerusalem). */
export type Schedule =
  | { kind: 'none' }
  | { kind: 'annual'; startDate: string; endDate: string }
  | {
      kind: 'custom';
      startDate: string;
      endDate: string;
      /** Days of the week with learning, ascending. The other days of the range have no units. */
      studyDays: Weekday[];
    }
  | { kind: 'fixed_cycle'; startDate: string; endDate: string; studyDays: Weekday[] };

/**
 * Schedule as sent when creating a track; the server computes the dates of an annual plan.
 * Without `studyDays`, every day is a study day.
 */
export type ScheduleInput =
  | { kind: 'none' }
  | { kind: 'annual'; hebrewYear: number }
  | { kind: 'custom'; startDate: string; endDate: string; studyDays?: Weekday[] }
  /**
   * Joins the current cycle of a fixed-cycle template (or the next one, between cycles).
   * `start`: from the start of the cycle; earlier portions are behind until marked.
   * `today`: from today's portion; earlier portions are not part of the track.
   * `next`: from the start of the cycle after the current one (joining it ahead of time).
   */
  | { kind: 'fixed_cycle'; join: 'start' | 'today' | 'next' };

/** The dates of a daily cycle: the current one, or the next one between cycles. */
export type CycleDates = { startDate: string; endDate: string; studyDays: Weekday[] };

/**
 * A catalog unit inside a track or template, with the number of units it counts. "Leaf" in these
 * types means a unit at the track's counting level (`studyLevel`): the units that are marked as
 * learned. Without a level these are the leaves of the content tree.
 */
export type TrackUnit = ContentUnitRef & {
  parentId: number | null;
  labelHe: string | null;
  /** Order among its siblings in the catalog. */
  position: number;
  leafCount: number;
  /** Type of the leaves, or null when they are of different types. */
  leafType: string | null;
};

export type TrackTemplate = {
  id: number;
  /** Stable key, e.g. `tanakh.annual`. */
  catalogKey: string;
  titleHe: string;
  descriptionHe: string | null;
  scheduleKind: ScheduleKind;
  /** For a fixed-cycle template: the cycle a new track joins. */
  cycle: CycleDates | null;
  /** The unit type a track from this template is counted by; null = the leaves. */
  studyLevel: string | null;
  units: TrackUnit[];
  /** Total number of leaves (the units that are marked as learned), e.g. 929. */
  leafCount: number;
  /** Type of the leaves, or null when they are of different types. */
  leafType: string | null;
};

/** A track in the user's list. */
export type TrackSummary = {
  id: string;
  title: string;
  /** Key of the template the track was created from, if any. */
  templateKey: string | null;
  schedule: Schedule;
  /** The unit type the track is divided and marked by (`daf`, `chapter`…); null = the leaves. */
  studyLevel: string | null;
  leafCount: number;
  /** Type of the leaves, or null when they are of different types. */
  leafType: string | null;
  /** Number of leaves marked as learned. */
  completedCount: number;
  createdAt: string;
};

/** A track with its content, in learning order. */
export type Track = TrackSummary & { units: TrackUnit[] };

/** `POST /api/tracks`: from a template, or from units chosen in the catalog. */
export type TrackCreate =
  | { title: string; templateKey: string; schedule: ScheduleInput }
  | {
      title: string;
      unitIds: number[];
      schedule: ScheduleInput;
      /**
       * The unit type to count by. Every unit must contain units of that type. Default: the
       * counting level of the units' collection, else the leaves.
       */
      studyLevel?: string;
    };

/** `PATCH /api/tracks/:trackId`. */
export type TrackUpdate = { title: string };

/** `PUT /api/tracks/:trackId/content`: the whole new content, in learning order. */
export type TrackContentUpdate = { unitIds: number[] };

/** `GET /api/catalog/units/:unitId/progress`: a catalog unit inside one of the user's tracks. */
export type UnitProgress = {
  trackId: string;
  title: string;
  /** Leaves of the unit that the track contains. */
  leafCount: number;
  completedCount: number;
  /** Ids of those leaves that are marked as learned. */
  completedUnitIds: number[];
};
