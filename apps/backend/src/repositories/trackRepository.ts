import type { ScheduleKind, TrackUnit, UnitProgress, Weekday } from '@learning-tracker/shared';
import type { Db } from '../types/db.ts';
import { countAt, inSubtree, isCounted, typeAt } from './contentRepository.ts';
import { TRACK_UNIT_JSON } from './templateRepository.ts';

/** A track row as stored; the service turns it into the API shape. */
export type TrackRow = {
  id: string;
  title: string;
  templateKey: string | null;
  scheduleKind: ScheduleKind;
  startDate: string | null;
  endDate: string | null;
  studyDays: Weekday[];
  studyLevel: string | null;
  leafCount: number;
  leafType: string | null;
  completedCount: number;
  createdAt: string;
};

export type NewTrack = {
  ownerId: string;
  title: string;
  templateId: number | null;
  scheduleKind: ScheduleKind;
  startDate: string | null;
  endDate: string | null;
  studyDays: Weekday[];
  studyLevel: string | null;
};

/** A unit as needed to check a track's content: its position in the tree. */
export type UnitPlacement = { id: number; rootId: number; sortPath: number[] };

const COLUMNS = `t.id, t.title, tt.catalog_key as "templateKey", t.schedule_kind as "scheduleKind",
  to_char(t.start_date, 'YYYY-MM-DD') as "startDate", to_char(t.end_date, 'YYYY-MM-DD') as "endDate",
  to_json(t.study_days) as "studyDays", t.study_level as "studyLevel",
  (select coalesce(sum(${countAt('t.study_level')}), 0)::int
     from public.track_items i join public.content_units u on u.id = i.unit_id
     where i.track_id = t.id) as "leafCount",
  (select case when bool_and(x.type is not null) and min(x.type) = max(x.type) then min(x.type) end
     from (select ${typeAt('t.study_level')} as type
           from public.track_items i join public.content_units u on u.id = i.unit_id
           where i.track_id = t.id) x) as "leafType",
  (select count(*)::int from public.progress p where p.track_id = t.id and p.round = 1) as "completedCount",
  to_char(t.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt"`;

const FROM = `from public.tracks t left join public.track_templates tt on tt.id = t.template_id`;

async function insertItems(tx: Db, trackId: string, ownerId: string, unitIds: number[]) {
  await tx.query(
    `insert into public.track_items (track_id, owner_id, unit_id, position)
     select $1, $2, unit_id, position::int
     from unnest($3::bigint[]) with ordinality as x(unit_id, position)`,
    [trackId, ownerId, unitIds],
  );
}

/**
 * SQL for tracks. Always called with the transaction from withUser, so RLS
 * limits every query to the signed-in user's own tracks.
 */
