import type {
  Book,
  CatalogStats,
  Chapter,
  ChapterWithBook,
  ContentUnit,
  ContentUnitWithAncestors,
} from '@learning-tracker/shared';
import type { CatalogRepository } from '../repositories/catalogRepository.ts';
import type { ContentRepository } from '../repositories/contentRepository.ts';
import { notFound } from '../types/errors.ts';

/** Catalog business logic. The database is the single source of truth. */
export function createCatalogService(repo: CatalogRepository, content: ContentRepository) {
  return {
    // ---- Content tree (generic catalog) ----

    listCollections(): Promise<ContentUnit[]> {
      return content.findCollections();
    },

    async getUnit(id: number): Promise<ContentUnitWithAncestors> {
      const unit = await content.findUnitById(id);
      if (!unit) throw notFound(`Unit ${id} not found`);
      return unit;
    },

    async listChildren(id: number): Promise<ContentUnit[]> {
      const unit = await content.findUnitById(id);
      if (!unit) throw notFound(`Unit ${id} not found`);
      return content.findChildren(id);
    },

    async getStats(): Promise<CatalogStats> {
      const [collections, legacy] = await Promise.all([
        content.getCollectionStats(),
        repo.getStats(),
      ]);
      return { collections, ...legacy };
    },

    // ---- Legacy books/chapters (removed in G10) ----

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
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
