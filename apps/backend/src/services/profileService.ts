import type { Profile, ProfileUpdate } from '@learning-tracker/shared';
import type { AuthUser } from '../auth/verifyToken.ts';
import { readAsUser, withUser } from '../auth/withUser.ts';
import { profileRepository as repo } from '../repositories/profileRepository.ts';
import type { Db } from '../types/db.ts';
import { badRequest, notFound } from '../types/errors.ts';

export const DISPLAY_NAME_MAX = 80;

/** Validates a `PATCH /api/me` body: exactly `{ displayName }`, 1–80 characters after trimming. */
export function parseProfileUpdate(body: unknown): ProfileUpdate {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw badRequest('Body must be a JSON object');
  }
  const unknownKeys = Object.keys(body).filter((k) => k !== 'displayName');
  if (unknownKeys.length > 0) throw badRequest(`Unknown field: ${unknownKeys[0]}`);
  const { displayName } = body as { displayName?: unknown };
  if (typeof displayName !== 'string') throw badRequest('displayName must be a string');
  const trimmed = displayName.trim();
  if (trimmed.length < 1 || [...trimmed].length > DISPLAY_NAME_MAX) {
    throw badRequest(`displayName must be 1-${DISPLAY_NAME_MAX} characters`);
  }
  return { displayName: trimmed };
}

/** The signed-in user's profile. Every query runs as the user (RLS). */
export function createProfileService(db: Db) {
  const toProfile = (user: AuthUser, row: Omit<Profile, 'email'> | null): Profile => {
    if (!row) throw notFound('Profile not found');
    return { ...row, email: user.email };
  };

  return {
    getMe(user: AuthUser): Promise<Profile> {
      return readAsUser(db, user, async (tx) => toProfile(user, await repo.findById(tx, user.id)));
    },

    updateMe(user: AuthUser, update: ProfileUpdate): Promise<Profile> {
      return withUser(db, user, async (tx) =>
        toProfile(user, await repo.updateDisplayName(tx, user.id, update.displayName)),
      );
    },
  };
}

export type ProfileService = ReturnType<typeof createProfileService>;
