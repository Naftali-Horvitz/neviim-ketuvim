import type { TrackTemplate, TrackUnit } from '@learning-tracker/shared';
import type { CycleRule } from '../services/scheduleEngine.ts';
import type { Db } from '../types/db.ts';
import { countAt, inSubtree, isCounted, typeAt } from './contentRepository.ts';

/**
 * JSON of a catalog unit (alias `u`) as a TrackUnit, counted at the level of `t` (a template or a
 * track: both have `study_level`). Shared by templates and tracks.
 */
export const TRACK_UNIT_JSON = `json_build_object('id', u.id, 'parentId', u.parent_id, 'catalogKey', u.catalog_key,
  'unitType', u.unit_type, 'titleHe', u.title_he, 'labelHe', u.label_he, 'position', u.position,
  'leafCount', ${countAt('t.study_level')}, 'leafType', ${typeAt('t.study_level')})`;

/** A template as stored: the rule of its cycle, not the dates (they depend on the day). */
export type TemplateRecord = Omit<TrackTemplate, 'cycle'> & { cycleRule: CycleRule | null };

type TemplateRow = Omit<TemplateRecord, 'leafCount' | 'leafType'>;

/** The type shared by all of them, or null. */
export function commonType(types: (string | null)[]): string | null {
  return new Set(types).size === 1 ? types[0]! : null;
}

const withLeafCount = (row: TemplateRow): TemplateRecord => ({
  ...row,
  leafCount: row.units.reduce((sum: number, unit: TrackUnit) => sum + unit.leafCount, 0),
  leafType: commonType(row.units.map((unit) => unit.leafType)),
});

/** Track templates: shared, read-only data (the backend's own connection is fine here). */
export function createTemplateRepository(db: Db) {
  const select = (where: string) => `
    select t.id::int as id, t.catalog_key as "catalogKey", t.title_he as "titleHe",
      t.description_he as "descriptionHe", t.schedule_kind as "scheduleKind",
      t.study_level as "studyLevel",
      case when t.schedule_kind = 'fixed_cycle' then json_build_object(
        'firstStart', to_char(t.cycle_start, 'YYYY-MM-DD'), 'period', t.cycle_period,
        'days', t.cycle_days, 'studyDays', t.study_days) end as "cycleRule",
      coalesce((
        select json_agg(${TRACK_UNIT_JSON} order by i.position)
        from public.track_template_items i
        join public.content_units u on u.id = i.unit_id
        where i.template_id = t.id
      ), '[]'::json) as units
    from public.track_templates t
    ${where}
    order by t.position`;

  return {
    async findAll(): Promise<TemplateRecord[]> {
      const { rows } = await db.query<TemplateRow>(select(''));
      return rows.map(withLeafCount);
    },

    async findByKey(catalogKey: string): Promise<TemplateRecord | null> {
      const { rows } = await db.query<TemplateRow>(select('where t.catalog_key = $1'), [
        catalogKey,
      ]);
      return rows[0] ? withLeafCount(rows[0]) : null;
    },

    /** The indexes, among the template's units of the counting level, of its joined units. */
    async findJoinedIndexes(templateId: number, level: string | null): Promise<number[]> {
      const { rows } = await db.query<{ idx: number }>(
        `with items as (
           select x.root_id, x.sort_path, x.depth, i.position
           from public.track_template_items i join public.content_units x on x.id = i.unit_id
           where i.template_id = $1),
         counted as (
           select l.id, row_number() over (order by it.position, l.sort_path) - 1 as idx
           from items it join public.content_units l on ${inSubtree('l', 'it')}
           where ${isCounted('l', '$2::text')})
         select c.idx::int as idx
         from counted c
         join public.track_templates t on t.id = $1 and c.id = any(t.joined_units)
         order by c.idx`,
        [templateId, level],
      );
      return rows.map((r) => r.idx);
    },

    /**
     * The template's content without its first `skip` units of the counting level, as the fewest
     * catalog units in learning order: the rest of a tractate, then the next tractates, and so on.
     * Each counted unit has its ancestors as prefixes of its sort path; an ancestor is taken when
     * all of its counted units are left and its parent's are not.
     */
    async findRest(templateId: number, level: string | null, skip: number): Promise<number[]> {
      const { rows } = await db.query<{ id: number }>(
        `with items as (
           select x.root_id, x.sort_path, x.depth, i.position
           from public.track_template_items i join public.content_units x on x.id = i.unit_id
           where i.template_id = $1),
         counted as (
           select l.root_id, l.sort_path, it.depth + 1 as top,
             row_number() over (order by it.position, l.sort_path) - 1 as idx
           from items it join public.content_units l on ${inSubtree('l', 'it')}
           where ${isCounted('l', '$2::text')}),
         nodes as (
           select c.root_id, c.sort_path[1:k] as path, k, c.top, min(c.idx) as first
           from counted c cross join generate_series(c.top, cardinality(c.sort_path)) k
           group by 1, 2, 3, 4)
         select u.id::int as id
         from nodes n
         left join nodes p on p.root_id = n.root_id and p.k = n.k - 1 and p.path = n.path[1:n.k - 1]
         join public.content_units u on u.root_id = n.root_id and u.sort_path = n.path
         where n.first >= $3 and (n.k = n.top or p.first < $3)
         order by n.first`,
        [templateId, level, skip],
      );
      return rows.map((r) => r.id);
    },
  };
}

export type TemplateRepository = ReturnType<typeof createTemplateRepository>;
