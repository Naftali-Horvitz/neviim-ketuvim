-- =====================================================================
-- Shared catalog: the Mishneh Torah of the Rambam as a content tree (phase H5).
--   mishneh-torah                               collection  משנה תורה   (counted by chapter)
--   mishneh-torah.<section>                     section     (15: הקדמה, ספר המדע … ספר שופטים)
--   mishneh-torah.<book>                        book        (88: מסירת תורה שבעל פה, הלכות דעות …)
--   mishneh-torah.<book>.<n>                    chapter     (1,018)
--   mishneh-torah.<book>.<n>.<m>                halacha     (the leaves)
--
-- The halachot of every chapter were taken from Sefaria (api/shape, 27 December 2026); the books
-- and their order are those of the daily Rambam (@hebcal/learning), which reads 1,017 chapters:
-- the same, except that it reads the 5 chapters of סדר התפילה in 4 days.
--
-- The introduction has no chapters. Its four books are divided into three parts each, as the
-- daily Rambam reads them (מצוות עשה א׳–פ״ג, פ״ד–קס״ו, קס״ז–רמ״ח), and the parts are chapters:
--   mishneh-torah.<book>.<part>.<n>             mitzvah or paragraph (מסירת תורה, the mitzvot)
--   mishneh-torah.<book>.<part>.<ch>.<m>        paragraph (תוכן החיבור, chapters ch of Sefaria)
-- After the 365 negative mitzvot come 5 closing paragraphs (Sefaria 366-370): they are paragraphs
-- of the third part, labelled סיום א׳–ה׳.
--
-- catalog_key values are stable and must never change: user data will refer to them.
-- Idempotent: every insert skips keys that already exist. Safe to run more than once.
-- =====================================================================

-- Hebrew numeral with geresh / gershayim (א׳, ט״ו, רע״ב) for 1..999.
create or replace function pg_temp.hebrew_numeral(n integer) returns text
  language sql immutable
as $$
  select case when length(l) = 1 then l || '׳' else left(l, -1) || '״' || right(l, 1) end
  from (select (array['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק'])[n / 100 + 1]
               || case when n % 100 in (15, 16) then 'ט' || case n % 10 when 5 then 'ו' else 'ז' end
                       else (array['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'])[(n % 100) / 10 + 1]
                            || (array['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'])[n % 10 + 1]
                  end as l) x
$$;

drop table if exists pg_temp.mt_sections;
create temp table mt_sections (
  position integer not null,   -- 0 = the introduction
  slug     text    not null,
  name_he  text    not null
);

insert into mt_sections values
  (0, 'introduction', 'הקדמה'),
  (1, 'sefer-madda', 'ספר המדע'),
  (2, 'sefer-ahavah', 'ספר אהבה'),
  (3, 'sefer-zemanim', 'ספר זמנים'),
  (4, 'sefer-nashim', 'ספר נשים'),
  (5, 'sefer-kedushah', 'ספר קדושה'),
  (6, 'sefer-haflaah', 'ספר הפלאה'),
  (7, 'sefer-zeraim', 'ספר זרעים'),
  (8, 'sefer-avodah', 'ספר עבודה'),
  (9, 'sefer-korbanot', 'ספר קורבנות'),
  (10, 'sefer-taharah', 'ספר טהרה'),
  (11, 'sefer-nezikim', 'ספר נזיקין'),
  (12, 'sefer-kinyan', 'ספר קניין'),
  (13, 'sefer-mishpatim', 'ספר משפטים'),
  (14, 'sefer-shoftim', 'ספר שופטים');

drop table if exists pg_temp.mt_books;
create temp table mt_books (
  section      text      not null,
  position     integer   not null,
  slug         text      not null,
  name_he      text      not null,
  sefaria_name text      not null,
  chapters     integer[]            -- halachot in each chapter; null in the introduction
);

