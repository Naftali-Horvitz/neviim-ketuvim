/** Learning statistics. Dates are ISO `YYYY-MM-DD` civil dates (Asia/Jerusalem). */

/**
 * The state of one calendar date over the tracks in scope (only units scheduled for that date):
 * - `done`: everything scheduled was learned.
 * - `partial`: some of it was learned.
 * - `skipped`: a past date on which nothing scheduled was learned.
 * - `today`, `upcoming`: today / a future date that is not fully learned.
 * - `rest`: nothing was scheduled.
 */
export type CalendarStatus = 'done' | 'partial' | 'skipped' | 'today' | 'upcoming' | 'rest';

export type CalendarDay = {
  date: string;
  status: CalendarStatus;
  scheduledCount: number;
  completedCount: number;
};

export type TrackStats = {
  id: string;
  title: string;
  leafCount: number;
  /** Type of the leaves, or null when they are of different types. */
  leafType: string | null;
  completedCount: number;
  daysBehind: number;
};

/** `GET /api/stats?trackId=&from=&to=`. */
export type Stats = {
  today: string;
  /** The track the statistics are limited to, or null for all tracks. */
  trackId: string | null;
  leafCount: number;
  /** Type of the leaves, or null when they are of different types. */
  leafType: string | null;
  completedCount: number;
  /** Dates on which the user marked something as learned (when it was marked). */
  activeDays: number;
  /** Scheduled dates up to today on which everything scheduled was learned. */
  completedDays: number;
  /** Past scheduled dates on which only part of the schedule was learned. */
  partialDays: number;
  /** Past scheduled dates on which nothing scheduled was learned. Never counted as learned. */
  skippedDays: number;
  tracks: TrackStats[];
  /** Every date from `from` to `to`. */
  calendar: CalendarDay[];
};
