import type { Book, CatalogStats, Chapter, ChapterWithBook } from '@learning-tracker/shared';
import type { CatalogRepository } from '../repositories/catalogRepository.ts';
import { notFound } from '../types/errors.ts';

/** Catalog business logic. The database is the single source of truth. */
export function createCatalogService(repo: CatalogRepository) {
  return {
    listBooks(): Promise<Book[]> {
      return repo.findAllBooks();
    },

    async listChaptersOfBook(bookId: number): Promise<Chapter[]> {
      const book = await repo.findBookById(bookId);
      if (!book) throw notFound(`Book ${bookId} not found`);
      return repo.findChaptersByBookId(bookId);
    },

    async getChapterBySequence(sequence: number): Promise<ChapterWithBook> {
      const chapter = await repo.findChapterBySequence(sequence);
      if (!chapter) throw notFound(`Chapter with global sequence ${sequence} not found`);
      return chapter;
    },

    getStats(): Promise<CatalogStats> {
      return repo.getStats();
    },
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