export const trackRepository = {
  async findAll(tx: Db): Promise<TrackRow[]> {
    const { rows } = await tx.query<TrackRow>(
      `select ${COLUMNS} ${FROM} order by t.created_at, t.id`,
    );
    return rows;
  },

  async findById(tx: Db, id: string): Promise<(TrackRow & { units: TrackUnit[] }) | null> {
    const { rows } = await tx.query<TrackRow & { units: TrackUnit[] }>(
      `select ${COLUMNS},
         coalesce((
           select json_agg(${TRACK_UNIT_JSON} order by i.position)
           from public.track_items i join public.content_units u on u.id = i.unit_id
           where i.track_id = t.id
         ), '[]'::json) as units
       ${FROM} where t.id = $1`,
      [id],
    );
    return rows[0] ?? null;
  },

  /** The units the user can see among `ids` (RLS hides the others). */
  async findUnitPlacements(tx: Db, ids: number[]): Promise<UnitPlacement[]> {
    const { rows } = await tx.query<UnitPlacement>(
      `select u.id::int as id, u.root_id::int as "rootId", u.sort_path as "sortPath"
       from public.content_units u where u.id = any($1::bigint[])`,
      [ids],
    );
    return rows;
  },

  /**
   * The default counting level of new content: the level of its collection when all the units
   * come from collections with the same level, otherwise null (the leaves).
   */
  async findDefaultLevel(tx: Db, unitIds: number[]): Promise<string | null> {
    const { rows } = await tx.query<{ level: string | null }>(
      `select distinct r.count_level as level
       from public.content_units u join public.content_units r on r.id = u.root_id
       where u.id = any($1::bigint[])`,
      [unitIds],
    );
    return rows.length === 1 ? rows[0]!.level : null;
  },

  /** The units among `unitIds` that contain no unit of type `level` (in order of `unitIds`). */
  async findUnitsWithoutLevel(tx: Db, unitIds: number[], level: string): Promise<number[]> {
    const { rows } = await tx.query<{ id: number }>(
      `select u.id::int as id
       from unnest($1::bigint[]) with ordinality as x(id, n)
       join public.content_units u on u.id = x.id
       where ${countAt('$2::text')} = 0
       order by x.n`,
      [unitIds, level],
    );
    return rows.map((r) => r.id);
  },

  async insert(tx: Db, track: NewTrack, unitIds: number[]): Promise<string> {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.tracks 
         (owner_id, title, template_id, schedule_kind, start_date, end_date, study_days, study_level)
       values ($1, $2, $3, $4, $5, $6, $7::smallint[], $8) returning id`,
      [
        track.ownerId,
        track.title,
        track.templateId,
        track.scheduleKind,
        track.startDate,
        track.endDate,
        track.studyDays,
        track.studyLevel,
      ],
    );
    const id = rows[0]!.id;
    await insertItems(tx, id, track.ownerId, unitIds);
    return id;
  },

  /** Replaces the content; progress on units that are no longer in the track is deleted. */
  async replaceContent(tx: Db, id: string, ownerId: string, unitIds: number[]): Promise<void> {
    await tx.query(`delete from public.track_items where track_id = $1`, [id]);
    await insertItems(tx, id, ownerId, unitIds);
    await tx.query(
      `delete from public.progress p using public.content_units l
       where p.track_id = $1 and l.id = p.unit_id and not exists (
         select 1 from public.track_items i join public.content_units u on u.id = i.unit_id
         where i.track_id = $1 and ${inSubtree('l', 'u')})`,
      [id],
    );
  },

  async clearProgress(tx: Db, id: string): Promise<void> {
    await tx.query(`delete from public.progress where track_id = $1`, [id]);
  },

  async setDates(tx: Db, id: string, startDate: string, endDate: string): Promise<void> {
    await tx.query(`update public.tracks set start_date = $2, end_date = $3 where id = $1`, [
      id,
      startDate,
      endDate,
    ]);
  },

  /** Marks the track as changed and locks its row; false when it is not the user's track. */
  async touch(tx: Db, id: string): Promise<boolean> {
    const { rows } = await tx.query(
      `update public.tracks set updated_at = now() where id = $1 returning id`,
      [id],
    );
    return rows.length > 0;
  },

  /**
   * The user's tracks that contain the given unit or units inside it, with the progress on them,
   * each counted at its own level.
   */
  async findUnitProgress(tx: Db, unitId: number): Promise<UnitProgress[]> {
    const { rows } = await tx.query<UnitProgress>(
      `select t.id as "trackId", t.title, count(*)::int as "leafCount",
         count(p.unit_id)::int as "completedCount",
         coalesce(json_agg(l.id order by l.sort_path) filter (where p.unit_id is not null), '[]'::json)
           as "completedUnitIds"
       from public.content_units x
       -- x and the units inside it, read once (a leaf has nothing inside it: no search).
       join lateral (
         select x.id, x.root_id, x.sort_path, x.unit_type, x.is_leaf where x.is_leaf
         union all
         select l.id, l.root_id, l.sort_path, l.unit_type, l.is_leaf from public.content_units l
         where not x.is_leaf and ${inSubtree('l', 'x')}
       ) l on true
       -- The user's track items (few) that contain them; each track counts its own level.
       join public.track_items i on true
       join public.content_units u on u.id = i.unit_id and ${inSubtree('l', 'u')}
       join public.tracks t on t.id = i.track_id and ${isCounted('l', 't.study_level')}
       left join public.progress p on p.track_id = t.id and p.unit_id = l.id and p.round = 1
       where x.id = $1
       group by t.id
       order by t.created_at, t.id`,
      [unitId],
    );
    return rows;
  },

  async rename(tx: Db, id: string, title: string): Promise<boolean> {
    const { rows } = await tx.query(
      `update public.tracks set title = $2, updated_at = now() where id = $1 returning id`,
      [id, title],
    );
    return rows.length > 0;
  },

  async delete(tx: Db, id: string): Promise<boolean> {
    const { rows } = await tx.query(`delete from public.tracks where id = $1 returning id`, [id]);
    return rows.length > 0;
  },
};
