# Design: Daily Learning, Book Search and Reading

| Status | Plan and mockup (H0) approved. H1: deployed on Render; phone check pending.         |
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

| Screen     | Change                                                                            | What stays                             |
| ---------- | --------------------------------------------------------------------------------- | -------------------------------------- |
| Home       | Nothing                                                                           | Everything                             |
| Today      | Tapping the portion's name opens the text, when there is one                      | The list, the check mark, "כל הכבוד!"  |
| Catalog    | Three short areas: daily tracks, books, my books. Search also finds online books  | Search field on top, cards, book pages |
| New track  | Joining a daily track is one screen with one button; counting level in self-build | Template and self-build flows          |
| Track view | A daily track shows progress in the current tractate or book                      | Board, "behind" card, menu             |
| Statistics | Nothing                                                                           | Everything                             |
| Settings   | One row: "תזכורת יומית", off by default, with a time                              | Existing rows                          |
| Reading    | New screen, opened from a portion; no tab of its own                              | —                                      |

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

**Rule: every book is stored with its full hierarchy**, down to its smallest unit (decision P6).

| Collection     | Hierarchy                            | Also divided by        | Size                                         |
| -------------- | ------------------------------------ | ---------------------- | -------------------------------------------- |
| Mishnah        | Order → Tractate → Chapter → Mishnah | —                      | 63 tractates, 525 chapters, 4,192 mishnayot  |
| Talmud Bavli   | Order → Tractate → Daf → Amud        | Chapters (מאימתי …)    | 37 tractates, about 5,350 amudim             |
| Tanakh         | Section → Book → Chapter             | Weekly parasha (Torah) | 39 books, 929 chapters (no verses: P9)       |
| Shulchan Aruch | Part → Siman → Se'if                 | Topics (הלכות ציצית …) | 4 parts, 1,705 simanim, about 13,400 se'ifim |
| Mishneh Torah  | Book → Halakhot → Chapter → Halakhah | —                      | to be counted in its phase                   |
| Others         | All the levels the book has          | As the book has        | with their daily track                       |

**The user chooses what to learn and how.**

- **What:** any node at any level, or a range: all of Seder Zeraim, tractate Berakhot, chapter 1, or a
  single mishnah. The existing content picker already works this way; it gets more levels.
- **Pace:** the worldwide daily cycle (section 3), or the user's own pace (until a date, N days, chosen
  days of the week), exactly as today.
- **Counting level:** by which unit the content is divided and marked, for example chapters or
  mishnayot. One choice in the new-track form, with a default already selected: mishnah, daf, chapter in
  Tanakh, se'if. It is shown only when the content has more than one level.

**Progress is stored at the track's counting level**, not at the smallest unit. Today a track always uses
the leaves of the tree. `tracks.study_level` replaces that, and existing tracks keep "chapter", so adding
a deeper level (amudim under dafim) does not touch their marks. A test must prove this on a database with existing marks.

**Chapters in the Talmud.** A chapter often starts in the middle of an amud: chapter 2 of Berakhot starts
inside 13a. A chapter therefore cannot be a plain parent of whole pages. It is stored as a second division
of the tractate: a named range with an exact start and end. The tractate page shows one switch,
"דפים / פרקים". Choosing a chapter takes its pages, including a page it shares with its neighbour; a
track with both chapters contains that page once. Parashot and Shulchan Aruch topics use the same
mechanism.

**On the screen** only one level is open at a time (order, then tractate, then chapter), as in the catalog
today. The deep hierarchy never appears as one long tree.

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

- **Joining (P7):** the user chooses on the joining screen. **From today:** today's portion until the
  end of the cycle; earlier portions are not part of the track and are never "behind". **From the
  start of the cycle:** every portion since the cycle began is part of the track; the user marks what
  was already learned ("learned up to here" does it at once), and the rest is behind. When the cycle
  ends the app offers to join the next one.
