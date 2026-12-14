import type { ContentUnit, CustomBook, CustomUnitType } from '@learning-tracker/shared';
import type { Db } from '../types/db.ts';
import { UNIT_COLUMNS } from './contentRepository.ts';

export type NewUnit = { title: string; label: string; number: number; position: number };

// RLS also lets the user read the shared catalog, so queries here ask for owned units only.
const OWNED_BOOK = 'u.owner_id is not null and u.parent_id is null';

/**
 * SQL for the user's own books. Always called with the transaction from withUser, so RLS
 * limits every query to the signed-in user's content.
 */
export const customContentRepository = {
  /** Makes changes to one user's books run one after another (until the transaction ends). */
  async lock(tx: Db, ownerId: string): Promise<void> {
    await tx.query(`select pg_advisory_xact_lock(hashtextextended('custom-content:' || $1, 0))`, [
      ownerId,
    ]);
  },

  async findBooks(tx: Db): Promise<CustomBook[]> {
    const { rows } = await tx.query<CustomBook>(
      `select ${UNIT_COLUMNS} from public.content_units u where ${OWNED_BOOK} order by u.position`,
    );
    return rows;
  },

  async findBook(tx: Db, id: number): Promise<CustomBook | null> {
    const { rows } = await tx.query<CustomBook>(
      `select ${UNIT_COLUMNS} from public.content_units u where u.id = $1 and ${OWNED_BOOK}`,
      [id],
    );
    return rows[0] ?? null;
  },

  async findUnits(tx: Db, bookId: number): Promise<ContentUnit[]> {
    const { rows } = await tx.query<ContentUnit>(
      `select ${UNIT_COLUMNS} from public.content_units u
       where u.parent_id = $1 and u.owner_id is not null order by u.position`,
      [bookId],
    );
    return rows;
  },

  async insertBook(tx: Db, ownerId: string, title: string): Promise<number> {
    const { rows } = await tx.query<{ id: number }>(
      `insert into public.content_units (owner_id, unit_type, title_he, position)
       select $1, 'book', $2, coalesce(max(position), 0) + 1
       from public.content_units where owner_id = $1 and parent_id is null
       returning id::int as id`,
      [ownerId, title],
    );
    return rows[0]!.id;
  },

  async insertUnits(
    tx: Db,
    ownerId: string,
    bookId: number,
    unitType: CustomUnitType,
    units: NewUnit[],
  ): Promise<void> {
    await tx.query(
      `insert into public.content_units
         (owner_id, parent_id, unit_type, title_he, label_he, number, position)
       select $1, $2, $3, title, label, number, position
       from unnest($4::text[], $5::text[], $6::int[], $7::int[]) as x(title, label, number, position)
       order by position`,
      [
        ownerId,
        bookId,
        unitType,
        units.map((u) => u.title),
        units.map((u) => u.label),
        units.map((u) => u.number),
        units.map((u) => u.position),
      ],
    );
  },

  /** Renames the book and its units, whose titles start with the book's title. */
  async rename(tx: Db, bookId: number, title: string): Promise<void> {
    await tx.query(
      `update public.content_units
       set title_he = case when id = $1 then $2 else $2 || ' ' || label_he end
       where id = $1 or parent_id = $1`,
      [bookId, title],
    );
  },

  async deleteUnitsAfter(tx: Db, bookId: number, position: number): Promise<void> {
    await tx.query(`delete from public.content_units where parent_id = $1 and position > $2`, [
      bookId,
      position,
    ]);
  },

  async deleteBook(tx: Db, bookId: number): Promise<void> {
    await tx.query(`delete from public.content_units where id = $1`, [bookId]);
  },

  /** Titles of the user's tracks whose content names the book, or a unit after `position`. */
  async findTracksUsing(
    tx: Db,
    bookId: number,
    { wholeBook, afterPosition }: { wholeBook: boolean; afterPosition: number },
  ): Promise<string[]> {
    const { rows } = await tx.query<{ title: string }>(
      `select distinct t.title from public.tracks t
       join public.track_items i on i.track_id = t.id
       join public.content_units u on u.id = i.unit_id
       where ($2 and u.id = $1) or (u.parent_id = $1 and u.position > $3)`,
      [bookId, wholeBook, afterPosition],
    );
    return rows.map((r) => r.title);
  },
};
