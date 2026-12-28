# Design: Reading Screen (H7)

| Status   | Proposed. Decisions R-2 to R-4 made on 28 December 2026; R-5 and R-6 are open        |
| -------- | ------------------------------------------------------------------------------------ |
| Builds   | [daily-learning-and-reading.md](daily-learning-and-reading.md) section 5, phase H7   |
| Replaces | That section's plan to store texts in the database (`unit_texts`): nothing is stored |

The user learns the text itself inside the app. A book icon opens it: from a day of a track, at that
day's portion; from the catalog, through the book's division, down to the unit to read. **The app keeps
no copy of the texts.** Every unit already holds its Sefaria reference (`content_units.sefaria_ref`); the
text is fetched from Sefaria when the screen is opened, and only then.

## 1. Goals and limits

- Read today's portion in one tap, and mark it as learned on the same screen.
- Reach any place in a book from the catalog, one level at a time, as the catalog works today.
- Show only texts the app may show (section 4). A unit without such a text shows no icon (rule 7 of
  the stage: no promises).
- Not in this phase: commentaries (Rashi), translations, search inside the text, notes, highlights,
  reading the user's own books (H8), offline reading, AI (its own design).

## 2. Where the icon appears

The icon is `bookOpen` (a new icon, the same size and color as the other row icons), on the end side of
the row, as its own button with its own label ("לימוד: ברכות"). The rest of the row keeps its current
action.

| Place                               | Tapping the icon opens                                                 |
| ----------------------------------- | ---------------------------------------------------------------------- |
| A day on the track board (`DayRow`) | The reader of that day's portion                                       |
| A track on Today (`TrackTask`)      | The reader of today's portion                                          |
| A book in a catalog list (`Shelf`)  | The book's division in reading mode (section 3.2)                      |
| The header of a catalog unit page   | The same unit's division in reading mode                               |
| A cell in reading mode              | One level down; on the last level, the reader at that unit (section 3) |

Hidden on rest days, while choosing days to mark together, for units without a readable text
(`readable: false`), and for the user's own books.

## 3. Screens

### 3.1 The reader

```text
Reader, from a track                     Reader, from the catalog
┌──────────────────────────────────┐     ┌──────────────────────────────────┐
│ →  דף יומי · ברכות ב׳          ⋯ │     │ →  משנה ברכות א׳               ⋯ │
├──────────────────────────────────┤     ├──────────────────────────────────┤
│ ברכות ב׳ ע״א                     │     │ א  מאימתי קורין את שמע בערבית... │
│ מאימתי קורין את שמע              │     │ ┃ב  מאימתי קורין את שמע בשחרית...│ ← the chosen
│ בערבין...                        │     │ ג  בית שמאי אומרים...            │   mishnah
│ ...                              │     │ ...                              │
│ ברכות ב׳ ע״ב                     │     │                                  │
│ ...                              │     │ ברכות ב׳                         │ ← the next
│ מקור: ספריא · Wikisource ·       │     │ א  היה קורא בתורה...             │   chapter, already
│ CC-BY-SA                         │     │ (scrolls on, up and down)        │   loaded
├──────────────────────────────────┤     │ מקור: ספריא · Mishnah, ed. Romm, │
│ [          למדתי ✓             ] │     │ Vilna 1913 · נחלת הכלל           │
└──────────────────────────────────┘     └──────────────────────────────────┘
```

- **Routes:** `/read/:unitId` (from the catalog) and `/tracks/:trackId/days/:date/read` (from a track).
  Both are inner screens of the shell, without a tab of their own, and with a back arrow that returns
  to where the reader was opened from (the catalog page, the board or Today).
