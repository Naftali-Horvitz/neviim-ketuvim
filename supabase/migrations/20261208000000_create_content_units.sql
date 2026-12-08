-- =====================================================================
-- Generic content tree (design: docs/design/generic-learning-tracker.md, phase G1).
--
-- content_units holds every learning unit as a tree of any depth:
--   Tanakh → Section → Book → Chapter, Mishnah → Order → Tractate → Chapter → Mishnah, …
--
-- Shared catalog units (owner_id is null) are public and read-only; they are
-- maintained only through migrations/seeds. Custom content (owner_id = a user)
-- is private to its owner; write access for it is added in a later phase.
--
-- Derived tree fields (root_id, depth, sort_path, is_leaf) are maintained by
-- triggers — never set them by hand.
-- =====================================================================

-- ---------------------------------------------------------------------
-- unit_types: lookup of unit kinds (book, chapter, daf, siman, …)
-- ---------------------------------------------------------------------
create table public.unit_types (
  code    text primary key,
  name_he text not null,

  constraint unit_types_code_format       check (code ~ '^[a-z][a-z_]*$'),
  constraint unit_types_name_he_not_blank check (length(btrim(name_he)) > 0)
);

comment on table public.unit_types is 'Kinds of learning units (book, chapter, daf, siman…). Read-only reference data.';

-- ---------------------------------------------------------------------
-- content_units: the content tree
-- ---------------------------------------------------------------------
create table public.content_units (
  id          bigint      generated always as identity primary key,
  catalog_key text,
  owner_id    uuid        references auth.users (id) on delete cascade,
  parent_id   bigint      references public.content_units (id) on delete cascade,
  root_id     bigint      not null references public.content_units (id) on delete cascade,
  unit_type   text        not null references public.unit_types (code),
  title_he    text        not null,
  label_he    text,
  number      integer,
  position    integer     not null,
  depth       smallint    not null,
  sort_path   integer[]   not null,
  is_leaf     boolean     not null default true,
  sefaria_ref text,
  created_at  timestamptz not null default now(),

  constraint content_units_catalog_key_key     unique (catalog_key),
  -- Deferrable so siblings can swap positions inside one transaction.
  constraint content_units_parent_position_key unique (parent_id, position) deferrable initially deferred,
  constraint content_units_shared_has_key      check ((owner_id is null) = (catalog_key is not null)),
  constraint content_units_catalog_key_format  check (catalog_key ~ '^[a-z0-9]+([.-][a-z0-9]+)*$'),
  constraint content_units_title_he_length     check (length(btrim(title_he)) between 1 and 200),
  constraint content_units_label_he_length     check (label_he is null or length(btrim(label_he)) between 1 and 50),
  constraint content_units_number_positive     check (number is null or number > 0),
  constraint content_units_position_positive   check (position > 0),
  constraint content_units_sefaria_ref_length  check (sefaria_ref is null or length(btrim(sefaria_ref)) between 1 and 300),
  constraint content_units_depth_matches_path  check (depth >= 0 and cardinality(sort_path) = depth + 1)
);

comment on table  public.content_units             is 'Learning units as a tree: shared catalog (owner_id null) and private custom content.';
comment on column public.content_units.catalog_key is 'Stable key of a shared unit, e.g. tanakh.joshua.1. Null for custom content.';
comment on column public.content_units.owner_id    is 'Null = shared catalog; otherwise the user who owns this custom content.';
comment on column public.content_units.root_id     is 'Top unit (collection) of the tree. Maintained by trigger.';
comment on column public.content_units.label_he    is 'Short label within the parent, e.g. א׳, קי״ט.';
comment on column public.content_units.number      is 'Numeric value where meaningful: chapter 1, daf 2, siman 343.';
comment on column public.content_units.position    is 'Order among siblings (1..n).';
comment on column public.content_units.sort_path   is 'Positions from the root to this unit. ORDER BY sort_path = full tree order. Maintained by trigger.';
comment on column public.content_units.is_leaf     is 'True when the unit has no children (the unit that is marked as learned). Maintained by trigger.';
comment on column public.content_units.sefaria_ref is 'Sefaria reference (e.g. "Joshua 1") for a future text integration.';

-- Roots are ordered among themselves (shared catalog / per owner).
create unique index content_units_shared_root_position_key
  on public.content_units (position) where parent_id is null and owner_id is null;
