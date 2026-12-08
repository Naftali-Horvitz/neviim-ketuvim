import type { Profile } from '@learning-tracker/shared';
import type { Db } from '../types/db.ts';

type ProfileRow = Omit<Profile, 'email'>;

const COLUMNS = `id, display_name as "displayName",
  to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt"`;

/**
 * SQL for profiles. Always called with the transaction from withUser, so RLS
 * limits every query to the signed-in user's own row.
 */
export const profileRepository = {
  async findById(tx: Db, id: string): Promise<ProfileRow | null> {
    const { rows } = await tx.query<ProfileRow>(
      `select ${COLUMNS} from public.profiles where id = $1`,
      [id],
    );
    return rows[0] ?? null;
  },

  async updateDisplayName(tx: Db, id: string, displayName: string): Promise<ProfileRow | null> {
    const { rows } = await tx.query<ProfileRow>(
      `update public.profiles set display_name = $2 where id = $1 returning ${COLUMNS}`,
      [id, displayName],
    );
    return rows[0] ?? null;
  },
};
