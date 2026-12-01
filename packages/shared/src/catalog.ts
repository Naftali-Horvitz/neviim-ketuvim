/** Catalog types: the shape the backend API returns for books and chapters. */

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

export type CatalogStats = {
  totalBooks: number;
  neviimBooks: number;
  ketuvimBooks: number;
  totalChapters: number;
};