insert into mt_books values
  ('introduction', 1, 'transmission-of-the-oral-law', 'מסירת תורה שבעל פה', 'Mishneh Torah, Transmission of the Oral Law', null),
  ('introduction', 2, 'positive-mitzvot', 'מצוות עשה', 'Mishneh Torah, Positive Mitzvot', null),
  ('introduction', 3, 'negative-mitzvot', 'מצוות לא תעשה', 'Mishneh Torah, Negative Mitzvot', null),
  ('introduction', 4, 'overview-of-mishneh-torah-contents', 'תוכן החיבור', 'Mishneh Torah, Overview of Mishneh Torah Contents', '{23,9,13,8,6,7,10,12,9,11,8,8,8,10}'),
  ('sefer-madda', 1, 'foundations-of-the-torah', 'הלכות יסודי התורה', 'Mishneh Torah, Foundations of the Torah', '{12,12,11,13,11,9,7,3,5,5}'),
  ('sefer-madda', 2, 'human-dispositions', 'הלכות דעות', 'Mishneh Torah, Human Dispositions', '{7,7,3,23,13,10,8}'),
  ('sefer-madda', 3, 'torah-study', 'הלכות תלמוד תורה', 'Mishneh Torah, Torah Study', '{13,7,13,9,13,14,13}'),
  ('sefer-madda', 4, 'foreign-worship-and-customs-of-the-nations', 'הלכות עבודה זרה וחוקות הגויים', 'Mishneh Torah, Foreign Worship and Customs of the Nations', '{3,10,11,16,11,10,19,12,18,6,16,16}'),
  ('sefer-madda', 5, 'repentance', 'הלכות תשובה', 'Mishneh Torah, Repentance', '{4,11,14,6,5,5,8,8,2,7}'),
  ('sefer-ahavah', 1, 'reading-the-shema', 'הלכות קריאת שמע', 'Mishneh Torah, Reading the Shema', '{13,17,19,8}'),
  ('sefer-ahavah', 2, 'prayer-and-the-priestly-blessing', 'הלכות תפילה וברכת כהנים', 'Mishneh Torah, Prayer and the Priestly Blessing', '{10,19,11,19,15,10,18,12,14,16,21,24,25,14,12}'),
  ('sefer-ahavah', 3, 'tefillin-mezuzah-and-the-torah-scroll', 'הלכות תפילין ומזוזה וספר תורה', 'Mishneh Torah, Tefillin, Mezuzah and the Torah Scroll', '{20,11,19,26,11,13,16,4,15,11}'),
  ('sefer-ahavah', 4, 'fringes', 'הלכות ציצית', 'Mishneh Torah, Fringes', '{18,9,12}'),
  ('sefer-ahavah', 5, 'blessings', 'הלכות ברכות', 'Mishneh Torah, Blessings', '{20,14,13,12,17,20,15,16,9,26,16}'),
  ('sefer-ahavah', 6, 'circumcision', 'הלכות מילה', 'Mishneh Torah, Circumcision', '{18,10,9}'),
  ('sefer-ahavah', 7, 'order-of-prayer', 'סדר התפילה', 'Mishneh Torah, The Order of Prayer', '{10,37,10,4,7}'),
  ('sefer-zemanim', 1, 'sabbath', 'הלכות שבת', 'Mishneh Torah, Sabbath', '{19,25,22,6,21,25,9,16,20,25,17,19,22,24,22,24,36,28,26,14,36,33,28,13,26,23,17,19,29,15}'),
  ('sefer-zemanim', 2, 'eruvin', 'הלכות עירובין', 'Mishneh Torah, Eruvin', '{22,16,25,27,24,24,10,16}'),
  ('sefer-zemanim', 3, 'rest-on-the-tenth-of-tishrei', 'הלכות שביתת עשור', 'Mishneh Torah, Rest on the Tenth of Tishrei', '{7,11,10}'),
  ('sefer-zemanim', 4, 'rest-on-a-holiday', 'הלכות שביתת יום טוב', 'Mishneh Torah, Rest on a Holiday', '{24,18,17,26,20,24,25,22}'),
  ('sefer-zemanim', 5, 'leavened-and-unleavened-bread', 'הלכות חמץ ומצה', 'Mishneh Torah, Leavened and Unleavened Bread', '{10,19,11,12,26,12,13,14,41}'),
  ('sefer-zemanim', 6, 'shofar-sukkah-and-lulav', 'הלכות שופר וסוכה ולולב', 'Mishneh Torah, Shofar, Sukkah and Lulav', '{8,10,13,16,25,16,27,15}'),
  ('sefer-zemanim', 7, 'sheqel-dues', 'הלכות שקלים', 'Mishneh Torah, Sheqel Dues', '{10,10,15,13}'),
  ('sefer-zemanim', 8, 'sanctification-of-the-new-month', 'הלכות קידוש החודש', 'Mishneh Torah, Sanctification of the New Month', '{8,10,19,17,13,15,8,10,8,7,17,2,11,6,9,19,24,16,17}'),
  ('sefer-zemanim', 9, 'fasts', 'הלכות תעניות', 'Mishneh Torah, Fasts', '{17,18,11,19,19}'),
  ('sefer-zemanim', 10, 'scroll-of-esther-and-hanukkah', 'הלכות מגילה וחנוכה', 'Mishneh Torah, Scroll of Esther and Hanukkah', '{14,18,14,14}'),
  ('sefer-nashim', 1, 'marriage', 'הלכות אישות', 'Mishneh Torah, Marriage', '{8,27,24,22,29,18,23,6,31,19,17,24,20,24,20,31,19,28,22,14,18,35,18,25,13}'),
  ('sefer-nashim', 2, 'divorce', 'הלכות גירושין', 'Mishneh Torah, Divorce', '{28,20,19,25,18,30,24,24,41,23,28,24,29}'),
  ('sefer-nashim', 3, 'levirate-marriage-and-release', 'הלכות יבום וחליצה', 'Mishneh Torah, Levirate Marriage and Release', '{23,21,19,35,30,31,22,13}'),
  ('sefer-nashim', 4, 'virgin-maiden', 'הלכות נערה בתולה', 'Mishneh Torah, Virgin Maiden', '{15,17,12}'),
  ('sefer-nashim', 5, 'woman-suspected-of-infidelity', 'הלכות סוטה', 'Mishneh Torah, Woman Suspected of Infidelity', '{20,16,24,19}'),
  ('sefer-kedushah', 1, 'forbidden-intercourse', 'הלכות איסורי ביאה', 'Mishneh Torah, Forbidden Intercourse', '{23,14,17,22,25,23,24,22,39,21,19,25,18,19,33,13,21,30,23,20,32,21}'),
  ('sefer-kedushah', 2, 'forbidden-foods', 'הלכות מאכלות אסורות', 'Mishneh Torah, Forbidden Foods', '{24,24,24,22,15,21,21,18,28,24,26,29,28,19,34,35,32}'),
  ('sefer-kedushah', 3, 'ritual-slaughter', 'הלכות שחיטה', 'Mishneh Torah, Ritual Slaughter', '{29,22,25,18,12,21,21,26,21,14,15,17,21,17}'),
  ('sefer-haflaah', 1, 'oaths', 'הלכות שבועות', 'Mishneh Torah, Oaths', '{13,19,11,22,22,18,16,14,19,19,20,12}'),
  ('sefer-haflaah', 2, 'vows', 'הלכות נדרים', 'Mishneh Torah, Vows', '{30,19,12,16,16,18,17,14,23,13,26,21,25}'),
  ('sefer-haflaah', 3, 'nazariteship', 'הלכות נזירות', 'Mishneh Torah, Nazariteship', '{17,22,19,17,21,20,15,20,19,14}'),
  ('sefer-haflaah', 4, 'appraisals-and-devoted-property', 'הלכות ערכים וחרמין', 'Mishneh Torah, Appraisals and Devoted Property', '{23,13,20,28,19,34,20,14}'),
  ('sefer-zeraim', 1, 'diverse-species', 'הלכות כלאים', 'Mishneh Torah, Diverse Species', '{9,17,18,16,24,16,25,14,11,32}'),
  ('sefer-zeraim', 2, 'gifts-to-the-poor', 'הלכות מתנות עניים', 'Mishneh Torah, Gifts to the Poor', '{15,20,23,27,27,17,15,18,19,19}'),
  ('sefer-zeraim', 3, 'heave-offerings', 'הלכות תרומות', 'Mishneh Torah, Heave Offerings', '{26,17,24,21,26,19,23,16,10,26,28,22,16,21,22}'),
  ('sefer-zeraim', 4, 'tithes', 'הלכות מעשרות', 'Mishneh Torah, Tithes', '{16,8,25,18,23,22,13,9,13,13,15,18,21,10}'),
  ('sefer-zeraim', 5, 'second-tithes-and-fourth-year-s-fruit', 'הלכות מעשר שני ונטע רבעי', 'Mishneh Torah, Second Tithes and Fourth Year''s Fruit', '{14,16,25,22,15,16,20,15,13,21,17}'),
  ('sefer-zeraim', 6, 'first-fruits-and-other-gifts-to-priests-outside-the-sanctuary', 'הלכות ביכורים ושאר מתנות כהונה שבגבולין', 'Mishneh Torah, First Fruits and other Gifts to Priests Outside the Sanctuary', '{16,21,14,17,15,20,13,15,22,17,30,24}'),
  ('sefer-zeraim', 7, 'sabbatical-year-and-the-jubilee', 'הלכות שמיטה ויובל', 'Mishneh Torah, Sabbatical Year and the Jubilee', '{22,14,11,30,23,15,22,20,30,16,21,16,13}'),
  ('sefer-avodah', 1, 'chosen-temple', 'הלכות בית הבחירה', 'Mishneh Torah, The Chosen Temple', '{20,18,18,13,17,16,23,12}'),
  ('sefer-avodah', 2, 'vessels-of-the-sanctuary-and-those-who-serve-therein', 'הלכות כלי המקדש והעובדין בו', 'Mishneh Torah, Vessels of the Sanctuary and Those Who Serve Therein', '{19,13,11,22,17,11,20,19,11,13}'),
  ('sefer-avodah', 3, 'admission-into-the-sanctuary', 'הלכות ביאת מקדש', 'Mishneh Torah, Admission into the Sanctuary', '{17,12,24,18,19,12,13,17,15}'),
  ('sefer-avodah', 4, 'things-forbidden-on-the-altar', 'הלכות איסורי המזבח', 'Mishneh Torah, Things Forbidden on the Altar', '{12,16,15,18,13,15,11}'),
  ('sefer-avodah', 5, 'sacrificial-procedure', 'הלכות מעשה הקרבנות', 'Mishneh Torah, Sacrificial Procedure', '{19,15,15,11,21,23,12,21,25,23,9,23,14,17,8,17,15,18,16}'),
  ('sefer-avodah', 6, 'daily-offerings-and-additional-offerings', 'הלכות תמידים ומוספין', 'Mishneh Torah, Daily Offerings and Additional Offerings', '{12,15,22,14,16,11,25,20,13,20}'),
  ('sefer-avodah', 7, 'sacrifices-rendered-unfit', 'הלכות פסולי המוקדשין', 'Mishneh Torah, Sacrifices Rendered Unfit', '{37,26,25,27,13,24,12,11,7,5,31,18,9,10,20,11,20,24,15}'),
  ('sefer-avodah', 8, 'service-on-the-day-of-atonement', 'הלכות עבודת יום הכפורים', 'Mishneh Torah, Service on the Day of Atonement', '{8,7,11,2,28}'),
  ('sefer-avodah', 9, 'trespass', 'הלכות מעילה', 'Mishneh Torah, Trespass', '{13,16,13,11,16,13,11,9}'),
  ('sefer-korbanot', 1, 'paschal-offering', 'הלכות קרבן פסח', 'Mishneh Torah, Paschal Offering', '{20,15,9,11,9,13,9,15,9,15}'),
  ('sefer-korbanot', 2, 'festival-offering', 'הלכות חגיגה', 'Mishneh Torah, Festival Offering', '{11,14,7}'),
  ('sefer-korbanot', 3, 'firstlings', 'הלכות בכורות', 'Mishneh Torah, Firstlings', '{19,19,13,21,11,16,9,15}'),
  ('sefer-korbanot', 4, 'offerings-for-unintentional-transgressions', 'הלכות שגגות', 'Mishneh Torah, Offerings for Unintentional Transgressions', '{5,16,12,5,7,12,12,10,13,13,9,2,6,5,10}'),
  ('sefer-korbanot', 5, 'offerings-for-those-with-incomplete-atonement', 'הלכות מחוסרי כפרה', 'Mishneh Torah, Offerings for Those with Incomplete Atonement', '{13,14,7,3,11}'),
  ('sefer-korbanot', 6, 'substitution', 'הלכות תמורה', 'Mishneh Torah, Substitution', '{21,4,7,14}'),
  ('sefer-taharah', 1, 'defilement-by-a-corpse', 'הלכות טומאת מת', 'Mishneh Torah, Defilement by a Corpse', '{15,16,15,14,14,9,7,11,12,12,12,8,8,7,5,7,6,8,6,8,11,11,4,8,12}'),
  ('sefer-taharah', 2, 'red-heifer', 'הלכות פרה אדומה', 'Mishneh Torah, Red Heifer', '{15,8,4,18,7,16,11,8,18,10,7,12,12,10,10}'),
  ('sefer-taharah', 3, 'defilement-by-leprosy', 'הלכות טומאת צרעת', 'Mishneh Torah, Defilement by Leprosy', '{11,9,9,11,11,7,7,14,12,12,10,13,15,15,8,10}'),
  ('sefer-taharah', 4, 'those-who-defile-bed-or-seat', 'הלכות מטמאי משכב ומושב', 'Mishneh Torah, Those Who Defile Bed or Seat', '{16,10,9,15,9,6,8,11,5,11,12,23,8}'),
  ('sefer-taharah', 5, 'other-sources-of-defilement', 'הלכות שאר אבות הטומאות', 'Mishneh Torah, Other Sources of Defilement', '{17,12,16,14,19,16,6,13,11,10,16,16,13,12,11,10,9,16,4,13}'),
  ('sefer-taharah', 6, 'defilement-of-foods', 'הלכות טומאת אוכלים', 'Mishneh Torah, Defilement of Foods', '{25,28,10,16,22,19,9,19,11,17,17,12,17,17,8,12}'),
  ('sefer-taharah', 7, 'vessels', 'הלכות כלים', 'Mishneh Torah, Vessels', '{13,8,8,10,12,15,15,15,16,17,24,18,14,14,19,14,7,16,16,17,12,27,11,11,20,15,18,7}'),
  ('sefer-taharah', 8, 'immersion-pools', 'הלכות מקואות', 'Mishneh Torah, Immersion Pools', '{12,23,26,10,9,14,12,13,18,8,12}'),
  ('sefer-nezikim', 1, 'damages-to-property', 'הלכות נזקי ממון', 'Mishneh Torah, Damages to Property', '{11,20,15,14,10,13,13,14,14,14,13,22,27,16}'),
  ('sefer-nezikim', 2, 'theft', 'הלכות גניבה', 'Mishneh Torah, Theft', '{18,18,17,12,12,9,12,20,13}'),
  ('sefer-nezikim', 3, 'robbery-and-lost-property', 'הלכות גזילה ואבידה', 'Mishneh Torah, Robbery and Lost Property', '{13,16,16,17,18,16,13,14,16,12,20,15,20,13,18,11,13,14}'),
  ('sefer-nezikim', 4, 'one-who-injures-a-person-or-property', 'הלכות חובל ומזיק', 'Mishneh Torah, One Who Injures a Person or Property', '{19,20,11,22,13,16,19,15}'),
  ('sefer-nezikim', 5, 'murderer-and-the-preservation-of-life', 'הלכות רוצח ושמירת נפש', 'Mishneh Torah, Murderer and the Preservation of Life', '{16,16,13,12,14,15,15,11,17,10,16,15,14}'),
  ('sefer-kinyan', 1, 'sales', 'הלכות מכירה', 'Mishneh Torah, Sales', '{20,10,18,15,14,16,14,8,7,8,18,15,18,18,13,14,9,14,10,15,23,17,15,17,9,8,11,15,18,7}'),
  ('sefer-kinyan', 2, 'ownerless-property-and-gifts', 'הלכות זכייה ומתנה', 'Mishneh Torah, Ownerless Property and Gifts', '{15,18,15,14,9,24,15,27,26,15,24,17}'),
  ('sefer-kinyan', 3, 'neighbors', 'הלכות שכנים', 'Mishneh Torah, Neighbors', '{5,18,10,11,16,14,10,9,13,8,7,17,14,5}'),
  ('sefer-kinyan', 4, 'agents-and-partners', 'הלכות שלוחין ושותפין', 'Mishneh Torah, Agents and Partners', '{9,9,11,5,11,5,7,7,9,6}'),
  ('sefer-kinyan', 5, 'slaves', 'הלכות עבדים', 'Mishneh Torah, Slaves', '{10,12,15,16,17,8,9,21,8}'),
  ('sefer-mishpatim', 1, 'hiring', 'הלכות שכירות', 'Mishneh Torah, Hiring', '{6,12,10,8,8,11,8,14,11,7,9,14,7}'),
  ('sefer-mishpatim', 2, 'borrowing-and-deposit', 'הלכות שאלה ופיקדון', 'Mishneh Torah, Borrowing and Deposit', '{10,11,4,9,7,5,12,6}'),
  ('sefer-mishpatim', 3, 'creditor-and-debtor', 'הלכות מלווה ולווה', 'Mishneh Torah, Creditor and Debtor', '{8,8,8,14,17,8,12,15,10,6,11,11,8,15,7,12,9,10,8,5,7,17,18,11,14,12,17}'),
  ('sefer-mishpatim', 4, 'plaintiff-and-defendant', 'הלכות טוען ונטען', 'Mishneh Torah, Plaintiff and Defendant', '{17,12,15,10,12,8,8,10,13,6,10,20,11,14,11,10}'),
  ('sefer-mishpatim', 5, 'inheritances', 'הלכות נחלות', 'Mishneh Torah, Inheritances', '{13,17,9,8,9,13,10,2,15,8,13}'),
  ('sefer-shoftim', 1, 'sanhedrin-and-the-penalties-within-their-jurisdiction', 'הלכות סנהדרין והעונשין המסורין להם', 'Mishneh Torah, The Sanhedrin and the Penalties within Their Jurisdiction', '{10,14,10,15,18,9,10,3,3,9,11,5,8,14,13,12,9,6,4,12,11,10,10,10,11,7}'),
  ('sefer-shoftim', 2, 'testimony', 'הלכות עדות', 'Mishneh Torah, Testimony', '{6,5,12,7,9,8,7,5,12,5,10,10,15,7,6,6,7,8,3,10,10,5}'),
  ('sefer-shoftim', 3, 'rebels', 'הלכות ממרים', 'Mishneh Torah, Rebels', '{5,9,8,3,15,15,14}'),
  ('sefer-shoftim', 4, 'mourning', 'הלכות אבל', 'Mishneh Torah, Mourning', '{11,15,14,9,20,13,8,10,15,10,8,12,12,26}'),
  ('sefer-shoftim', 5, 'kings-and-wars', 'הלכות מלכים ומלחמות', 'Mishneh Torah, Kings and Wars', '{12,6,10,10,12,15,15,11,14,12,9,5}');

