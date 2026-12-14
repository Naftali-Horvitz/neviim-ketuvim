-- =====================================================================
-- Starting a track over (phase G8): a track with custom dates moves to a new start date,
-- so its owner may also update its dates. The existing RLS update policy limits this to
-- the owner's rows, and the table's checks keep the dates valid.
-- =====================================================================
grant update (start_date, end_date) on public.tracks to authenticated;
