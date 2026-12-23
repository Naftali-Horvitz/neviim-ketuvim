import type { TrackTemplate, TrackUnit } from '@learning-tracker/shared';
import type { Db } from '../types/db.ts';
import { countAt, typeAt } from './contentRepository.ts';

/**
 * JSON of a catalog unit (alias `u`) as a TrackUnit, counted at the level of `t` (a template or a
 * track: both have `study_level`). Shared by templates and tracks.
 */
export const TRACK_UNIT_JSON = `json_build_object('id', u.id, 'parentId', u.parent_id, 'catalogKey', u.catalog_key,
  'unitType', u.unit_type, 'titleHe', u.title_he, 'labelHe', u.label_he,
  'leafCount', ${countAt('t.study_level')}, 'leafType', ${typeAt('t.study_level')})`;

type TemplateRow = Omit<TrackTemplate, 'leafCount' | 'leafType'>;

/** The type shared by all of them, or null. */
export function commonType(types: (string | null)[]): string | null {
  return new Set(types).size === 1 ? types[0]! : null;
}

const withLeafCount = (row: TemplateRow): TrackTemplate => ({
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
    async findAll(): Promise<TrackTemplate[]> {
      const { rows } = await db.query<TemplateRow>(select(''));
      return rows.map(withLeafCount);
    },

    async findByKey(catalogKey: string): Promise<TrackTemplate | null> {
      const { rows } = await db.query<TemplateRow>(select('where t.catalog_key = $1'), [
        catalogKey,
      ]);
      return rows[0] ? withLeafCount(rows[0]) : null;
    },
  };
}

export type TemplateRepository = ReturnType<typeof createTemplateRepository>;