create unique index content_units_owned_root_position_key
  on public.content_units (owner_id, position) where parent_id is null and owner_id is not null;

-- parent_id is covered by content_units_parent_position_key.
create index content_units_root_sort_path_idx on public.content_units (root_id, sort_path);
create index content_units_owner_id_idx       on public.content_units (owner_id) where owner_id is not null;
create index content_units_unit_type_idx      on public.content_units (unit_type);

-- ---------------------------------------------------------------------
-- Tree maintenance triggers
-- ---------------------------------------------------------------------

-- Computes root_id, depth and sort_path from the parent; enforces same owner.
create function public.content_units_set_tree_fields()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
declare
  parent public.content_units%rowtype;
begin
  if tg_op = 'UPDATE' then
    if new.parent_id is distinct from old.parent_id then
      raise exception 'content_units: moving a unit to another parent is not supported'
        using errcode = 'feature_not_supported';
    end if;
    if new.owner_id is distinct from old.owner_id then
      raise exception 'content_units: changing the owner of a unit is not supported'
        using errcode = 'feature_not_supported';
    end if;
  else
    new.is_leaf := true;  -- a new unit has no children yet
  end if;

  if new.parent_id is null then
    new.root_id   := new.id;
    new.depth     := 0;
    new.sort_path := array[new.position];
  else
    select * into parent from public.content_units where id = new.parent_id;
    if not found then
      raise exception 'content_units: parent % does not exist', new.parent_id
        using errcode = 'foreign_key_violation';
    end if;
    if parent.owner_id is distinct from new.owner_id then
      raise exception 'content_units: a unit must have the same owner as its parent'
        using errcode = 'check_violation';
    end if;
    new.root_id   := parent.root_id;
    new.depth     := parent.depth + 1;
    new.sort_path := parent.sort_path || new.position;
  end if;
  return new;
end;
$$;

create trigger content_units_set_tree_fields
  before insert or update on public.content_units
  for each row execute function public.content_units_set_tree_fields();

-- A unit with a new child is no longer a leaf.
create function public.content_units_mark_parent_not_leaf()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if new.parent_id is not null then
    update public.content_units set is_leaf = false where id = new.parent_id and is_leaf;
  end if;
  return null;
end;
$$;

create trigger content_units_mark_parent_not_leaf
  after insert on public.content_units
  for each row execute function public.content_units_mark_parent_not_leaf();

-- A unit whose last child was deleted becomes a leaf again.
create function public.content_units_refresh_parent_leaf()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if old.parent_id is not null then
    update public.content_units p
    set is_leaf = not exists (select 1 from public.content_units c where c.parent_id = p.id)
    where p.id = old.parent_id;
  end if;
  return null;
end;
$$;

create trigger content_units_refresh_parent_leaf
  after delete on public.content_units
  for each row execute function public.content_units_refresh_parent_leaf();

-- When a unit's sort_path changes (its position changed), recompute its children,
-- which in turn recompute theirs (the BEFORE trigger rebuilds sort_path from the parent).
create function public.content_units_propagate_sort_path()
  returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  update public.content_units set position = position where parent_id = new.id;
  return null;
end;
$$;

create trigger content_units_propagate_sort_path
  after update on public.content_units
  for each row
  when (old.sort_path is distinct from new.sort_path)
  execute function public.content_units_propagate_sort_path();

-- Trigger functions are not meant to be called directly.
revoke execute on function public.content_units_set_tree_fields()      from public;
revoke execute on function public.content_units_mark_parent_not_leaf() from public;
revoke execute on function public.content_units_refresh_parent_leaf()  from public;
revoke execute on function public.content_units_propagate_sort_path()  from public;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.unit_types    enable row level security;
alter table public.content_units enable row level security;

create policy "Unit types are publicly readable"
  on public.unit_types for select
  to anon, authenticated
  using (true);

create policy "Shared content is publicly readable"
  on public.content_units for select
  to anon
  using (owner_id is null);

create policy "Signed-in users read shared and their own content"
  on public.content_units for select
  to authenticated
  using (owner_id is null or owner_id = (select auth.uid()));

-- Read-only for the API roles for now (custom content writes come in a later phase).
-- Revoke everything Supabase grants by default, then grant only SELECT.
revoke all on public.unit_types    from anon, authenticated;
revoke all on public.content_units from anon, authenticated;
grant select on public.unit_types    to anon, authenticated;
grant select on public.content_units to anon, authenticated;
