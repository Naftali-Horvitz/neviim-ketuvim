/**
 * content_units schema: tree triggers, constraints and RLS.
 *
 * Uses a synthetic Mishnah-like tree of depth 5 (collection → order → tractate → chapter →
 * mishnah) to prove the model is generic — nothing here is specific to Tanakh.
 */
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asUser, createTestDatabase } from './helpers/testDb.ts';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ROOT = 'test-mishnah';

type Unit = {
  id: number;
  catalog_key: string | null;
  parent_id: number | null;
  root_id: number;
  depth: number;
  sort_path: number[];
  is_leaf: boolean;
};

let pg: PGlite;

/** Inserts a shared unit under the unit with `parentKey` (or as a root). */
async function insertShared(
  key: string,
  parentKey: string | null,
  type: string,
  position: number,
): Promise<number> {
  const { rows } = await pg.query<{ id: number }>(
    `insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position)
     values ($1, (select id from public.content_units where catalog_key = $2), $3, $1, $4)
     returning id`,
    [key, parentKey, type, position],
  );
  return rows[0]!.id;
}

/** Synthetic tree: 2 orders × 2 tractates × 2 chapters × 3 mishnayot = 24 leaves. */
async function buildMishnahLikeTree() {
  await insertShared(ROOT, null, 'collection', 99);
  for (let o = 1; o <= 2; o++) {
    const order = `${ROOT}.o${o}`;
    await insertShared(order, ROOT, 'order', o);
    for (let t = 1; t <= 2; t++) {
      const tractate = `${order}.t${t}`;
      await insertShared(tractate, order, 'tractate', t);
      for (let c = 1; c <= 2; c++) {
        const chapter = `${tractate}.c${c}`;
        await insertShared(chapter, tractate, 'chapter', c);
        for (let m = 1; m <= 3; m++) await insertShared(`${chapter}.m${m}`, chapter, 'mishnah', m);
      }
    }
  }
}

const unit = async (key: string) =>
  (await pg.query<Unit>('select * from public.content_units where catalog_key = $1', [key]))
    .rows[0]!;

/** Leaf keys of the synthetic tree in full tree order. */
const leafOrder = async () =>
  (
    await pg.query<{ catalog_key: string }>(
      `select catalog_key from public.content_units
       where root_id = (select id from public.content_units where catalog_key = $1) and is_leaf
       order by sort_path`,
      [ROOT],
    )
  ).rows.map((r) => r.catalog_key);

beforeAll(async () => {
  pg = (await createTestDatabase()).pg;
  await pg.exec(`insert into auth.users (id) values ('${USER_A}'), ('${USER_B}')`);
  await buildMishnahLikeTree();
});

afterAll(async () => {
  await pg?.close();
});