-- The three parts of each book of the introduction: items first..last (chapters first..last of
-- תוכן החיבור).
drop table if exists pg_temp.mt_parts;
create temp table mt_parts (slug text not null, part integer not null, first integer not null, last integer not null);
insert into mt_parts values
  ('transmission-of-the-oral-law', 1, 1, 21), ('transmission-of-the-oral-law', 2, 22, 33), ('transmission-of-the-oral-law', 3, 34, 45),
  ('positive-mitzvot', 1, 1, 83), ('positive-mitzvot', 2, 84, 166), ('positive-mitzvot', 3, 167, 248),
  ('negative-mitzvot', 1, 1, 122), ('negative-mitzvot', 2, 123, 245), ('negative-mitzvot', 3, 246, 365),
  ('overview-of-mishneh-torah-contents', 1, 1, 4), ('overview-of-mishneh-torah-contents', 2, 5, 9), ('overview-of-mishneh-torah-contents', 3, 10, 14);

-- Chapters: of the books (הלכות דעות ג׳), and the parts of the introduction (מצוות עשה א׳–פ״ג).
drop table if exists pg_temp.mt_chapters;
create temp table mt_chapters as
select b.slug, b.name_he, b.sefaria_name, c.n::int as n, c.size, null::int as first, null::int as last,
       pg_temp.hebrew_numeral(c.n::int) as label, b.sefaria_name || ' ' || c.n as ref
