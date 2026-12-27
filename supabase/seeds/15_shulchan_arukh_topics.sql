-- =====================================================================
-- Shared catalog: the topics of the Shulchan Aruch (הלכות שבת: Orach Chayim 242-344).
--
-- Taken from Sefaria (api/v2/raw/index/Shulchan_Arukh,_<part>, alt_structs.Topic, 27 December
-- 2026). Topics are whole simanim: where Sefaria divides a siman between two topics, they are one
-- topic here (Yoreh De'ah 297: הלכות כלאי זרעים וכלאי בהמה; Choshen Mishpat 171-175: הלכות חלוקת
-- שותפות ומצרנות). Sefaria's last topic of Yoreh De'ah ends at 402; here it ends at the last
-- siman, 403. The topics of every part cover all its simanim, in order, without gaps.
--
-- Idempotent: a topic that exists (part and position) is skipped. Safe to run more than once.
-- =====================================================================

drop table if exists pg_temp.sa_topics;
create temp table sa_topics (
  part     text    not null,
  position integer not null,
  title_he text    not null,
  first    integer not null,   -- siman numbers
  last     integer not null
);

insert into sa_topics values
  ('orach-chayim', 1, 'הלכות הנהגת האדם בבוקר', 1, 7),
  ('orach-chayim', 2, 'הלכות ציצית', 8, 24),
  ('orach-chayim', 3, 'הלכות תפילין', 25, 46),
  ('orach-chayim', 4, 'הלכות ברכות השחר ושאר ברכות', 47, 57),
  ('orach-chayim', 5, 'הלכות קריאת שמע', 58, 88),
  ('orach-chayim', 6, 'הלכות תפילה', 89, 127),
  ('orach-chayim', 7, 'הלכות נשיאת כפים', 128, 135),
  ('orach-chayim', 8, 'הלכות קריאת התורה', 136, 149),
  ('orach-chayim', 9, 'הלכות בית הכנסת', 150, 156),
  ('orach-chayim', 10, 'הלכות נטילת ידים', 157, 165),
  ('orach-chayim', 11, 'הלכות סעודה', 166, 201),
  ('orach-chayim', 12, 'הלכות ברכת הפירות', 202, 214),
  ('orach-chayim', 13, 'הלכות שאר ברכות', 215, 241),
  ('orach-chayim', 14, 'הלכות שבת', 242, 344),
  ('orach-chayim', 15, 'הלכות ערובין', 345, 395),
  ('orach-chayim', 16, 'הלכות תחומין', 396, 407),
  ('orach-chayim', 17, 'הלכות עירובי תחומין', 408, 416),
  ('orach-chayim', 18, 'הלכות ראש חודש', 417, 428),
  ('orach-chayim', 19, 'הלכות פסח', 429, 494),
  ('orach-chayim', 20, 'הלכות יום טוב', 495, 529),
  ('orach-chayim', 21, 'הלכות חול המועד', 530, 548),
  ('orach-chayim', 22, 'הלכות תשעה באב', 549, 561),
  ('orach-chayim', 23, 'הלכות תענית', 562, 580),
  ('orach-chayim', 24, 'הלכות ראש השנה', 581, 603),
  ('orach-chayim', 25, 'הלכות יום הכיפורים', 604, 624),
  ('orach-chayim', 26, 'הלכות סוכה', 625, 644),
  ('orach-chayim', 27, 'הלכות לולב', 645, 669),
  ('orach-chayim', 28, 'הלכות חנוכה', 670, 685),
  ('orach-chayim', 29, 'הלכות מגילה', 686, 697),
  ('yoreh-deah', 1, 'הלכות שחיטה', 1, 28),
  ('yoreh-deah', 2, 'הלכות טריפות', 29, 60),
  ('yoreh-deah', 3, 'הלכות מתנות כהונה', 61, 61),
  ('yoreh-deah', 4, 'הלכות אבר מן החי', 62, 62),
  ('yoreh-deah', 5, 'הלכות בשר שנתעלם מן העין', 63, 63),
  ('yoreh-deah', 6, 'הלכות חלב', 64, 64),
  ('yoreh-deah', 7, 'הלכות דם', 65, 68),
  ('yoreh-deah', 8, 'הלכות מליחה', 69, 78),
  ('yoreh-deah', 9, 'סימני בהמה וחיה טהורה', 79, 80),
  ('yoreh-deah', 10, 'דיני דברים היוצאים מן החי', 81, 81),
  ('yoreh-deah', 11, 'דיני עוף טהור', 82, 82),
  ('yoreh-deah', 12, 'דיני דגים', 83, 83),
  ('yoreh-deah', 13, 'דיני תולעים', 84, 85),
  ('yoreh-deah', 14, 'הלכות ביצים', 86, 86),
  ('yoreh-deah', 15, 'הלכות בשר בחלב', 87, 97),
  ('yoreh-deah', 16, 'הלכות תערובות', 98, 111),
  ('yoreh-deah', 17, 'דיני פת ושלקות וחלב וגבינה של עובדי כוכבים', 112, 119),
  ('yoreh-deah', 18, 'הלכות הכשר כלים', 120, 121),
  ('yoreh-deah', 19, 'הלכות נותן טעם לפגם', 122, 122),
  ('yoreh-deah', 20, 'הלכות יין נסך', 123, 134),
  ('yoreh-deah', 21, 'הלכות כלי היין', 135, 138),
  ('yoreh-deah', 22, 'הלכות עבודת כוכבים', 139, 158),
  ('yoreh-deah', 23, 'הלכות ריבית', 159, 177),
  ('yoreh-deah', 24, 'הלכות חקות העובדי כוכבים', 178, 178),
  ('yoreh-deah', 25, 'הלכות מעונן ומכשף', 179, 179),
  ('yoreh-deah', 26, 'הלכות כתובת קעקע וקריחה', 180, 180),
  ('yoreh-deah', 27, 'הלכות גילוח', 181, 181),
  ('yoreh-deah', 28, 'הלכות לא ילבש גבר', 182, 182),
  ('yoreh-deah', 29, 'הלכות נדה', 183, 200),
  ('yoreh-deah', 30, 'הלכות מקואות', 201, 202),
  ('yoreh-deah', 31, 'הלכות נדרים', 203, 235),
  ('yoreh-deah', 32, 'הלכות שבועות', 236, 239),
  ('yoreh-deah', 33, 'הלכות כבוד אב ואם', 240, 241),
  ('yoreh-deah', 34, 'הלכות כבוד רבו ות״ח', 242, 242),
  ('yoreh-deah', 35, 'הלכות כבוד תלמיד חכם', 243, 244),
  ('yoreh-deah', 36, 'הלכות מלמדים', 245, 245),
  ('yoreh-deah', 37, 'הלכות תלמוד תורה', 246, 246),
  ('yoreh-deah', 38, 'הלכות צדקה', 247, 259),
  ('yoreh-deah', 39, 'הלכות מילה', 260, 266),
  ('yoreh-deah', 40, 'הלכות עבדים', 267, 267),
  ('yoreh-deah', 41, 'הלכות גרים', 268, 269),
  ('yoreh-deah', 42, 'הלכות ספר תורה', 270, 284),
  ('yoreh-deah', 43, 'הלכות מזוזה', 285, 291),
  ('yoreh-deah', 44, 'הלכות שלוח הקן', 292, 292),
  ('yoreh-deah', 45, 'הלכות חדש', 293, 293),
  ('yoreh-deah', 46, 'הלכות ערלה', 294, 294),
  ('yoreh-deah', 47, 'הלכות כלאי אילן', 295, 295),
  ('yoreh-deah', 48, 'הלכות כלאי הכרם', 296, 296),
  ('yoreh-deah', 49, 'הלכות כלאי זרעים וכלאי בהמה', 297, 297),
  ('yoreh-deah', 50, 'הלכות כלאי בגדים', 298, 304),
  ('yoreh-deah', 51, 'הלכות פדיון בכור', 305, 305),
  ('yoreh-deah', 52, 'הלכות בכור בהמה טהורה', 306, 320),
  ('yoreh-deah', 53, 'הלכות פטר חמור', 321, 321),
  ('yoreh-deah', 54, 'הלכות חלה', 322, 330),
  ('yoreh-deah', 55, 'הלכות תרומות ומעשרות ומתנות עניים וראשית הגז', 331, 333),
  ('yoreh-deah', 56, 'הלכות נידוי וחרם', 334, 334),
  ('yoreh-deah', 57, 'הלכות ביקור חולים ורפואה ונוטה למות וגוסס', 335, 339),
  ('yoreh-deah', 58, 'הלכות קריעה', 340, 340),
  ('yoreh-deah', 59, 'הלכות אנינות', 341, 341),
  ('yoreh-deah', 60, 'הלכות אבילות', 342, 403),
  ('even-haezer', 1, 'הלכות פריה ורביה', 1, 6),
  ('even-haezer', 2, 'הלכות אישות', 7, 25),
  ('even-haezer', 3, 'הלכות קידושין', 26, 65),
  ('even-haezer', 4, 'הלכות כתובות', 66, 118),
  ('even-haezer', 5, 'הלכות גיטין', 119, 154),
  ('even-haezer', 6, 'הלכות מיאון', 155, 155),
  ('even-haezer', 7, 'הלכות יבום', 156, 168),
  ('even-haezer', 8, 'הלכות חליצה', 169, 178),
  ('choshen-mishpat', 1, 'הלכות דיינים', 1, 27),
  ('choshen-mishpat', 2, 'הלכות עדות', 28, 38),
  ('choshen-mishpat', 3, 'הלכות הלואה', 39, 74),
  ('choshen-mishpat', 4, 'הלכות טוען ונטען', 75, 106),
  ('choshen-mishpat', 5, 'הלכות גביית חוב מהיתומים', 107, 110),
  ('choshen-mishpat', 6, 'הלכות גביית חוב מנכסים משועבדים', 111, 116),
  ('choshen-mishpat', 7, 'הלכות אפותיקי', 117, 120),
  ('choshen-mishpat', 8, 'הלכות העושה שליח לגבות חובו', 121, 121),
  ('choshen-mishpat', 9, 'הלכות הרשאה', 122, 128),
  ('choshen-mishpat', 10, 'הלכות ערב', 129, 152),
  ('choshen-mishpat', 11, 'הלכות נזקי שכנים', 153, 156),
  ('choshen-mishpat', 12, 'הלכות שותפים בקרקע', 157, 170),
  ('choshen-mishpat', 13, 'הלכות חלוקת שותפות ומצרנות', 171, 175),
  ('choshen-mishpat', 14, 'הלכות שותפים', 176, 181),
  ('choshen-mishpat', 15, 'הלכות שלוחין', 182, 226),
  ('choshen-mishpat', 16, 'הלכות אונאה ומקח טעות', 227, 240),
  ('choshen-mishpat', 17, 'הלכות מתנה', 241, 249),
  ('choshen-mishpat', 18, 'הלכות מתנת שכיב מרע', 250, 258),
  ('choshen-mishpat', 19, 'הלכות אבידה ומציאה', 259, 271),
  ('choshen-mishpat', 20, 'הלכות פריקה וטעינה ודין הולכי דרכים', 272, 272),
  ('choshen-mishpat', 21, 'הלכות הפקר ונכסי הגר', 273, 275),
  ('choshen-mishpat', 22, 'הלכות נחלות', 276, 289),
  ('choshen-mishpat', 23, 'הלכות אפוטרופוס', 290, 290),
  ('choshen-mishpat', 24, 'הלכות פקדון', 291, 302),
  ('choshen-mishpat', 25, 'הלכות שומר שכר', 303, 305),
  ('choshen-mishpat', 26, 'הלכות אומנים', 306, 306),
  ('choshen-mishpat', 27, 'הלכות שוכר', 307, 319),
  ('choshen-mishpat', 28, 'הלכות חכירות וקבלנות', 320, 330),
  ('choshen-mishpat', 29, 'הלכות שכירות פועלים', 331, 347),
  ('choshen-mishpat', 30, 'הלכות גניבה', 348, 358),
  ('choshen-mishpat', 31, 'הלכות גזילה', 359, 377),
  ('choshen-mishpat', 32, 'הלכות נזיקין', 378, 387),
  ('choshen-mishpat', 33, 'הלכות מאבד ממון חבירו בידים ומוסר ומלשין', 388, 388),
  ('choshen-mishpat', 34, 'הלכות נזקי ממון', 389, 419),
  ('choshen-mishpat', 35, 'הלכות חובל בחבירו', 420, 427);

-- Siman 169 of Yoreh De'ah is printed with 168 (13_shulchan_arukh.sql): a topic ends at the
-- siman that holds its last number.
insert into public.content_topics (unit_id, position, title_he, first_unit_id, last_unit_id)
select p.id, t.position, t.title_he, f.id,
       (select l.id from public.content_units l
        where l.parent_id = p.id and l.number <= t.last
        order by l.number desc limit 1)
from sa_topics t
join public.content_units p on p.catalog_key = 'shulchan-arukh.' || t.part
join public.content_units f on f.catalog_key = 'shulchan-arukh.' || t.part || '.' || t.first
order by p.position, t.position
on conflict (unit_id, position) do nothing;

drop table pg_temp.sa_topics;
