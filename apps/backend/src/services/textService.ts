import type { TextPassage, UnitText } from '@learning-tracker/shared';
import { TEXT_VERSIONS } from '../config/textSources.ts';
import { silentLogger, type Logger } from '../config/logger.ts';
import type { PassageRow, TextRepository } from '../repositories/textRepository.ts';
import { HttpError, notFound } from '../types/errors.ts';
import { hebrewNumeral } from './customContentService.ts';
import {
  sefariaPageUrl,
  TextSourceError,
  type SefariaClient,
  type SefariaText,
} from './sefariaClient.ts';

/** A unit above passages (a daf) returns its passages when they are at most this many. */
export const MAX_PASSAGES = 4;

export const textUnavailable = (message: string) => new HttpError(404, 'TEXT_UNAVAILABLE', message);
export const textTooLong = (message: string) => new HttpError(422, 'TEXT_TOO_LONG', message);
export const textSourceFailed = (message: string) =>
  new HttpError(502, 'TEXT_SOURCE_FAILED', message);

type Options = {
  logger?: Logger;
  now?: () => number;
  /** Passages kept in memory, and for how long. */
  cacheSize?: number;
  cacheTtlMs?: number;
};

type Cached = { text: SefariaText | null; at: number };

/**
 * The text of the reading screen (docs/design/reading-screen.md, section 5). Fetched from Sefaria
 * when asked for, and kept in memory only (never in the database), so that a popular daily portion
 * is fetched once and not by every user. After a passage is served, its neighbours are fetched
 * ahead into the same memory, so reading on does not wait.
 */
export function createTextService(
  repo: TextRepository,
  sefaria: SefariaClient,
  {
    logger = silentLogger,
    now = Date.now,
    cacheSize = 300,
    cacheTtlMs = 12 * 60 * 60_000,
  }: Options = {},
) {
  // A Map keeps insertion order: the first entry is the least recently used one.
  const cache = new Map<number, Cached>();
  const inFlight = new Map<number, Promise<SefariaText | null>>();
  const background = new Set<Promise<unknown>>();

  function remember(id: number, text: SefariaText | null) {
    cache.delete(id);
    cache.set(id, { text, at: now() });
    while (cache.size > cacheSize) cache.delete(cache.keys().next().value!);
  }

  /** The text of a passage: from memory, from a fetch already running, or from Sefaria. */
  function textOf(passage: PassageRow): Promise<SefariaText | null> {
    const hit = cache.get(passage.id);
    if (hit && now() - hit.at < cacheTtlMs) {
      cache.delete(passage.id);
      cache.set(passage.id, hit);
      return Promise.resolve(hit.text);
    }
    let running = inFlight.get(passage.id);
    if (!running) {
      running = sefaria
        .fetchText(passage.sefariaRef, TEXT_VERSIONS[passage.rootKey] ?? [])
        .then((text) => {
          remember(passage.id, text);
          return text;
        })
        .finally(() => inFlight.delete(passage.id));
      inFlight.set(passage.id, running);
    }
    return running;
  }

  function toPassage(row: PassageRow, text: SefariaText): TextPassage {
    if (row.segments.length > 0 && row.segments.length !== text.segments.length) {
      logger.warn('Text segments do not match the units of the passage', {
        ref: row.sefariaRef,
        units: row.segments.length,
        segments: text.segments.length,
      });
    }
    // Verses of a Tanakh chapter are numbered; the paragraphs of an amud are not.
    const numbered = row.segments.length === 0 && row.unitType === 'chapter';
    return {
      unitId: row.id,
      titleHe: row.titleHe,
      sefariaUrl: sefariaPageUrl(row.sefariaRef),
      segments: text.segments.map((segment, i) => ({
        unitId: row.segments[i]?.id ?? null,
        labelHe: row.segments[i]?.labelHe ?? (numbered ? hebrewNumeral(i + 1) : null),
        text: segment,
      })),
      version: { title: text.versionTitle, license: text.license, sourceUrl: text.versionSource },
      prevUnitId: row.prevUnitId,
      nextUnitId: row.nextUnitId,
    };
  }

  /** Fetches a passage into memory in the background; failures are only logged. */
  function fetchAhead(id: number | null) {
    if (id === null || cache.has(id) || inFlight.has(id)) return;
    const task = repo
      .findPassage(id)
      .then((row) => (row ? textOf(row) : null))
      .catch((err: unknown) =>
        logger.warn('Fetching a passage ahead failed', {
          unitId: id,
          error: err instanceof Error ? err.message : String(err),
        }),
      )
      .finally(() => background.delete(task));
    background.add(task);
  }

  return {
    async getUnitText(unitId: number): Promise<UnitText> {
      const unit = await repo.findUnit(unitId);
      if (!unit) throw notFound(`Unit ${unitId} not found`);
      if (!unit.hasRef || !unit.rootKey || !TEXT_VERSIONS[unit.rootKey]) {
        throw textUnavailable(`Unit ${unitId} has no readable text`);
      }

      let ids: number[];
      let focusUnitId: number | null = null;
      if (unit.isPassage) {
        ids = [unit.id];
      } else if (unit.isSegment && unit.parentId !== null) {
        ids = [unit.parentId];
        focusUnitId = unit.id;
      } else {
        ids = await repo.findPassageIdsUnder(unit.id, MAX_PASSAGES + 1);
        if (ids.length > MAX_PASSAGES)
          throw textTooLong(`Unit ${unitId} is too long to read at once`);
        if (ids.length === 0) throw textUnavailable(`Unit ${unitId} has no readable text`);
      }

      const rows: PassageRow[] = [];
      for (const id of ids) {
        const row = await repo.findPassage(id);
        if (!row) throw textUnavailable(`Unit ${unitId} has no readable text`);
        rows.push(row);
      }

      let texts: (SefariaText | null)[];
      try {
        texts = await Promise.all(rows.map(textOf));
      } catch (err) {
        if (err instanceof TextSourceError) {
          logger.warn('Sefaria failed', { unitId, error: err.message });
          throw textSourceFailed('The text source is not available right now');
        }
        throw err;
      }
      if (texts.some((t) => t === null)) {
        throw textUnavailable(`Unit ${unitId} has no text with an allowed license`);
      }

      fetchAhead(rows[0]!.prevUnitId);
      fetchAhead(rows.at(-1)!.nextUnitId);
      return { passages: rows.map((row, i) => toPassage(row, texts[i]!)), focusUnitId };
    },

    /** Resolves when the fetches ahead that are running now have ended (tests). */
    async idle(): Promise<void> {
      while (background.size > 0) await Promise.all(background);
    },
  };
}

export type TextService = ReturnType<typeof createTextService>;