from mt_books b
cross join lateral unnest(b.chapters) with ordinality as c(size, n)
where b.section <> 'introduction'
union all
select b.slug, b.name_he, b.sefaria_name, p.part, null, p.first, p.last,
       pg_temp.hebrew_numeral(p.first) || '–' || pg_temp.hebrew_numeral(p.last),
       b.sefaria_name || ' ' || p.first || '-' || p.last
from mt_books b
join mt_parts p on p.slug = b.slug;

-- Collection
insert into public.content_units (catalog_key, unit_type, title_he, position, sefaria_ref, count_level)
values ('mishneh-torah', 'collection', 'משנה תורה', 5, 'Mishneh Torah', 'chapter')
on conflict (catalog_key) do nothing;

-- Sections (ספר המדע)
insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position)
select 'mishneh-torah.' || s.slug,
       (select id from public.content_units where catalog_key = 'mishneh-torah'),
       'section', s.name_he, s.position + 1
from mt_sections s
order by s.position
on conflict (catalog_key) do nothing;

-- Books (הלכות דעות)
insert into public.content_units (catalog_key, parent_id, unit_type, title_he, position, sefaria_ref)
select 'mishneh-torah.' || b.slug, p.id, 'book', b.name_he, b.position, b.sefaria_name
from mt_books b
join public.content_units p on p.catalog_key = 'mishneh-torah.' || b.section
order by p.position, b.position
on conflict (catalog_key) do nothing;

