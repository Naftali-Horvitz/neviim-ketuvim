import { describe, expect, it } from 'vitest';
import type { Book, Chapter } from '@learning-tracker/shared';
import { validateCatalog } from '../src/services/validateCatalog.ts';

// Small synthetic catalog — validation logic only, not the real data.
const book = (id: number, section: Book['section'], chapterCount: number): Book => ({
  id,
  slug: `book-${id}`,
  nameHe: `ספר ${id}`,
  section,
  orderIndex: id,
  chapterCount,
});

function buildChapters(books: Book[]): Chapter[] {
  let seq = 0;
  return books.flatMap((b) =>
    Array.from({ length: b.chapterCount }, (_, i) => ({
      id: b.id * 1000 + i + 1,
      bookId: b.id,
      chapterNumber: i + 1,
      globalSequence: ++seq,
    })),
  );
}

const books = [book(1, 'neviim', 2), book(2, 'neviim', 1), book(3, 'ketuvim', 3)];

describe('validateCatalog', () => {
  it('accepts a consistent catalog', () => {
    expect(validateCatalog(books, buildChapters(books))).toEqual([]);
  });

  it('detects duplicate slugs and order indexes', () => {
    const bad = [...books, { ...book(4, 'ketuvim', 1), slug: 'book-1', orderIndex: 3 }];
    const issues = validateCatalog(bad, buildChapters(bad));
    expect(issues).toContain('Duplicate slug "book-1"');
    expect(issues).toContain('Duplicate order_index 3');
  });

  it('detects a wrong chapter count', () => {
    const chapters = buildChapters(books).filter((c) => c.id !== 3003);
    expect(validateCatalog(books, chapters)).toContainEqual(
      expect.stringContaining('"book-3" declares 3 chapters but has 2'),
    );
  });

  it('detects duplicate chapter numbers and global sequences', () => {
    const chapters = buildChapters(books);
    chapters.push({ id: 9999, bookId: 1, chapterNumber: 1, globalSequence: 1 });
    const issues = validateCatalog(books, chapters);
    expect(issues).toContain('Duplicate chapter 1 in book 1');
    expect(issues).toContain('Duplicate global_sequence 1');
  });

  it('detects gaps in global sequence', () => {
    const chapters = buildChapters(books).map((c) =>
      c.globalSequence === 6 ? { ...c, globalSequence: 7 } : c,
    );
    expect(validateCatalog(books, chapters)).toContainEqual(
      expect.stringContaining('global_sequence is not continuous'),
    );
  });

  it('detects orphan chapters', () => {
    const chapters = [
      ...buildChapters(books),
      { id: 99001, bookId: 99, chapterNumber: 1, globalSequence: 7 },
    ];
    expect(validateCatalog(books, chapters)).toContain('Chapter 99001 references missing book 99');
  });

  it('detects Neviim after Ketuvim', () => {
    const bad = [book(1, 'ketuvim', 1), book(2, 'neviim', 1)];
    expect(validateCatalog(bad, buildChapters(bad))).toContain(
      'A Neviim book appears after a Ketuvim book',
    );
  });
});