- **Progress:** a 7½-year bar hardly moves, so the main bar shows the current tractate or book and the
  overall progress is a small line.
- **Dates are data.** The app needs no outside service in order to know today's portion. Every wave-1
  cycle learns the same number of units each study day, so a cycle is stored as a rule (start, period,
  study days) and checked day by day against Hebcal (docs/database.md). A cycle whose portions are
  not even will need a stored list of day → portion.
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

- **Detailed design: [reading-screen.md](reading-screen.md).** It replaces the storing of texts: the
  text of a unit is fetched through `sefaria_ref` each time the screen is opened, with a short memory
  cache only, and nothing is stored in the database.
- **Every text version has its own license**, stored with the text and shown under it:

  | Text                            | Can be shown in a paid app                  | Cannot be shown without permission         |
  | ------------------------------- | ------------------------------------------- | ------------------------------------------ |
  | Tanakh                          | Public domain, with vowels and te'amim      | —                                          |
  | Mishnah                         | Public domain (Romm, Vilna), without vowels | Kehati (copyright), Torat Emet (NC)        |
  | Talmud Bavli                    | Wikisource (CC-BY-SA)                       | William Davidson edition, with vowels (NC) |
  | Rashi on the Talmud             | Public domain                               | —                                          |
  | Shulchan Aruch, 4 parts         | Public domain                               | Torat Emet (NC)                            |
  | Mishneh Torah                   | Wikisource (CC-BY-SA)                       | Torat Emet (NC)                            |
  | Chofetz Chaim, Arukh HaShulchan | CC-BY-SA                                    | —                                          |
  | Yerushalmi                      | CC-BY                                       | —                                          |
  | Kitzur Shulchan Aruch           | One public domain version, to be checked    | Torat Emet (NC)                            |
  | Mishnah Berurah                 | —                                           | License unknown: treated as non-commercial |
  | Tanya, Peninei Halakhah         | —                                           | NC: needs permission from the publisher    |

  Checked on sample passages, not on whole books. A track whose text cannot be shown still works in full:
  schedule, marks and reminder. Only the text is missing.

- **The app will charge a symbolic fee (P1)**, so only public domain, CC0, CC-BY and CC-BY-SA are allowed.
  An allow-list in the backend enforces it; any other license, including an unknown one, is not fetched.
- CC-BY-SA requires credit, and sharing a modified text under the same license. The text is shown as is.
- The Sefaria name and logo are trademarks; they offer a "powered by" badge for projects like this one.
- **Not checked yet:** Sefaria's terms-of-use page could not be read automatically. It must be read, and
  if storing the text or using the API in a paid app is unclear, Sefaria asked, before H6 (book search).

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
- **Nothing is sent on Shabbat and holidays (P4)**, by the calendar in Israel, from the afternoon before
  until after nightfall. On Fridays and holiday eves a reminder set for the evening is sent at noon instead.
- WhatsApp comes later: it needs a business account, approved messages and a payment per message.
- **Needs a public HTTPS address** and a server that is always on.

## 8. Data model

All through new migrations; nothing existing is removed.

| Addition                                                                          | For                                              |
| --------------------------------------------------------------------------------- | ------------------------------------------------ |
| `unit_types`: `amud`, `verse`, `halakhah`, `portion`                              | Full hierarchy; portions that do not match units |
| `tracks.schedule_kind = 'fixed_cycle'`, `tracks.study_level`                      | Daily tracks; counting by daf or chapter         |
| `template_days` (template, date or day number, first unit, last unit)             | Cycle dates as data                              |
| `unit_divisions` (tractate or book, name, position, exact first and last point)   | Talmud chapters, parashot, topics                |
| `source_books` (source, key, Hebrew title, imported unit)                         | Book search                                      |
| `unit_types.is_segment` (no stored texts: [reading-screen.md](reading-screen.md)) | Reading                                          |
| `user_texts` and a private storage bucket                                         | The user's own content                           |
| `push_subscriptions`, `reminder_settings`, `reminder_log`                         | Reminder                                         |