describe('tree fields (maintained by triggers)', () => {
  it('computes depth, root and sort_path at every level', async () => {
    const root = await unit(ROOT);
    expect(root).toMatchObject({ parent_id: null, depth: 0, sort_path: [99], is_leaf: false });
    expect(root.root_id).toBe(root.id);

    const mishnah = await unit(`${ROOT}.o2.t1.c2.m3`);
    expect(mishnah).toMatchObject({ depth: 4, sort_path: [99, 2, 1, 2, 3], is_leaf: true });
    expect(mishnah.root_id).toBe(root.id);
  });

  it('marks only units without children as leaves', async () => {
    const { rows } = await pg.query<{ unit_type: string; leaves: number; total: number }>(
      `select unit_type, count(*) filter (where is_leaf)::int as leaves, count(*)::int as total
       from public.content_units where catalog_key like '${ROOT}%' group by unit_type order by 1`,
    );
    expect(rows).toEqual([
      { unit_type: 'chapter', leaves: 0, total: 8 },
      { unit_type: 'collection', leaves: 0, total: 1 },
      { unit_type: 'mishnah', leaves: 24, total: 24 },
      { unit_type: 'order', leaves: 0, total: 2 },
      { unit_type: 'tractate', leaves: 0, total: 4 },
    ]);
  });

  it('orders the whole tree by sort_path', async () => {
    const leaves = await leafOrder();
    expect(leaves).toHaveLength(24);
    expect(leaves.slice(0, 4)).toEqual([
      `${ROOT}.o1.t1.c1.m1`,
      `${ROOT}.o1.t1.c1.m2`,
      `${ROOT}.o1.t1.c1.m3`,
      `${ROOT}.o1.t1.c2.m1`,
    ]);
    expect(leaves.at(-1)).toBe(`${ROOT}.o2.t2.c2.m3`);
  });

  it('ignores hand-written tree fields', async () => {
    const { rows } = await pg.query<Unit>(
      `insert into public.content_units
         (catalog_key, parent_id, unit_type, title_he, position, depth, sort_path, root_id, is_leaf)
       values ('test-x', null, 'collection', 'x', 98, 7, '{1,2,3}', 1, false)
       returning *`,
    );
    expect(rows[0]).toMatchObject({ depth: 0, sort_path: [98], is_leaf: true });
    expect(rows[0]!.root_id).toBe(rows[0]!.id);
    await pg.exec(`delete from public.content_units where catalog_key = 'test-x'`);
  });

  it('reorders siblings and their whole subtree (positions swapped in one transaction)', async () => {
    await pg.exec(`
      begin;
      update public.content_units set position = 2 where catalog_key = '${ROOT}.o1.t1';
      update public.content_units set position = 1 where catalog_key = '${ROOT}.o1.t2';
      commit;`);
    expect((await unit(`${ROOT}.o1.t1.c1.m1`)).sort_path).toEqual([99, 1, 2, 1, 1]);
    expect((await leafOrder())[0]).toBe(`${ROOT}.o1.t2.c1.m1`);

    // swap back
    await pg.exec(`
      begin;
      update public.content_units set position = 1 where catalog_key = '${ROOT}.o1.t1';
      update public.content_units set position = 2 where catalog_key = '${ROOT}.o1.t2';
      commit;`);
    expect((await leafOrder())[0]).toBe(`${ROOT}.o1.t1.c1.m1`);
  });

  it('turns a parent back into a leaf when its last child is deleted', async () => {
    const parent = await insertShared('test-leafy', null, 'collection', 97);
    await insertShared('test-leafy.a', 'test-leafy', 'custom', 1);
    expect((await unit('test-leafy')).is_leaf).toBe(false);
    await pg.exec(`delete from public.content_units where catalog_key = 'test-leafy.a'`);
    expect((await unit('test-leafy')).is_leaf).toBe(true);
    await pg.query('delete from public.content_units where id = $1', [parent]);
  });

  it('deletes a whole subtree with its root', async () => {
    await insertShared('test-del', null, 'collection', 96);
    await insertShared('test-del.a', 'test-del', 'book', 1);
    await insertShared('test-del.a.1', 'test-del.a', 'chapter', 1);
    await pg.exec(`delete from public.content_units where catalog_key = 'test-del'`);
    const { rows } = await pg.query(
      `select 1 from public.content_units where catalog_key like 'test-del%'`,
    );
    expect(rows).toEqual([]);
  });
});

describe('constraints', () => {
  const rejects = (sql: string, error?: RegExp) =>
    expect(pg.exec(sql)).rejects.toThrow(error ?? /./);

  it('rejects moving a unit to another parent', async () => {
    await rejects(
      `update public.content_units
       set parent_id = (select id from public.content_units where catalog_key = '${ROOT}.o2')
       where catalog_key = '${ROOT}.o1.t1'`,
      /moving a unit to another parent is not supported/,
    );
  });

  it('requires a catalog key for shared units and forbids one for custom content', async () => {
    await rejects(
      `insert into public.content_units (unit_type, title_he, position) values ('book', 'x', 1)`,
      /content_units_shared_has_key/,
    );
    await rejects(
      `insert into public.content_units (catalog_key, owner_id, unit_type, title_he, position)
       values ('test-owned', '${USER_A}', 'book', 'x', 1)`,
      /content_units_shared_has_key/,
    );
  });

  it('rejects a child with a different owner than its parent', async () => {
    await rejects(
      `insert into public.content_units (owner_id, parent_id, unit_type, title_he, position)
       values ('${USER_A}', (select id from public.content_units where catalog_key = '${ROOT}'), 'book', 'x', 50)`,
      /same owner as its parent/,
    );
  });

  it('rejects invalid values', async () => {
    const insert = (cols: string, vals: string) =>
      `insert into public.content_units (${cols}) values (${vals})`;
    await rejects(
      insert('catalog_key, unit_type, title_he, position', `'Bad Key', 'book', 'x', 90`),
    );
    await rejects(
      insert('catalog_key, unit_type, title_he, position', `'test-a', 'nope', 'x', 90`),
    );
    await rejects(
      insert('catalog_key, unit_type, title_he, position', `'test-a', 'book', ' ', 90`),
    );
    await rejects(insert('catalog_key, unit_type, title_he, position', `'test-a', 'book', 'x', 0`));
    await rejects(
      insert('catalog_key, unit_type, title_he, position', `'test-a', 'book', 'x', 99`),
      /content_units_shared_root_position_key/,
    );
  });

  it('rejects duplicate positions among siblings', async () => {
    await rejects(
      `begin;
       insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position)
       values ('${ROOT}.o3', (select id from public.content_units where catalog_key = '${ROOT}'), 'order', 'x', 1);
       commit;`,
      /content_units_parent_position_key/,
    );
    await pg.exec('rollback').catch(() => {});
  });
});