-- Chapters (הלכות דעות ג׳)
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, number, position, sefaria_ref)
select 'mishneh-torah.' || c.slug || '.' || c.n,
       p.id, 'chapter', c.name_he || ' ' || c.label, c.label, c.n, c.n, c.ref
from mt_chapters c
join public.content_units p on p.catalog_key = 'mishneh-torah.' || c.slug
order by p.sort_path, c.n
on conflict (catalog_key) do nothing;

-- Halachot (הלכות דעות ג׳, ה׳)
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, number, position, sefaria_ref)
select 'mishneh-torah.' || c.slug || '.' || c.n || '.' || m,
       p.id, 'halacha',
       c.name_he || ' ' || c.label || ', ' || pg_temp.hebrew_numeral(m),
       pg_temp.hebrew_numeral(m), m, m,
       c.ref || ':' || m
from mt_chapters c
join public.content_units p on p.catalog_key = 'mishneh-torah.' || c.slug || '.' || c.n
cross join lateral generate_series(1, c.size) as m
where c.size is not null
order by p.sort_path, m
on conflict (catalog_key) do nothing;

-- The introduction: mitzvot (מצוות עשה פ״ג) and paragraphs (מסירת תורה שבעל פה כ״א), then the
-- closing paragraphs of the negative mitzvot (מצוות לא תעשה, סיום ב׳).
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, number, position, sefaria_ref)
select 'mishneh-torah.' || c.slug || '.' || c.n || '.' || i,
       p.id,
       case when i > 365 or c.slug = 'transmission-of-the-oral-law' then 'paragraph' else 'mitzvah' end,
       c.name_he || case when i > 365 then ', סיום ' || pg_temp.hebrew_numeral(i - 365)
                         else ' ' || pg_temp.hebrew_numeral(i) end,
       case when i > 365 then 'סיום ' || pg_temp.hebrew_numeral(i - 365) else pg_temp.hebrew_numeral(i) end,
       case when i > 365 then null else i end,
       i - c.first + 1,
       c.sefaria_name || ' ' || i
