-- =====================================================================
-- Segments: unit types that are paragraphs of one text section of Sefaria (a mishnah of a chapter,
-- a se'if of a siman). The reading screen loads a segment through its parent, the passage
-- (docs/design/reading-screen.md). Set by the seed of unit types.
-- =====================================================================

alter table public.unit_types
  add column is_segment boolean not null default false;

comment on column public.unit_types.is_segment is
  'True when a unit of this type is a paragraph of its parent''s text (mishnah, seif, halacha, …).';
