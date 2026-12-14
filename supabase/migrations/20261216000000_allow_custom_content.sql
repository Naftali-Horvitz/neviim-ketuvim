-- =====================================================================
-- Custom content (phase G9): a signed-in user may create, rename and delete units of their own.
-- Shared units (owner_id is null) stay read-only: no policy below ever matches them.
-- The tree triggers already require a unit to have the same owner as its parent.
-- =====================================================================
create policy "Users create their own content"
  on public.content_units for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy "Users update their own content"
  on public.content_units for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Users delete their own content"
  on public.content_units for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- Only the columns that are needed: the tree fields are computed by triggers. is_leaf is updated
-- by the triggers, which run with the user's own privileges.
grant insert (owner_id, parent_id, unit_type, title_he, label_he, number, position)
  on public.content_units to authenticated;
grant update (title_he, is_leaf) on public.content_units to authenticated;
grant delete on public.content_units to authenticated;
