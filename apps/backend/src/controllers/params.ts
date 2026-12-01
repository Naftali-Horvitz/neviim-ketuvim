import { badRequest } from '../types/errors.ts';

const MAX_INT = 2_147_483_647; // PostgreSQL `integer`

/** Parses a route parameter that must be a positive integer (e.g. "12"). */
export function parsePositiveInt(value: string | undefined, name: string): number {
  if (value === undefined || !/^[1-9]\d{0,9}$/.test(value) || Number(value) > MAX_INT) {
    throw badRequest(`${name} must be a positive integer`);
  }
  return Number(value);
}