describe('row level security', () => {
  let ownedRoot: number;

  beforeAll(async () => {
    const { rows } = await pg.query<{ id: number }>(
      `insert into public.content_units (owner_id, unit_type, title_he, position)
       values ('${USER_A}', 'book', 'הספר של א', 1) returning id`,
    );
    ownedRoot = rows[0]!.id;
    await pg.query(
      `insert into public.content_units (owner_id, parent_id, unit_type, title_he, position)
       values ('${USER_A}', $1, 'chapter', 'פרק', 1)`,
      [ownedRoot],
    );
  });

  const visible = async (userId: string | null) =>
    asUser(pg, userId, async () => {
      const { rows } = await pg.query<{ shared: number; owned: number }>(
        `select count(*) filter (where owner_id is null)::int as shared,
                count(*) filter (where owner_id is not null)::int as owned
         from public.content_units`,
      );
      return rows[0];
    });

  it('enables RLS on both tables', async () => {
    const { rows } = await pg.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relname in ('unit_types', 'content_units') order by relname`,
    );
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
    expect(rows).toHaveLength(2);
  });

  it('anon reads shared content only', async () => {
    expect(await visible(null)).toMatchObject({ owned: 0 });
    expect((await visible(null))!.shared).toBeGreaterThan(0);
  });

  it('a user reads shared content and their own content', async () => {
    const all = await visible(USER_A);
    expect(all).toMatchObject({ owned: 2 });
    expect(all!.shared).toBe((await visible(null))!.shared);
  });

  it("a user cannot see another user's content", async () => {
    expect(await visible(USER_B)).toMatchObject({ owned: 0 });
    const found = await asUser(pg, USER_B, async () =>
      pg.query('select id from public.content_units where id = $1', [ownedRoot]),
    );
    expect(found.rows).toEqual([]);
  });

  it('anyone can read unit types', async () => {
    const n = await asUser(
      pg,
      null,
      async () =>
        (await pg.query<{ n: number }>('select count(*)::int as n from public.unit_types')).rows[0]!
          .n,
    );
    expect(n).toBeGreaterThanOrEqual(10);
  });

  it('anon cannot insert, update or delete', async () => {
    await asUser(pg, null, async () => {
      for (const sql of [
        `insert into public.content_units (owner_id, unit_type, title_he, position)
         values (null, 'book', 'x', 5)`,
        `update public.content_units set title_he = 'x'`,
        `delete from public.content_units`,
        `insert into public.unit_types values ('x_type', 'x')`,
      ]) {
        await expect(pg.exec(sql)).rejects.toThrow(/permission denied/);
      }
    });
  });

  it('a user cannot change the shared catalog', async () => {
    const before = await unit(ROOT);
    await asUser(pg, USER_A, async () => {
      await expect(
        pg.exec(`insert into public.content_units (owner_id, unit_type, title_he, position)
                 values (null, 'book', 'x', 99)`),
      ).rejects.toThrow(/row-level security/);
      // Adding an own unit under a shared one.
      await expect(
        pg.query(
          `insert into public.content_units (owner_id, parent_id, unit_type, title_he, position)
           select $1, id, 'book', 'x', 99 from public.content_units where catalog_key = $2`,
          [USER_A, ROOT],
        ),
      ).rejects.toThrow(/same owner/);
      // RLS hides shared rows from update and delete: nothing matches.
      const updated = await pg.query(
        `update public.content_units set title_he = 'x' where owner_id is null returning id`,
      );
      const deleted = await pg.query(
        `delete from public.content_units where owner_id is null returning id`,
      );
      expect([updated.rows, deleted.rows]).toEqual([[], []]);
      await expect(pg.exec(`insert into public.unit_types values ('x_type', 'x')`)).rejects.toThrow(
        /permission denied/,
      );
    });
    expect(await unit(ROOT)).toEqual(before);
  });

  it("a user changes only their own content, never another user's", async () => {
    await asUser(pg, USER_B, async () => {
      await expect(
        pg.query(
          `insert into public.content_units (owner_id, unit_type, title_he, position)
           values ($1, 'book', 'x', 7)`,
          [USER_A],
        ),
      ).rejects.toThrow(/row-level security/);
      const updated = await pg.query(
        `update public.content_units set title_he = 'x' where id = $1 returning id`,
        [ownedRoot],
      );
      const deleted = await pg.query(
        `delete from public.content_units where id = $1 returning id`,
        [ownedRoot],
      );
      expect([updated.rows, deleted.rows]).toEqual([[], []]);
    });
    await asUser(pg, USER_A, async () => {
      const updated = await pg.query(
        `update public.content_units set title_he = 'שם חדש' where id = $1 returning id`,
        [ownedRoot],
      );
      expect(updated.rows).toHaveLength(1);
      // Tree fields, the owner and the catalog key are not writable.
      for (const column of ['owner_id', 'parent_id', 'sort_path', 'catalog_key']) {
        await expect(
          pg.exec(`update public.content_units set ${column} = null where id = ${ownedRoot}`),
        ).rejects.toThrow(/permission denied/);
      }
    });
  });
});