- **Passages.** The text is loaded in passages: a passage is one text section of Sefaria (a Tanakh
  chapter, an amud, a Mishnah chapter, a siman, a Mishneh Torah chapter). A unit that is a segment of
  a passage (a mishnah, a se'if, a halacha, a mitzvah, a paragraph) is a paragraph inside it.
- **It opens at the chosen unit (R-2).** Tapping mishnah ג׳ opens the reader at mishnah ג׳, at the top
  of the screen and softly highlighted. The user scrolls back to the mishnayot before it and on to
  the ones after it, without a tap: the text continues across chapters, books and tractates, inside
  the same collection. The title in the header follows the passage in view ("משנה ברכות ב׳").
- **No waiting at the edges (R-2).** Passages are fetched before they are needed:
  - When a passage is shown, the screen already asks for the one before it and the one after it, in
    the background. When the user nears the end of what is loaded (about one screen before it), the
    next passage is added; the same upward. Adding a passage above does not move the text the user is
    reading.
  - The server does the same for every passage it serves: it fetches its two neighbours into its
    memory cache, once for all users (section 5).
  - At most 6 passages are kept on the screen; those far away are removed, and fetched again (from the
    memory) if the user scrolls back to them.
- **From a track,** the screen shows the passages of all the day's units, one after another, each with
  a small heading ("ברכות ב׳ ע״א"). Units of the day that are segments are highlighted inside their
  passage, as above. All the day's passages are fetched at once when the screen opens. The screen
  opens at the first unit not yet learned, and ends with the day's portion: the day is the task. The
  primary action, at the bottom, is **"למדתי ✓"**: it marks the day, as the check on the board does,
  and goes back. When the day is already marked it shows "נלמד ✓", and tapping it unmarks.
- **From the catalog** there is no marking: that stays in the tracks (one primary action per
  screen).
- **The text:** large (20px by default), a serif Hebrew font from the system (`Noto Serif Hebrew`,
  `David`, `Times New Roman`, serif: no font download), line height 1.9, one paragraph per segment,
  with its small letter (א, ב…) on the start side. Plain text only, never HTML (section 5).
- **Menu (⋯):** text size (four steps); vowels "מלא / ניקוד / ללא" (only when the text has them,
  usually Tanakh); "פתיחה בספריא" (a link to the same place at sefaria.org); in the Talmud, "צורת הדף"
  (section 4.1). The choices are kept on the device with the other preferences.
- **Source line** under every passage: "מקור: ספריא · <version> · <license>", with links to the
  version's source and to the license. No Sefaria logo: their name and marks need written consent,
  except their "Powered by Sefaria" badge, which may be added later.
- **States:** loading (the existing skeleton, per passage, so the first passage shows while the next
  ones load); error, "הטקסט לא זמין כרגע", with "נסו שוב" and "פתיחה בספריא"; a portion with more
  than 20 passages (a long self-built day) loads 20 and shows "הצג עוד".
- **Signed-in users only (R-4).** The reader is part of learning in a track, not a library for
  everyone: guests in the public catalog see no icon, and the API asks for a signed-in user. Whoever
  wants to read without the app can use Sefaria.
- **Layout:** like every screen (`page--fill`). Only the text area scrolls, and the header and the
  bottom bar stay in place, on the phone too.

### 3.2 Reading mode of the catalog

```text
Catalog list                          Reading mode: tractate              Reading mode: chapter
┌───────────────────────────────┐     ┌──────────────────────────────┐    ┌───────────────────────────┐
│ משנה › סדר זרעים              │     │ →  לימוד: ברכות              │    │ →  לימוד: ברכות א׳        │
│ ┌───────────────────────────┐ │     │ בחרו מקום ללימוד             │    │ בחרו מקום ללימוד          │
│ │ ברכות · 57 משניות     📖 │ │ ──▶ │ [א׳] [ב׳] [ג׳] [ד׳] ...      │──▶ │ [א׳] [ב׳] [ג׳] [ד׳] [ה׳]  │──▶ reader at
│ │ פאה · 69 משניות       📖 │ │     │ (learned cells stay green)   │    │                           │    mishnah ג׳
│ └───────────────────────────┘ │     └──────────────────────────────┘    └───────────────────────────┘
```

- **Route:** `/catalog/:unitId/read`. It is the existing unit page (`UnitPage`), with a `reading`
  flag; it is not a new screen.
- Its title is "לימוד: <unit>", with one hint line, "בחרו מקום ללימוד". The page's "מסלול חדש" button
  is hidden.
- **Every cell and row becomes a link**, also those that are not links today: a unit with children
  opens its own page in reading mode, and the last level opens the reader. Topics (Shulchan Aruch)
  open as today, and their cells are links too.
- The marks of the user's tracks stay on the cells, so the user sees what was learned.
- The normal page (`/catalog/:unitId`) does not change, except for the icon in its header.

## 4. Text sources and licenses

**Sefaria's terms of use** (last updated 14 December 2026, read on 28 December 2026), section 3:
"Content may be used for commercial purposes only to the extent permitted by the license applicable to
that Content and these Terms of Use", and "Bulk, automated or machine-repeated access to Content must
be made through the data export." Section 4.2: "Any reuse must comply with the underlying license(s),
including any restriction on commercial use or derivative works." Fetching one passage when a user
opens it, keeping no copy, matches these terms.

**Not read yet:** section 18 of the terms, on developers and the API (caching, rate limits). It must
be read in full before the symbolic fee (H10) starts. Until then, the backend follows the strictest
reading: on demand only, a short memory cache, and a low rate.

**Allowed licenses** (decision P1: the app will charge a symbolic fee): Public Domain (also written
"PD"), CC0, CC-BY, CC-BY-SA. Anything else, including "unknown", an empty license and "Copyright", is
not shown. The backend checks the license **of every response**, not only of the list below, because a
version's license can change at Sefaria.

| Collection     | Versions (Hebrew), in order of preference                                           | License         | Vowels  |
| -------------- | ----------------------------------------------------------------------------------- | --------------- | ------- |
| Tanakh         | Tanach with Ta'amei Hamikra                                                         | Public Domain   | Yes     |
| Mishnah        | Mishnah, ed. Romm, Vilna 1913; then the Kaufmann manuscript (Bikkurim chapter 4)    | Public Domain   | No      |
| Talmud Bavli   | Wikisource Talmud Bavli                                                             | CC-BY-SA        | No      |
| Shulchan Aruch | The Lemberg edition of each part (Maginei Eretz, Ashlei Ravrevei, Apei Ravrevei, …) | Public Domain   | No      |
| Mishneh Torah  | Wikisource Mishneh Torah; then Mechon Mamre (Hilchot Na'arah Betulah chapter 3)     | CC-BY-SA and PD | Partial |

- The versions with vowels of the Talmud (William Davidson) and the Mishnah (Torat Emet, Kehati) are
  CC-BY-NC or under copyright, so they are not used.
- The list is in `apps/backend/src/config/textSources.ts`. One request asks for all the versions of
  a collection; the first one that exists with an allowed license is used.

**Verification on 29 December 2026** (`apps/backend/scripts/verify-texts.ts`: the first and last
passage of all 231 books, 461 passages):

- Tanakh, Talmud Bavli and the Shulchan Aruch: every passage found, with the planned version.
- **Fixed in this step:** Bikkurim chapter 4 is not in the Vilna edition (the Kaufmann manuscript
  is used); Hilchot Na'arah Betulah chapter 3 is not in Wikisource (Mechon Mamre is used); the last
  part of the negative mitzvot now includes its five closing paragraphs (366–370); Me'ilah 22b does
  not exist at Sefaria (the tractate ends on 22a), so it has no reference and is skipped.
- **Known, not fixed:** Hilchot Malveh VeLoveh chapter 27 exists only in a non-commercial version:
  the reader shows "הטקסט לא זמין כרגע" with the link to Sefaria. In about one Mishneh Torah chapter
  of 16 the catalog has one halacha more than every version at Sefaria (Hilchot Eruvin 8: 16 and
  15); the paragraphs are matched in order and the last halacha has none. Tracks of the Rambam count
  chapters, so they are not affected. Some passages have empty paragraphs; the reader skips them.
- **To decide:** whether to remove the amud Me'ilah 22b from the catalog (it may have marks).

- CC-BY-SA asks for credit (the source line) and for sharing changes under the same license. The text
  is shown as it is, without changes. Removing vowels on the screen is a way of viewing it, done on the
  device; it is not a new text.

### 4.1 The page layout of the Talmud (צורת הדף)

The user asked to check the Daf Yomi portal (פורטל הדף היומי, daf-yomi.com) for the classic page
layout of the Vilna Shas, next to the plain text.

- **The portal could not be checked automatically:** its pages, and those of HebrewBooks, refuse
  automatic reading (HTTP 403). Its address for an amud and its terms of use must be checked in a
  browser.
- **First version: a link.** The reader menu of the Talmud has "צורת הדף": it opens the same amud on
  the portal in a new tab. A link copies nothing and shows the portal's page as it is, so it needs
  only the address of an amud (built from tractate, daf and side, and tested on the first and last
  amud of every tractate).
- **The image inside the app** (the page under the text, or instead of it) only with the portal's
  written permission, or from a source whose license allows it. The Vilna Shas itself (1880–1886) is
  in the public domain, but a scan of it is a work of whoever made it, so its license must be checked
  too. Candidates: the portal (permission), Wikimedia Commons scans, e-daf.com (no license found on
  its site).

## 5. Backend

### API

`GET /api/catalog/units/:unitId/text`: for signed-in users only (`auth`, R-4), with
`Cache-Control: private, max-age=3600`.

```ts
/** The text of one passage (packages/shared). */
type TextPassage = {
  unitId: number; // the passage unit (a chapter, an amud, a siman)
  titleHe: string;
  sefariaUrl: string; // the same place at sefaria.org
  segments: { unitId: number | null; labelHe: string | null; text: string }[];
  version: { title: string; license: string; sourceUrl: string | null };
  prevUnitId: number | null; // neighbouring passages in the collection
  nextUnitId: number | null;
};
// Response: { passages: TextPassage[]; focusUnitId: number | null }
```

- **The unit asked for** decides the passages: a segment returns its parent passage, with
  `focusUnitId`; a passage (a chapter, an amud, a siman with its se'ifim) returns itself; a unit just
  above passages (a daf, with its two amudim) returns its passages, when they are 4 or fewer. A larger
  unit (a tractate) is refused with `422 text_too_long`: the reader never asks for one.
- The track reader asks for each unit of the day, a few at a time, in order.
- Errors: `404` unknown unit; `404 text_unavailable` no readable text (no reference, a collection
  without an allowed version, a user's own book); `502 text_source_failed` Sefaria failed or was too
  slow.

### Structure

- **Which units are segments:** a new column, `unit_types.is_segment` (true for `mishnah`, `seif`,
  `halacha`, `mitzvah`, `paragraph`), in a new migration. The tree stays the source of truth: a passage
  is a leaf that is not a segment, or the parent of segment leaves. `ContentUnit` gets
  `readable: boolean`: there is a reference, and the unit's collection has text versions.
- **Text versions:** a small list in the backend code (`services/textSources.ts`): for each collection
  key, the Hebrew versions in order of preference. The allowed licenses are in the same file. This is
  configuration, not catalog content, so it does not need a table.
- **`services/sefariaClient.ts`:** the only code that talks to Sefaria.
  `GET https://www.sefaria.org/api/v3/texts/<ref>?version=hebrew|<versionTitle>&return_format=text_only`.
  - Timeout of 8 seconds, at most 2 requests at the same time, and one request per passage even when
    several users open it together.
  - A generic `User-Agent` with the app's name and public address, and nothing about the user.
  - An optional free Sefaria API key in a backend variable, `SEFARIA_API_KEY`, never in the frontend.
  - The response's `versions[0].license` is checked against the allowed list; the nested `text` array
    is flattened into segments and matched to the passage's segment units by order. When the counts
    differ, the extra text is shown without a label and the mismatch is logged.
- **Memory cache:** up to 300 passages for 12 hours, in the server's memory only, so that a popular
  daily portion is fetched once and not by every user. **Fetching ahead (R-2):** after a passage is
  served, its previous and next passages are fetched into the cache in the background, unless they
  are there already. This is one passage each way, never a whole book, and it shares the limit of 2
  requests at a time. It is lost on every restart. This is a cache,
  not a copy: nothing is written to the database.
- **No HTML reaches the screen:** `text_only` removes Sefaria's markup; the backend also removes any
  tag that is left, and the frontend shows the text as text (never `dangerouslySetInnerHTML`).

## 6. Frontend

- New: `features/reading/ReaderPage.tsx` (both routes), `ReadingText.tsx` (passage, segments,
  highlight, source line), `textDisplay.ts` (removing vowels and te'amim, with tests),
  `ReaderMenu.tsx`. The `bookOpen` icon.
- Changed: `DayRow`, `TodayPage` (`TrackTask`), `UnitPage`, `BookUnits`, `Shelf` (the icon and reading
  mode), `AppRoutes`, `lib/api/client.ts` (`getUnitText`), and preferences (`textSize`, `vowels`).
- The query key `text:<unitId>`. Texts are **not** kept on the device (`savedCache.ts`, `NOT_KEPT`): no
  copy of a text is stored anywhere, and a whole tractate in local storage would also fill it.
- "למדתי ✓" uses the existing `markDay` / `unmarkDay` and the same cache updates as the board, so the
  board and Today are correct after going back.

## 7. Tests and checks

- **Backend tests** with a fake Sefaria client (no network in CI): a passage for each collection
  type; a segment opens its parent with `focusUnitId`; a daf returns its two amudim; a tractate is
  refused; a refused license returns `text_unavailable`; a timeout returns `502`; two requests at
  once make one fetch; the cache; previous and next across a book boundary; the neighbours are
  fetched ahead after a passage is served; `401` without a user; no HTML in the result;
  `readable` in the catalog.
- **Frontend tests:** removing vowels (keeps letters, maqaf and punctuation); the targets of reading
  mode links (a unit with children, a leaf, a segment).
- **Verification script** (development only, not CI, slow and polite: one request every 2 seconds):
  for every collection, every book's chosen version exists with an allowed license, and for a sample
  of passages the number of segments equals the number of segment units. Its results go into this
  document before the step ships.
- **On the screen** (the local harness, phone and desktop, light and dark): the icon on all the places
  of section 2; reading mode down to the reader; the reader from a track, marking and going back; the
  text area scrolls alone; an error from Sefaria shows the error state.

## 8. Steps

Each step is one branch, with its tests and its documentation, and stops for approval.

| Step | Scope                                                                                                                                                                                                                                               |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1   | Backend (done, 29 December 2026): `is_segment`, text versions, Sefaria client, the API, tests, verification script                                                                                                                                  |
| R2   | The reader from the catalog (done, 29 December 2026): reading mode, the icon in lists and headers, continuous scrolling with fetching ahead. The amudim of a daf appear only in reading mode (the user's choice); the "צורת הדף" link waits for R-6 |
| R3   | The reader from a track: the icon on the board and on Today, the day's passages, "למדתי ✓"                                                                                                                                                          |

## 9. Decisions

| #   | Decision                                                                                       | Status                                                     |
| --- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| R-1 | No text is stored: fetched from Sefaria on opening, a memory cache only                        | Decided                                                    |
| R-2 | The reader opens at the chosen unit (a mishnah); the user scrolls back and on through the      | Decided                                                    |
|     | collection, and the passages around it are fetched ahead, so there is no waiting               |                                                            |
| R-3 | Mishnah from the Vilna edition, without vowels (the version with vowels, Kaufmann, is a        | Decided                                                    |
|     | manuscript that differs from the printed text); Talmud from Wikisource, without vowels         |                                                            |
| R-4 | Signed-in users only: guests see no icon, the API asks for a user                              | Decided                                                    |
| R-5 | Section 18 of Sefaria's terms is read in full before the symbolic fee (H10)                    | Open                                                       |
| R-6 | Page layout of the Talmud: a link to the Daf Yomi portal first; the image only with permission | Open: the portal's address and terms, checked in a browser |

## Sources

- Sefaria terms of use (published as a document embedded in
  [sefaria.org/terms](https://www.sefaria.org/terms)), last updated 14 December 2026
- [Sefaria: usage of the name and logo, text licenses](https://developers.sefaria.org/docs/usage-of-our-name-and-logo)
- [Sefaria API: v3 texts](https://developers.sefaria.org/reference/get-v3-texts)
- Version lists: `https://www.sefaria.org/api/texts/versions/<book>` (Berakhot, Mishnah Berakhot,
  Genesis, Shulchan Arukh Orach Chayim, Mishneh Torah Human Dispositions), read on 28 December 2026
