/** The signed-in user's profile (`GET /api/me`). */
export type Profile = {
  id: string;
  /** From the Google account; null if the account has none. */
  email: string | null;
  displayName: string;
  /** ISO timestamp. */
  createdAt: string;
};

/** Body of `PATCH /api/me`. */
export type ProfileUpdate = {
  displayName: string;
};