from mt_chapters c
join public.content_units p on p.catalog_key = 'mishneh-torah.' || c.slug || '.' || c.n
cross join lateral generate_series(c.first, case when c.slug = 'negative-mitzvot' and c.n = 3 then 370 else c.last end) as i
where c.first is not null and c.slug <> 'overview-of-mishneh-torah-contents'
order by p.sort_path, i
on conflict (catalog_key) do nothing;

-- תוכן החיבור: the paragraphs of its chapters (תוכן החיבור ד׳, ח׳).
insert into public.content_units
  (catalog_key, parent_id, unit_type, title_he, label_he, position, sefaria_ref)
select 'mishneh-torah.' || c.slug || '.' || c.n || '.' || ch || '.' || m,
       p.id, 'paragraph',
       c.name_he || ' ' || pg_temp.hebrew_numeral(ch) || ', ' || pg_temp.hebrew_numeral(m),
       pg_temp.hebrew_numeral(ch) || ', ' || pg_temp.hebrew_numeral(m),
       (row_number() over (partition by c.n order by ch, m))::int,
       c.sefaria_name || ' ' || ch || ':' || m
from mt_chapters c
join mt_books b on b.slug = c.slug
join public.content_units p on p.catalog_key = 'mishneh-torah.' || c.slug || '.' || c.n
cross join lateral generate_series(c.first, c.last) as ch
cross join lateral generate_series(1, b.chapters[ch]) as m
where c.slug = 'overview-of-mishneh-torah-contents'
order by p.sort_path, ch, m
on conflict (catalog_key) do nothing;

-- The last part of the negative mitzvot ends with five closing paragraphs (סיום א׳–ה׳), which
-- Sefaria numbers 366–370: its text reference includes them.
update public.content_units set sefaria_ref = 'Mishneh Torah, Negative Mitzvot 246-370'
where catalog_key = 'mishneh-torah.negative-mitzvot.3'
  and sefaria_ref is distinct from 'Mishneh Torah, Negative Mitzvot 246-370';

drop table pg_temp.mt_chapters;
drop table pg_temp.mt_parts;
drop table pg_temp.mt_books;
drop table pg_temp.mt_sections;
