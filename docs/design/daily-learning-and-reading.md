# Design: Daily Learning, Book Search and Reading

| Status | Proposed — waiting for approval. Nothing here is built yet.                         |
| ------ | ----------------------------------------------------------------------------------- |
| Builds | On [generic-learning-tracker.md](generic-learning-tracker.md) (phases G0–G10, done) |

Today the app answers one question very clearly: **what do I learn today, and did I learn it?** This
stage adds the classic daily tracks, any book by name, the text itself and a daily reminder, without
changing that question or adding noise around it.

## 1. UI rules

The current look stays: light background, white cards, blue for action, green for done, gold for
behind, Heebo. Every phase is checked against these rules before it is merged.

1. **Five tabs, forever.** בית · היום · קטלוג · סטטיסטיקות · פרופיל. No feature here adds a tab.
2. **One primary action per screen.** Anything else is a quiet link or sits in the "⋯" menu.
3. **An ability appears where it is needed, once.** Book search appears in the catalog search, the text
   opens from the portion, the reminder is one row in the settings.
4. **Show little, let the user open more.** Lists start short, with "הצג הכול".
5. **The app works without every addition.** No text, no reminder or no network source: the portion and
   its check mark work exactly as today.
6. **Same components.** New screens reuse the existing cards, rows, sheets and states.
7. **No promises.** Only content that exists is shown (D20). No streaks or pressure (D21).

### What changes on each screen

| Screen     | Change                                                                           | What stays                             |
| ---------- | -------------------------------------------------------------------------------- | -------------------------------------- |
| Home       | Nothing                                                                          | Everything                             |
| Today      | Tapping the portion's name opens the text, when there is one                     | The list, the check mark, "כל הכבוד!"  |
| Catalog    | Three short areas: daily tracks, books, my books. Search also finds online books | Search field on top, cards, book pages |
| New track  | Joining a daily track is one screen with one button                              | Template and self-build flows          |
| Track view | A daily track shows progress in the current tractate or book                     | Board, "behind" card, menu             |
| Statistics | Nothing                                                                          | Everything                             |
| Settings   | One row: "תזכורת יומית", off by default, with a time                             | Existing rows                          |
| Reading    | New screen, opened from a portion; no tab of its own                             | —                                      |

### New screens

```text
Catalog                        Join a daily track           Reading
┌──────────────────────────┐   ┌──────────────────────────┐ ┌──────────────────────────┐
│ 🔍 חיפוש ספר או מסלול    │   │ דף יומי                  │ │ →  ערכין כ״ז          ⋯ │
│                          │   │ כל הש״ס, דף אחד ביום     │ │                          │
│ לימוד יומי      הצג הכול │   │                          │ │  (the text, large and    │
│ [דף יומי]  [משנה יומית]  │   │ היום: ערכין כ״ז          │ │   calm, nothing beside   │
│ [רמב״ם]    [929]         │   │ מצטרפים מהיום.           │ │   it)                    │
│                          │   │ מה שנלמד קודם לא נחשב    │ │                          │
│ ספרים                    │   │ פיגור.                   │ │  source and license      │
│ [תנ״ך] [משנה] [גמרא] …   │   │                          │ │                          │
│                          │   │ [     הצטרפות למסלול   ] │ │ [        למדתי ✓       ] │
│ הספרים שלי               │   │                          │ │                          │
└──────────────────────────┘   └──────────────────────────┘ └──────────────────────────┘
```

- **Reading menu (⋯):** text size, vowels on/off when both exist, "open at the source". Commentaries are
  not shown by default; Rashi may come later as one collapsed row under the text.
- **Online book search:** there is no separate screen. Catalog results come first; below them is one row,
  "ספרים נוספים ברשת". Choosing a book shows a preview (name, "26 פרקים", first and last unit) and one
  button, "הוספה לקטלוג". When nothing is found: "לא מצאנו את הספר", with the existing manual form,
  already filled with the name that was typed.
