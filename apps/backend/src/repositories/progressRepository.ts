import type { LeafUnit, ScheduleKind, Weekday } from '@learning-tracker/shared';
import type { Db } from '../types/db.ts';
import { inSubtree, isCounted } from './contentRepository.ts';

/** What the schedule needs to know about a track. */
export type TrackHeader = {
  id: string;
  title: string;
  scheduleKind: ScheduleKind;
  startDate: string | null;
  endDate: string | null;
  studyDays: Weekday[];
  /** Units learned on the same day as the unit before them: those of a daily cycle's template. */
  joinedUnitIds: number[];
};

const HEADER = `t.id, t.title, t.schedule_kind as "scheduleKind",
  to_char(t.start_date, 'YYYY-MM-DD') as "startDate", to_char(t.end_date, 'YYYY-MM-DD') as "endDate",
  to_json(t.study_days) as "studyDays",
  case when t.schedule_kind = 'fixed_cycle' then coalesce(
    (select to_json(tt.joined_units) from public.track_templates tt where tt.id = t.template_id),
    '[]') else '[]' end as "joinedUnitIds"`;

/**
 * SQL for schedules and progress. Always called with the transaction from withUser, so RLS
 * limits every query to the signed-in user's own tracks and progress.
 */
export const progressRepository = {
  /**
   * One track's header. With `lock`, the track stays locked until the transaction ends, so changes
   * to its progress run one after another in the order they arrived: a mark and an unmark sent at
   * the same moment (two devices) end as the later one, not always as marked.
   */
  async findHeader(tx: Db, trackId: string, lock = false): Promise<TrackHeader | null> {
    const { rows } = await tx.query<TrackHeader>(
      `select ${HEADER} from public.tracks t where t.id = $1${lock ? ' for no key update' : ''}`,
      [trackId],
    );
    return rows[0] ?? null;
  },

  async findAllHeaders(tx: Db): Promise<TrackHeader[]> {
    const { rows } = await tx.query<TrackHeader>(
      `select ${HEADER} from public.tracks t order by t.created_at, t.id`,
    );
    return rows;
  },

  /**
   * The units the given tracks are counted by (their `study_level`; the leaves when it is null), in
   * learning order (item order, then tree order), with their completion. Grouped by track id.
   */
  async findLeaves(tx: Db, trackIds: string[]): Promise<Map<string, LeafUnit[]>> {
    const { rows } = await tx.query<LeafUnit & { trackId: string }>(
      `select i.track_id as "trackId", l.id::int as id, l.unit_type as "unitType", l.title_he as "titleHe",
         l.label_he as "labelHe", p.title_he as "parentTitleHe",
         -- The book: the nearest ancestor that is not numbered (a tractate above its chapters).
         case when p.number is null then p.title_he else gp.title_he end as "bookTitleHe",
         -- The topic of the unit's book whose run of children holds the unit (or its parent).
         (select ct.title_he from public.content_topics ct
          join public.content_units f on f.id = ct.first_unit_id
          join public.content_units la on la.id = ct.last_unit_id
          where ct.unit_id in (p.id, gp.id) and l.sort_path >= f.sort_path
            and l.sort_path < (la.sort_path[1:la.depth] || (la.sort_path[la.depth + 1] + 1))
          limit 1) as "topicTitleHe",
         exists (select 1 from public.progress pr
                 where pr.track_id = i.track_id and pr.unit_id = l.id and pr.round = 1) as completed
       from public.track_items i
       join public.tracks t on t.id = i.track_id
       join public.content_units u on u.id = i.unit_id
       -- A unit that is counted itself is its own only unit, without a search (see countAt).
       join lateral (
         select u.id, u.unit_type, u.title_he, u.label_he, u.parent_id, u.sort_path
         where ${isCounted('u', 't.study_level')}
         union all
         select l.id, l.unit_type, l.title_he, l.label_he, l.parent_id, l.sort_path
         from public.content_units l
         where not ${isCounted('u', 't.study_level')} and ${isCounted('l', 't.study_level')}
           and ${inSubtree('l', 'u')}
       ) l on true
       left join public.content_units p on p.id = l.parent_id
       left join public.content_units gp on gp.id = p.parent_id
       where i.track_id = any($1::uuid[])
       order by i.track_id, i.position, l.sort_path`,
      [trackIds],
    );
    const byTrack = new Map<string, LeafUnit[]>(trackIds.map((id) => [id, []]));
    for (const { trackId, ...leaf } of rows) byTrack.get(trackId)!.push(leaf);
    return byTrack;
  },

  async mark(tx: Db, trackId: string, ownerId: string, unitIds: number[]): Promise<void> {
    if (unitIds.length === 0) return;
    await tx.query(
      `insert into public.progress (track_id, owner_id, unit_id)
       select $1, $2, unnest($3::bigint[])
       on conflict (track_id, unit_id, round) do nothing`,
      [trackId, ownerId, unitIds],
    );
  },

  async unmark(tx: Db, trackId: string, unitIds: number[]): Promise<void> {
    if (unitIds.length === 0) return;
    await tx.query(
      `delete from public.progress where track_id = $1 and round = 1 and unit_id = any($2::bigint[])`,
      [trackId, unitIds],
    );
  },
};

/** Distinct dates in Israel on which progress was marked in the given tracks. */
export async function countActiveDays(tx: Db, trackIds: string[]): Promise<number> {
  const { rows } = await tx.query<{ n: number }>(
    `select count(distinct (completed_at at time zone 'Asia/Jerusalem')::date)::int as n
     from public.progress where track_id = any($1::uuid[])`,
    [trackIds],
  );
  return rows[0]!.n;
}
