-- =====================================================================
-- Removes the legacy Nevi'im/Ketuvim catalog (phase G10). The content tree (content_units)
-- holds the same books and chapters, and nothing refers to these tables any more. There is no
-- "cascade" on purpose: if something unexpected depends on them, this fails and changes nothing.
-- =====================================================================
drop table public.chapters;
drop table public.books;
