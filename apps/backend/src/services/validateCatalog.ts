import type { Book, Chapter } from '@learning-tracker/shared';

/**
 * Structural integrity checks for a loaded catalog.
 * Checks consistency only (no expected book list is embedded here —
 * the database remains the source of truth). Returns a list of problems;
 * an empty list means the catalog is consistent.
 */
export function validateCatalog(books: Book[], chapters: Chapter[]): string[] {
  const issues: string[] = [];
  const booksById = new Map<number, Book>();
  const slugs = new Set<string>();
  const orderIndexes = new Set<number>();

  for (const book of books) {
    if (booksById.has(book.id)) issues.push(`Duplicate book id ${book.id}`);
    if (slugs.has(book.slug)) issues.push(`Duplicate slug "${book.slug}"`);
    if (orderIndexes.has(book.orderIndex)) issues.push(`Duplicate order_index ${book.orderIndex}`);
    booksById.set(book.id, book);
    slugs.add(book.slug);
    orderIndexes.add(book.orderIndex);
  }

  const sortedBooks = [...books].sort((a, b) => a.orderIndex - b.orderIndex);
  sortedBooks.forEach((book, i) => {
    if (book.orderIndex !== i + 1) issues.push(`order_index is not continuous at "${book.slug}"`);
  });
  const firstKetuvim = sortedBooks.findIndex((b) => b.section === 'ketuvim');
  if (firstKetuvim !== -1 && sortedBooks.slice(firstKetuvim).some((b) => b.section === 'neviim')) {
    issues.push('A Neviim book appears after a Ketuvim book');
  }

  const chaptersByBook = new Map<number, Set<number>>();
  const sequences = new Set<number>();
  for (const ch of chapters) {
    if (!booksById.has(ch.bookId))
      issues.push(`Chapter ${ch.id} references missing book ${ch.bookId}`);
    const nums = chaptersByBook.get(ch.bookId) ?? new Set<number>();
    if (nums.has(ch.chapterNumber)) {
      issues.push(`Duplicate chapter ${ch.chapterNumber} in book ${ch.bookId}`);
    }
    nums.add(ch.chapterNumber);
    chaptersByBook.set(ch.bookId, nums);
    if (sequences.has(ch.globalSequence))
      issues.push(`Duplicate global_sequence ${ch.globalSequence}`);
    sequences.add(ch.globalSequence);
  }

  for (const book of books) {
    const nums = chaptersByBook.get(book.id) ?? new Set<number>();
    const complete =
      nums.size === book.chapterCount &&
      [...nums].every((n) => Number.isInteger(n) && n >= 1 && n <= book.chapterCount);
    if (!complete) {
      issues.push(
        `Book "${book.slug}" declares ${book.chapterCount} chapters but has ${nums.size} valid chapters`,
      );
    }
  }

  // global_sequence must be 1..N following (book order, chapter number).
  const bookOrder = new Map(books.map((b) => [b.id, b.orderIndex]));
  const ordered = [...chapters].sort(
    (a, b) =>
      (bookOrder.get(a.bookId) ?? 0) - (bookOrder.get(b.bookId) ?? 0) ||
      a.chapterNumber - b.chapterNumber,
  );
  const firstGap = ordered.findIndex((ch, i) => ch.globalSequence !== i + 1);
  if (firstGap !== -1) {
    issues.push(`global_sequence is not continuous/ordered at position ${firstGap + 1}`);
  }

  return issues;
}