- **Reminder text:** one notification a day for all tracks together, such as "נשארו היום 2 מסלולים: דף יומי,
  משנה יומית". Nothing is sent when everything is already marked. Tapping it opens Today.

## 2. Catalog additions

Counts were taken from the Sefaria API on 14 December 2026 and must be verified against a second source
before seeding.

| Collection     | Structure                                     | Size                                         |
| -------------- | --------------------------------------------- | -------------------------------------------- |
| Mishnah        | Order → Tractate → Chapter → Mishnah          | 63 tractates, 525 chapters, 4,192 mishnayot  |
| Talmud Bavli   | Order → Tractate → Daf → Amud                 | 37 tractates, about 5,350 amudim             |
| Shulchan Aruch | Part → Siman → Se'if                          | 4 parts, 1,705 simanim, about 13,400 se'ifim |
| Mishneh Torah  | Book → Halakhot → Chapter                     | to be counted in its phase                   |
| Others         | Kitzur Shulchan Aruch, Chofetz Chaim, Tanya … | with their daily track                       |

**Two levels of units.** A tractate can be divided by chapters or by mishnayot, a siman by se'ifim, a daf
by amudim. The smallest unit is what is stored and marked. A track also keeps the level by which it is
divided and counted, so the screen says "דף כ״ז" and not "two amudim". The new-track form shows this
choice only for content that has two levels, with a default already selected.

Known special cases: Daf Yomi includes Shekalim (from the Yerushalmi) and Kinnim and Middot, which are
not among the 37 tractates; some first and last pages have only one amud.

## 3. Daily tracks

A daily track is a template with `schedule_kind = 'fixed_cycle'` (D14). Everyone learns the same portion
on the same date, and a day that was missed appears as "behind", as in every other track (D12).

| Wave | Tracks                                                                                                                                                               |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Daf Yomi · Mishnah Yomit (2 mishnayot) · Perek Yomi in Mishnah · 929 · Nach Yomi                                                                                     |
| 2    | Rambam: 3 chapters, 1 chapter, Sefer HaMitzvot · Halakhah Yomit (Shulchan Aruch) · Kitzur Shulchan Aruch · Amud Yomi and Daf HaYomi B'Halacha (Dirshu) · Daf a week  |
| 3    | Tanya · monthly Tehillim · Chofetz Chaim · Shemirat HaLashon · Arukh HaShulchan · Yerushalmi · weekly parasha by aliyot · Chok LeYisrael · Pirkei Avot in the summer |

- **Joining:** from today's portion until the end of the cycle. Earlier portions are not part of the track
  and are never "behind". When the cycle ends the app offers to join the next one.
- **Progress:** a 7½-year bar hardly moves, so the main bar shows the current tractate or book and the
  overall progress is a small line.
- **Dates are data.** Each cycle is stored as a list of day → portion and generated by a development
  script, so the app needs no outside service in order to know today's portion.
- **Portions that do not match units** (Tanya, Chok LeYisrael, parts of Tehillim 119, aliyot): the catalog
  holds a book whose units are the daily portions themselves. The engine stays unchanged.