## 9. Phases

One branch each, with tests and documentation, and a stop for approval after each one.

| #   | Scope                                                                                   | The user gets                           | Depends on             |
| --- | --------------------------------------------------------------------------------------- | --------------------------------------- | ---------------------- |
| H0  | Mockup of the new and changed screens (mobile, desktop, dark)                           | Sees and corrects before any code       | This plan              |
| H1  | Public address (hosting, HTTPS, Google sign-in settings), installable app               | The app on the phone                    | Choice of hosting      |
| H2  | Browser reminder                                                                        | Daily reminder                          | H1                     |
| H3  | Full hierarchy and counting level; Mishnah, Talmud Bavli                                | Any order, tractate, chapter or mishnah | H0                     |
| H4  | Fixed-cycle engine, joining screen, wave 1 (done, December 2026)                        | Daf Yomi, Mishnah Yomit, 929 …          | H3                     |
| H5  | Shulchan Aruch, Mishneh Torah, wave 2                                                   | Rambam, Halakhah Yomit; siman and se'if | H4                     |
| H6  | Book search and import                                                                  | Any book by name                        | H3, terms check        |
| H7  | Reading screen, texts from Sefaria                                                      | Learning inside the app                 | Terms check            |
| H8  | The user's own text (TXT / DOCX), then PDF                                              | Any content                             | H7                     |
| H9  | Wave 3                                                                                  | All the classic daily tracks            | H4, H5                 |
| H10 | Symbolic payment, with its own short design (what is free, provider, receipts, privacy) | —                                       | Before a public launch |

## 10. Raised in the past, and where it belongs

| Item                                                                    | Place                                            |
| ----------------------------------------------------------------------- | ------------------------------------------------ |
| Shulchan Aruch, a single siman with its se'ifim (Yossi's example)       | H5                                               |
| Repeated learning / rounds (D2)                                         | After H9; the database is ready                  |
| Notice of how many days are missing                                     | One extra line in the reminder (H2)              |
| WhatsApp reminder (D21)                                                 | After H2                                         |
| Changing study days or the end date of an existing track                | After H9; keeps what was already marked          |
| Private books with parts and chapters                                   | With H8                                          |
| Units table with "remaining only" (in the original design, never built) | Drop: the daily board and "to catch up" cover it |
| Daily amount by text length, not by number of units                     | After H7, when the text lengths are known        |
| Sharing tracks, user-published templates                                | After H9, with its own design                    |
| Streaks, study-time estimates                                           | Not planned (D21)                                |

## 11. Decisions

| #   | Decision                                                                                                | Status  |
| --- | ------------------------------------------------------------------------------------------------------- | ------- |
| P1  | The app will charge a symbolic fee: non-commercial texts are not used                                   | Decided |
| P2  | The reminder comes first, and therefore the public address before it                                    | Decided |
| P3  | A book imported from an online source is shared with everyone; the user's own content is always private | Decided |
| P4  | No reminder on Shabbat and holidays                                                                     | Decided |
| P5  | Learning by the worldwide cycle or at the user's own pace                                               | Decided |
| P6  | Every book has its full hierarchy, and a track can be made from any level of it                         | Decided |
| P7  | Joining a daily track in the middle of its cycle: the user chooses, from today (earlier portions are    | Decided |
|     | not part of the track) or from the start of the cycle (and marks what was already learned)              |         |
| P9  | No division of the Tanakh into verses: tracks count chapters                                            | Decided |
| P8  | Hosting: options and prices are compared at the start of H1                                             | Open    |

## Sources

- [Sefaria: copyright and data use](https://developers.sefaria.org/docs/usage-of-our-name-and-logo)
- [Sefaria: licensing information](https://help.sefaria.org/hc/en-us/articles/18490043237148)
- [hebcal-learning](https://github.com/hebcal/hebcal-learning)
- [WebKit: web push on iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)
