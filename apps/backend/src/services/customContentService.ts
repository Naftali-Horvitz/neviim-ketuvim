import type {
  ContentUnit,
  CustomBook,
  CustomBookCreate,
  CustomBookUpdate,
  CustomUnitType,
} from '@learning-tracker/shared';
import type { AuthUser } from '../auth/verifyToken.ts';
import { readAsUser, withUser } from '../auth/withUser.ts';
import {
  customContentRepository as repo,
  type NewUnit,
} from '../repositories/customContentRepository.ts';
import type { Db } from '../types/db.ts';
import { badRequest, conflict, notFound } from '../types/errors.ts';

export const BOOK_TITLE_MAX = 120;
export const BOOK_UNITS_MAX = 900;
export const BOOKS_MAX = 100;

const UNIT_TYPES: readonly string[] = [
  'chapter',
  'daf',
  'siman',
  'page',
  'lesson',
] satisfies CustomUnitType[];

function parseObject(body: unknown, allowed: string[]): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw badRequest('Body must be a JSON object');
  }
  const unknown = Object.keys(body).find((k) => !allowed.includes(k));
  if (unknown !== undefined) throw badRequest(`Unknown field in body: ${unknown}`);
  return body as Record<string, unknown>;
}

function parseTitle(value: unknown): string {
  if (typeof value !== 'string') throw badRequest('title must be a string');
  const title = value.trim();
  if (title.length < 1 || [...title].length > BOOK_TITLE_MAX) {
    throw badRequest(`title must be 1-${BOOK_TITLE_MAX} characters`);
  }
  return title;
}

function parseUnitCount(value: unknown): number {
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > BOOK_UNITS_MAX) {
    throw badRequest(`unitCount must be an integer 1-${BOOK_UNITS_MAX}`);
  }
  return value as number;
}

/** Validates a `POST /api/my-books` body. */
export function parseBookCreate(body: unknown): CustomBookCreate {
  const { title, unitType, unitCount } = parseObject(body, ['title', 'unitType', 'unitCount']);
  if (typeof unitType !== 'string' || !UNIT_TYPES.includes(unitType)) {
    throw badRequest(`unitType must be one of: ${UNIT_TYPES.join(', ')}`);
  }
  return {
    title: parseTitle(title),
    unitType: unitType as CustomUnitType,
    unitCount: parseUnitCount(unitCount),
  };
}

/** Validates a `PATCH /api/my-books/:bookId` body: at least one of title and unitCount. */
export function parseBookUpdate(body: unknown): CustomBookUpdate {
  const fields = parseObject(body, ['title', 'unitCount']);
  if (Object.keys(fields).length === 0) throw badRequest('Give title or unitCount');
  return {
    ...('title' in fields && { title: parseTitle(fields.title) }),
    ...('unitCount' in fields && { unitCount: parseUnitCount(fields.unitCount) }),
  };
}

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'];

/** 1–999 in Hebrew letters, as in the shared catalog: 1 → א׳, 15 → ט״ו, 119 → קי״ט. */
export function hebrewNumeral(n: number): string {
  const rest = n % 100;
  const tail =
    rest === 15 ? 'טו' : rest === 16 ? 'טז' : TENS[Math.floor(rest / 10)]! + ONES[rest % 10]!;
  const letters = HUNDREDS[Math.floor(n / 100)]! + tail;
  return letters.length === 1 ? `${letters}׳` : `${letters.slice(0, -1)}״${letters.slice(-1)}`;
}

/** The units at positions `from`..`to` of a book. A tractate's first daf is ב׳. */
export function makeUnits(
  bookTitle: string,
  unitType: CustomUnitType,
  from: number,
  to: number,
): NewUnit[] {
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => {
    const position = from + i;
    const number = unitType === 'daf' ? position + 1 : position;
    const label =
      unitType === 'page' || unitType === 'lesson' ? String(number) : hebrewNumeral(number);
    return { title: `${bookTitle} ${label}`, label, number, position };
  });
}

/** The signed-in user's private books. Every query runs as the user (RLS). */
export function createCustomContentService(db: Db) {
  const find = async (tx: Db, id: number): Promise<CustomBook> => {
    const book = await repo.findBook(tx, id);
    if (!book) throw notFound('Book not found');
    return book;
  };

  return {
    list(user: AuthUser): Promise<CustomBook[]> {
      return readAsUser(db, user, (tx) => repo.findBooks(tx));
    },

    get(user: AuthUser, id: number): Promise<CustomBook> {
      return readAsUser(db, user, (tx) => find(tx, id));
    },

    listUnits(user: AuthUser, id: number): Promise<ContentUnit[]> {
      return readAsUser(db, user, async (tx) => {
        await find(tx, id);
        return repo.findUnits(tx, id);
      });
    },

    create(user: AuthUser, input: CustomBookCreate): Promise<CustomBook> {
      return withUser(db, user, async (tx) => {
        await repo.lock(tx, user.id);
        if ((await repo.findBooks(tx)).length >= BOOKS_MAX) {
          throw conflict(`A user may have at most ${BOOKS_MAX} books`);
        }
        const id = await repo.insertBook(tx, user.id, input.title);
        const units = makeUnits(input.title, input.unitType, 1, input.unitCount);
        await repo.insertUnits(tx, user.id, id, input.unitType, units);
        return find(tx, id);
      });
    },

    /**
     * Renames the book and / or changes its number of units, at the end of the book. Units
     * that a track lists one by one cannot be removed (409): the track has to change first.
     */
    update(user: AuthUser, id: number, update: CustomBookUpdate): Promise<CustomBook> {
      return withUser(db, user, async (tx) => {
        await repo.lock(tx, user.id);
        const book = await find(tx, id);
        const title = update.title ?? book.titleHe;
        if (title !== book.titleHe) await repo.rename(tx, id, title);

        const unitCount = update.unitCount ?? book.leafCount;
        if (unitCount < book.leafCount) {
          const used = await repo.findTracksUsing(tx, id, {
            wholeBook: false,
            afterPosition: unitCount,
          });
          if (used.length > 0) throw conflict('Units to remove are used in a track');
          await repo.deleteUnitsAfter(tx, id, unitCount);
        } else if (unitCount > book.leafCount) {
          const unitType = book.leafType as CustomUnitType;
          const units = makeUnits(title, unitType, book.leafCount + 1, unitCount);
          await repo.insertUnits(tx, user.id, id, unitType, units);
        }
        return find(tx, id);
      });
    },

    /** Deletes a book that no track uses (409 otherwise, so no track loses its content). */
    remove(user: AuthUser, id: number): Promise<void> {
      return withUser(db, user, async (tx) => {
        await repo.lock(tx, user.id);
        await find(tx, id);
        const used = await repo.findTracksUsing(tx, id, { wholeBook: true, afterPosition: 0 });
        if (used.length > 0) throw conflict('The book is used in a track');
        await repo.deleteBook(tx, id);
      });
    },
  };
}

export type CustomContentService = ReturnType<typeof createCustomContentService>;
