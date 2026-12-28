import type { Db } from '../types/db.ts';
import { inSubtree } from './contentRepository.ts';

/*
 * The units of the reading screen (docs/design/reading-screen.md). A passage is one text section of
 * Sefaria: a leaf that is not a segment (a Tanakh chapter, an amud), or the parent of segments (a
 * Mishnah chapter with its mishnayot). Shared units only.
 */

const isSegmentType = (x: string) =>
  `exists (select 1 from public.unit_types t where t.code = ${x}.unit_type and t.is_segment)`;

/** SQL: unit `x` is a passage with a reference. */
export const isPassage = (x: string) => `(${x}.sefaria_ref is not null and (
    (${x}.is_leaf and not ${isSegmentType(x)})
    or (not ${x}.is_leaf and exists (
      select 1 from public.content_units c
      join public.unit_types t on t.code = c.unit_type and t.is_segment
      where c.parent_id = ${x}.id))))`;

// The passage before or after unit `u` in its collection, in catalog order.
const neighbour = (dir: 'prev' | 'next') => `(
  select n.id::int from public.content_units n
  where n.root_id = u.root_id and n.owner_id is null
    and n.sort_path ${dir === 'next' ? '>' : '<'} u.sort_path and ${isPassage('n')}
  order by n.sort_path ${dir === 'next' ? 'asc' : 'desc'}
  limit 1)`;

/** A unit asked for by the reading screen. */
export type TextUnitRow = {
  id: number;
  parentId: number | null;
  /** The catalog key of its collection. */
  rootKey: string | null;
  hasRef: boolean;
  isSegment: boolean;
  isPassage: boolean;
};

/** A passage, with the units of its segments in order (none for an amud or a Tanakh chapter). */
export type PassageRow = {
  id: number;
  unitType: string;
  titleHe: string;
  sefariaRef: string;
  rootKey: string;
  prevUnitId: number | null;
  nextUnitId: number | null;
  segments: { id: number; labelHe: string | null }[];
};

export function createTextRepository(db: Db) {
  return {
    async findUnit(id: number): Promise<TextUnitRow | null> {
      const { rows } = await db.query<TextUnitRow>(
        `select u.id::int as id, u.parent_id::int as "parentId",
           (select r.catalog_key from public.content_units r where r.id = u.root_id) as "rootKey",
           u.sefaria_ref is not null as "hasRef",
           ${isSegmentType('u')} as "isSegment",
           ${isPassage('u')} as "isPassage"
         from public.content_units u
         where u.id = $1 and u.owner_id is null`,
        [id],
      );
      return rows[0] ?? null;
    },

    /** A passage by id, or null when the unit is not a passage. */
    async findPassage(id: number): Promise<PassageRow | null> {
      const { rows } = await db.query<PassageRow>(
        `select u.id::int as id, u.unit_type as "unitType", u.title_he as "titleHe",
           u.sefaria_ref as "sefariaRef",
           (select r.catalog_key from public.content_units r where r.id = u.root_id) as "rootKey",
           ${neighbour('prev')} as "prevUnitId",
           ${neighbour('next')} as "nextUnitId",
           coalesce((
             select json_agg(json_build_object('id', c.id::int, 'labelHe', c.label_he)
                    order by c.position)
             from public.content_units c
             where c.parent_id = u.id and ${isSegmentType('c')}
           ), '[]'::json) as segments
         from public.content_units u
         where u.id = $1 and u.owner_id is null and ${isPassage('u')}`,
        [id],
      );
      return rows[0] ?? null;
    },

    /** Ids of the passages inside a unit (a daf: its two amudim), in order, at most `limit`. */
    async findPassageIdsUnder(id: number, limit: number): Promise<number[]> {
      const { rows } = await db.query<{ id: number }>(
        `select p.id::int as id
         from public.content_units u
         join public.content_units p on ${inSubtree('p', 'u')}
         where u.id = $1 and u.owner_id is null and p.owner_id is null and p.id <> u.id
           and ${isPassage('p')}
         order by p.sort_path
         limit $2`,
        [id, limit],
      );
      return rows.map((r) => r.id);
    },
  };
}

export type TextRepository = ReturnType<typeof createTextRepository>;
