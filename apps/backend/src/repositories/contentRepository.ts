import type {
  CollectionStats,
  ContentTopic,
  ContentUnit,
  ContentUnitWithAncestors,
} from '@learning-tracker/shared';
import { TEXT_COLLECTIONS } from '../config/textSources.ts';
import type { Db } from '../types/db.ts';

/*
 * The backend connects with a privileged role, so RLS does not apply here:
 * every query must restrict itself to shared units (owner_id is null).
 *
 * Ids are bigint in the database; they are cast to integer so the driver
 * returns numbers (ids above 2^31 would fail loudly instead of silently).
 */

/**
 * SQL condition: unit `l` is unit `u` or inside it (same root, and l's sort_path starts with u's).
 * Written as a range of sort_path, from u's path up to the path of u's next sibling, so it uses the
 * (root_id, sort_path) index instead of reading every unit of the book.
 */
export const inSubtree = (l: string, u: string) =>
  `(${l}.root_id = ${u}.root_id and ${l}.sort_path >= ${u}.sort_path
    and ${l}.sort_path < (${u}.sort_path[1:${u}.depth] || (${u}.sort_path[${u}.depth + 1] + 1)))`;

/**
 * SQL condition: unit `x` is one of the units counted at level `level` (a SQL expression giving a
 * unit type, or null for the leaves). A track counts the units of its level (`tracks.study_level`):
 * dafim and not amudim, for example.
 */
export const isCounted = (x: string, level: string) =>
  `(case when ${level} is null then ${x}.is_leaf else ${x}.unit_type = ${level} end)`;

/** The counting level of a unit's collection (alias `u`): what the catalog counts it by. */
export const ROOT_LEVEL = `(select r.count_level from public.content_units r where r.id = u.root_id)`;

// The counted units of a unit's subtree (alias `u`). A unit that is counted itself is its own only
// counted unit: no search (under RLS the search cannot use the index, since array comparisons
// are not leakproof).
export const countAt = (level: string) => `(case when ${isCounted('u', level)} then 1 else (
  select count(*)::int from public.content_units l
  where ${isCounted('l', level)} and ${inSubtree('l', 'u')}) end)`;

// The type of those units, or null when they are of different types.
export const typeAt = (
  level: string,
) => `(case when ${isCounted('u', level)} then u.unit_type else (
  select case when min(l.unit_type) = max(l.unit_type) then min(l.unit_type) end
  from public.content_units l
  where ${isCounted('l', level)} and ${inSubtree('l', 'u')}) end)`;

/**
 * SQL: the reading screen can show unit `x`'s text: a shared unit with a Sefaria reference, in a
 * collection that has text versions (config/textSources.ts).
 */
export const isReadable = (x: string) =>
  `(${x}.owner_id is null and ${x}.sefaria_ref is not null and (
    select r.catalog_key from public.content_units r where r.id = ${x}.root_id
  ) in (${TEXT_COLLECTIONS.map((k) => `'${k.replace(/'/g, "''")}'`).join(', ')}))`;

/** Columns of a ContentUnit (alias `u`). */
export const UNIT_COLUMNS = `u.id::int as id, u.catalog_key as "catalogKey",
  u.parent_id::int as "parentId", u.root_id::int as "rootId", u.unit_type as "unitType",
  u.title_he as "titleHe", u.label_he as "labelHe", u.number, u.position, u.depth::int as depth,
  u.is_leaf as "isLeaf", ${countAt(ROOT_LEVEL)} as "leafCount", ${typeAt(ROOT_LEVEL)} as "leafType", u.sefaria_ref as "sefariaRef",
  ${isReadable('u')} as readable`;

// The unit's ancestors (alias `u`), collection first, as JSON.
const ANCESTORS = `coalesce((
    select json_agg(json_build_object(
             'id', a.id, 'catalogKey', a.catalog_key,
             'unitType', a.unit_type, 'titleHe', a.title_he)
           order by a.depth)
    from public.content_units a
    where a.root_id = u.root_id and a.depth < u.depth
      and a.sort_path = u.sort_path[1:a.depth + 1]
  ), '[]'::json) as ancestors`;

/** All SQL for the read-only content tree (shared catalog only). */
export function createContentRepository(db: Db) {
  return {
    /** Top-level shared units, in catalog order. */
    async findCollections(): Promise<ContentUnit[]> {
      const { rows } = await db.query<ContentUnit>(
        `select ${UNIT_COLUMNS} from public.content_units u
         where u.parent_id is null and u.owner_id is null
         order by u.position`,
      );
      return rows;
    },

    /** A shared unit with its ancestors (collection first), or null. */
    async findUnitById(id: number): Promise<ContentUnitWithAncestors | null> {
      const { rows } = await db.query<ContentUnitWithAncestors>(
        `select ${UNIT_COLUMNS},
           ${ANCESTORS}
         from public.content_units u
         where u.id = $1 and u.owner_id is null`,
        [id],
      );
      return rows[0] ?? null;
    },

    /**
     * Shared units that are not leaves (collections, sections, books, …) whose title contains
     * `text`, shallowest first, then in catalog order.
     */
    async search(text: string, limit: number): Promise<ContentUnitWithAncestors[]> {
      const { rows } = await db.query<ContentUnitWithAncestors>(
        `select ${UNIT_COLUMNS}, ${ANCESTORS}
         from public.content_units u
         where u.owner_id is null and not u.is_leaf
           and u.title_he ilike $1
         order by u.depth, u.root_id, u.sort_path
         limit $2`,
        // Wildcards typed by the user are matched literally (backslash is LIKE's escape).
        [`%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`, limit],
      );
      return rows;
    },

    /** Children of a shared unit, in order. */
    async findChildren(parentId: number): Promise<ContentUnit[]> {
      const { rows } = await db.query<ContentUnit>(
        `select ${UNIT_COLUMNS} from public.content_units u
         where u.parent_id = $1 and u.owner_id is null
         order by u.position`,
        [parentId],
      );
      return rows;
    },

    /** The topics of a shared unit, in order (none for most units). */
    async findTopics(unitId: number): Promise<ContentTopic[]> {
      const { rows } = await db.query<ContentTopic>(
        `select t.id::int as id, t.title_he as "titleHe", t.first_unit_id::int as "firstUnitId",
           t.last_unit_id::int as "lastUnitId"
         from public.content_topics t
         where t.unit_id = $1
         order by t.position`,
        [unitId],
      );
      return rows;
    },

    /** Statistics of every shared collection, in catalog order. */
    async getCollectionStats(): Promise<CollectionStats[]> {
      const { rows } = await db.query<CollectionStats>(
        `select r.id::int as id, r.catalog_key as "catalogKey", r.title_he as "titleHe",
           count(u.id)::int as "unitCount",
           count(u.id) filter (where ${isCounted('u', 'r.count_level')})::int as "leafCount",
           (select json_object_agg(t.unit_type, t.n order by t.unit_type)
            from (select unit_type, count(*)::int as n from public.content_units
                  where root_id = r.id group by unit_type) t) as "unitTypeCounts"
         from public.content_units r
         join public.content_units u on u.root_id = r.id
         where r.parent_id is null and r.owner_id is null
         group by r.id
         order by r.position`,
      );
      return rows;
    },
  };
}

export type ContentRepository = ReturnType<typeof createContentRepository>;
