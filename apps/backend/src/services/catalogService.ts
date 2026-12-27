import type {
  CatalogStats,
  ContentTopic,
  ContentUnit,
  ContentUnitWithAncestors,
} from '@learning-tracker/shared';
import type { ContentRepository } from '../repositories/contentRepository.ts';
import { badRequest, notFound } from '../types/errors.ts';

export const SEARCH_LIMIT = 20;
export const SEARCH_TEXT_MAX = 50;

/** Validates the `q` of `GET /api/catalog/search`: a string, 1–50 characters after trimming. */
export function parseSearchText(value: unknown): string {
  if (typeof value !== 'string') throw badRequest('q is required');
  const text = value.trim();
  if (text.length < 1 || [...text].length > SEARCH_TEXT_MAX) {
    throw badRequest(`q must be 1-${SEARCH_TEXT_MAX} characters`);
  }
  return text;
}

/** The shared catalog. The database is the single source of truth. */
export function createCatalogService(content: ContentRepository) {
  return {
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

    async listTopics(id: number): Promise<ContentTopic[]> {
      const unit = await content.findUnitById(id);
      if (!unit) throw notFound(`Unit ${id} not found`);
      return content.findTopics(id);
    },

    /** Shared units (not leaves) whose title contains `text`, at most SEARCH_LIMIT. */
    search(text: string): Promise<ContentUnitWithAncestors[]> {
      return content.search(text, SEARCH_LIMIT);
    },

    async getStats(): Promise<CatalogStats> {
      return { collections: await content.getCollectionStats() };
    },
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