- **Verification:** every cycle is compared, day by day, between the two sources (Sefaria calendars and
  Hebcal) and with the official start date. A difference is brought to the user, not guessed. One is
  already known: the Yerushalmi has two different daily divisions. Halakhah Yomit,
  Chok LeYisrael and the weekly parasha were found in Sefaria only, and the Dirshu tracks in Hebcal only
  (its Daf HaYomi B'Halacha has no dates for 2028), so these need an official calendar as the second source.

## 4. External sources

| Source              | Used for                                  | Findings                                                                                                                                      |
| ------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Sefaria API         | Book names, structure, text, daily tracks | No key needed; about 6,700 books, commentaries included; Hebrew names. Asks for self-imposed rate limiting and bulk download                  |
| `@hebcal/learning`  | Generating and checking cycle dates       | Covers 22 daily tracks offline. BSD-2, but it needs `@hebcal/core`, which is GPL-2.0-or-later: used only in a development script, not shipped |
| User's own material | Text that no source has                   | Section 6                                                                                                                                     |

Only the backend talks to an outside source; the frontend never does. Nothing about the user is sent,
only the name of a book or a reference. Calls have a timeout, a limit and a cache.

**Book search.** Sefaria's own name lookup finds "ספר החינוך", "חובות הלבבות" and "נפש החיים", but misses
"פניני הלכה שבת" and "מסכת ברכות", which do exist there. The backend therefore keeps a local copy of the
list of titles, refreshed on a schedule, and searches it with the catalog's normalization. Importing reads
the structure (names of levels, number of units at each level) and adds the book **once, for everyone**,
as a shared catalog book written by the backend. The user only chooses; they do not edit it. A structure
the app cannot represent is refused with a clear message.

**Limits to be clear about.** "The web" here means organized libraries, not the whole internet. A newly
published book usually will not be found, and the manual form remains the answer. Guessing a table of
contents with AI is not planned: a wrong chapter count would silently spoil a whole schedule.

## 5. Reading the text

- The text of a unit is fetched through `sefaria_ref` on first opening, stored, and served from the
  database afterwards.
- **Every text version has its own license**, stored with the text and shown under it:

  | Text                         | Versions found (Hebrew)                                                        |
  | ---------------------------- | ------------------------------------------------------------------------------ |
  | Tanakh                       | Public domain                                                                  |
  | Mishnah                      | Public domain (Romm, Vilna). The Kehati edition is copyrighted and is not used |
  | Talmud Bavli                 | CC-BY-NC (vocalized, William Davidson edition) or CC-BY-SA (Wikisource)        |
  | Rashi on the Talmud          | Public domain                                                                  |
  | Shulchan Aruch, Orach Chayim | Public domain                                                                  |
  | Mishneh Torah                | CC-BY-NC or CC-BY-SA                                                           |
  | Mishnah Berurah              | Unknown; Sefaria says to treat unknown as CC-BY-NC                             |
  | Peninei Halakhah             | CC-BY-NC                                                                       |

- An allow-list decides which licenses may be shown. Copyrighted text is never fetched.
- The Sefaria name and logo are trademarks; they offer a "powered by" badge for projects like this one.
- **Not checked yet:** Sefaria's terms-of-use page could not be read automatically. It must be read, and
  if storing the text is unclear, Sefaria asked, before the reading phase begins.

## 6. The user's own content

- Entered from a private book: "הוספת תוכן" in its "⋯" menu. Never during the creation of a track.
- First version: pasted text or a TXT / DOCX file. The app proposes a division by headings and the user
  confirms it before saving.
- Second version: PDF, shown page by page, one unit per page. Scans are shown as images; no OCR.
- Private to the user (RLS and a private storage bucket), with limits on size and type. Files are never
  shared between users, which also keeps copyright with the person who uploaded.

## 7. Reminder

- Web Push with a service worker and a manifest; the app becomes installable on the home screen.
- Desktop and Android: in the browser. **iPhone: only after adding the app to the home screen**
  (iOS 16.4 or later). The settings row explains this in one short sheet, only on an iPhone.
- The permission is requested only after the user turns the reminder on, never on entering the app.
- The server sends at the chosen time (Asia/Jerusalem) and skips a user with nothing left for today. A
  per-day record prevents duplicates; an expired subscription is deleted.
- Open decision for the user: whether to send on Shabbat and holidays. Recommended default: no.
- WhatsApp comes later: it needs a business account, approved messages and a payment per message.
- **Needs a public HTTPS address** and a server that is always on.

## 8. Data model

All through new migrations; nothing existing is removed.

| Addition                                                              | For                                      |
| --------------------------------------------------------------------- | ---------------------------------------- |
| `unit_types`: `amud`, `portion`                                       | Talmud; portions that do not match units |
| `tracks.schedule_kind = 'fixed_cycle'`, `tracks.study_level`          | Daily tracks; counting by daf or chapter |
| `template_days` (template, date or day number, first unit, last unit) | Cycle dates as data                      |
| `source_books` (source, key, Hebrew title, imported unit)             | Book search                              |
| `unit_texts` (unit, version, license, attribution, text, fetched at)  | Reading                                  |
| `user_texts` and a private storage bucket                             | The user's own content                   |
| `push_subscriptions`, `reminder_settings`, `reminder_log`             | Reminder                                 |

## 9. Phases

One branch each, with tests and documentation, and a stop for approval after each one.

| #   | Scope                                                                     | The user gets                           | Depends on        |
| --- | ------------------------------------------------------------------------- | --------------------------------------- | ----------------- |
| H0  | Mockup of the new and changed screens (mobile, desktop, dark)             | Sees and corrects before any code       | This plan         |
| H1  | Mishnah and Talmud Bavli in the catalog; dividing by two levels           | Tracks on any tractate                  | H0                |
| H2  | Fixed-cycle engine, joining screen, wave 1                                | Daf Yomi, Mishnah Yomit, 929 …          | H1                |
| H3  | Shulchan Aruch, Mishneh Torah, wave 2                                     | Rambam, Halakhah Yomit; siman and se'if | H2                |
| H4  | Public address (hosting, HTTPS, Google sign-in settings), installable app | The app on the phone                    | Choice of hosting |
| H5  | Browser reminder                                                          | Daily reminder                          | H4                |
| H6  | Book search and import                                                    | Any book by name                        | H1                |
| H7  | Reading screen, texts from Sefaria                                        | Learning inside the app                 | Terms check       |
| H8  | The user's own text (TXT / DOCX), then PDF                                | Any content                             | H7                |
| H9  | Wave 3                                                                    | All the classic daily tracks            | H2, H3            |

H4–H5 can move ahead of H1 once hosting is chosen.

## 10. Raised in the past, and where it belongs

| Item                                                                    | Place                                            |
| ----------------------------------------------------------------------- | ------------------------------------------------ |
| Shulchan Aruch, a single siman with its se'ifim (Yossi's example)       | H3                                               |
| Repeated learning / rounds (D2)                                         | After H9; the database is ready                  |
| Notice of how many days are missing                                     | One extra line in the reminder (H5)              |
| WhatsApp reminder (D21)                                                 | After H5                                         |
| Changing study days or the end date of an existing track                | After H9; keeps what was already marked          |
| Private books with parts and chapters                                   | With H8                                          |
| Units table with "remaining only" (in the original design, never built) | Drop: the daily board and "to catch up" cover it |
| Daily amount by text length, not by number of units                     | After H7, when the text lengths are known        |
| Sharing tracks, user-published templates                                | After H9, with its own design                    |
| Streaks, study-time estimates                                           | Not planned (D21)                                |

## 11. Decisions needed

| #   | Question                                                           | Recommendation                                            |
| --- | ------------------------------------------------------------------ | --------------------------------------------------------- |
| Q1  | Will the app ever be commercial (payment or ads)?                  | Decide before H7: if so, all CC-BY-NC texts are ruled out |
| Q2  | Order: catalog first or reminder first?                            | Catalog first; the reminder needs hosting                 |
| Q3  | Joining a daily track in the middle of its cycle                   | From today; earlier portions are not counted              |
| Q4  | Is an imported book visible to everyone?                           | Yes, shared; the user's own content is always private     |
| Q5  | A reminder on Shabbat and holidays?                                | No                                                        |
| Q6  | Hosting                                                            | Options and prices are compared at the start of H4        |
| Q7  | Is a daily track missing from the waves, or should one come first? | The waves as listed                                       |

## Sources

- [Sefaria: copyright and data use](https://developers.sefaria.org/docs/usage-of-our-name-and-logo)
- [Sefaria: licensing information](https://help.sefaria.org/hc/en-us/articles/18490043237148)
- [hebcal-learning](https://github.com/hebcal/hebcal-learning)
- [WebKit: web push on iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
