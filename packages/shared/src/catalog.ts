/** Catalog types: the shape the backend API returns for books and chapters. */

import type { CollectionStats } from './content.ts';

export type BookSection = 'neviim' | 'ketuvim';

export type Book = {
  id: number;
  slug: string;
  nameHe: string;
  section: BookSection;
  orderIndex: number;
  chapterCount: number;
};

export type Chapter = {
  id: number;
  bookId: number;
  chapterNumber: number;
  globalSequence: number;
};

/** A chapter together with the book it belongs to. */
export type ChapterWithBook = Chapter & { book: Book };

/**
 * Catalog statistics. `collections` covers the content tree; the other fields
 * describe the legacy books/chapters tables (removed in G10).
 */
export type CatalogStats = {
  collections: CollectionStats[];
  totalBooks: number;
  neviimBooks: number;
  ketuvimBooks: number;
  totalChapters: number;
};
