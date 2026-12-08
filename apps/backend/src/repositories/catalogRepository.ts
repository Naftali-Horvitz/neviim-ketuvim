import type { Book, CatalogStats, Chapter, ChapterWithBook } from '@learning-tracker/shared';
import type { Db } from '../types/db.ts';

/** Legacy part of the catalog statistics. */
export type LegacyCatalogStats = Omit<CatalogStats, 'collections'>;

// Columns are aliased to the API's camelCase names, so rows need no mapping.
const BOOK_COLUMNS = `b.id, b.slug, b.name_he as "nameHe", b.section,
  b.order_index as "orderIndex", b.chapter_count as "chapterCount"`;
const CHAPTER_COLUMNS = `c.id, c.book_id as "bookId", c.chapter_number as "chapterNumber",
  c.global_sequence as "globalSequence"`;

/** All SQL for the read-only catalog. */
export function createCatalogRepository(db: Db) {
  return {
    async findAllBooks(): Promise<Book[]> {
      const { rows } = await db.query<Book>(
        `select ${BOOK_COLUMNS} from public.books b order by b.order_index`,
      );
      return rows;
    },

    async findBookById(bookId: number): Promise<Book | null> {
      const { rows } = await db.query<Book>(
        `select ${BOOK_COLUMNS} from public.books b where b.id = $1`,
        [bookId],
      );
      return rows[0] ?? null;
    },

    async findAllChapters(): Promise<Chapter[]> {
      const { rows } = await db.query<Chapter>(
        `select ${CHAPTER_COLUMNS} from public.chapters c order by c.global_sequence`,
      );
      return rows;
    },

    async findChaptersByBookId(bookId: number): Promise<Chapter[]> {
      const { rows } = await db.query<Chapter>(
        `select ${CHAPTER_COLUMNS} from public.chapters c
         where c.book_id = $1 order by c.chapter_number`,
        [bookId],
      );
      return rows;
    },

    async findChapterBySequence(sequence: number): Promise<ChapterWithBook | null> {
      const { rows } = await db.query<Chapter & { book: Book }>(
        `select ${CHAPTER_COLUMNS},
           json_build_object(
             'id', b.id, 'slug', b.slug, 'nameHe', b.name_he, 'section', b.section,
             'orderIndex', b.order_index, 'chapterCount', b.chapter_count
           ) as book
         from public.chapters c
         join public.books b on b.id = c.book_id
         where c.global_sequence = $1`,
        [sequence],
      );
      return rows[0] ?? null;
    },

    async getStats(): Promise<LegacyCatalogStats> {
      const { rows } = await db.query<LegacyCatalogStats>(
        `select
           (select count(*)::int from public.books) as "totalBooks",
           (select count(*)::int from public.books where section = 'neviim') as "neviimBooks",
           (select count(*)::int from public.books where section = 'ketuvim') as "ketuvimBooks",
           (select count(*)::int from public.chapters) as "totalChapters"`,
      );
      const stats = rows[0];
      if (!stats) throw new Error('Catalog stats query returned no row');
      return stats;
    },

    async ping(): Promise<void> {
      await db.query('select 1');
    },
  };
}

export type CatalogRepository = ReturnType<typeof createCatalogRepository>;
