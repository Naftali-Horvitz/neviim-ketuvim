# Design: AI Quizzes and Daily Summaries

Status: **Proposed** (23 December 2026). Nothing is built yet; the open decisions are at the end.

Two features that use an AI model (Claude, through the Anthropic API) on the text the user learns:

- **Quiz**: test yourself on a range you learned, e.g. a week of Daf Yomi or ten chapters of Tanakh.
- **Summary**: a short summary of a day's portion, before learning (what to expect) or after it
  (review).

## 1. Principles

1. **Grounded in the text.** The model gets the text of the portion itself and is told to use only it.
   Every question and every summary point names where it comes from (chapter and verse, daf and line).
   Without the text the model relies on what it remembers, and on sacred texts a wrong verse or a
   made-up opinion is worse than nothing. So the features need the text in the database first (see §4).
2. **Generated once, shared by everyone.** The summary of Bereshit 1 is the same for every user. Each
   summary and each pool of questions is generated once per unit, stored, and served to everyone from
   then on. Most requests then cost nothing and open at once, like the rest of the app.
3. **Only the backend talks to the AI.** The API key lives in the backend's environment (Render), never
   in the frontend. Only public text is sent; nothing about the user (name, email, progress).
4. **Marked as AI.** Every quiz and summary says "נוצר בעזרת בינה מלאכותית, ייתכנו טעויות" and has a
   "דיווח על טעות" button. A summary describes the text; it never gives a halakhic ruling ("לא להלכה
   למעשה" on halakhic texts).
5. **Simple first.** Closed questions graded in the browser; no chat, no agent, no streaming in the
   first version.

## 2. The quiz

### What the user does

- On a track's screen: **"מבחן על מה שלמדתי"**. The default range is the last 7 days of the track
  that are marked as learned; it can be changed to "the last N days", "a range of days" or "the whole
  track so far".
- Choose the length (5 / 10 / 15 questions) and the level (easy / regular / challenging).
- One question per screen. After each answer: right or wrong, a one-line explanation and the source
  ("בראשית ג׳, ו׳"), with a link to the unit.
- At the end: the score, the questions that were wrong (to review), "another quiz on the same range".
- After marking the last day of a week on Today: a quiet suggestion "רוצים לבחון את עצמכם על השבוע?".

### Questions

- **Multiple choice** (4 options, one correct) and **true / false**. Graded in the browser; the answers
  come with the questions (a self-test, not an exam to protect).
- Every question has: the question, the options, the correct option, an explanation, the unit and the
  exact place (verse / line), the level, and the kinds of knowledge it checks (content, who said what,
  order of events, terms).
- Later (A5): **open questions** ("explain in your own words"), graded by the model with feedback.

### How a quiz is built

- For every unit (a chapter, a daf) the backend generates a **pool of questions** once, about 8 per unit
  across the levels, and stores it.
- A quiz on a range takes questions from the pools of the units in the range: spread over the units, by
  the chosen level, without repeating questions the user saw in the last quizzes on that range.
- So a quiz on a week opens at once once the pools exist. The first quiz on a unit with no pool waits
  for its generation (about 10–30 seconds), with a clear "מכין שאלות…" state.

### Results

- Each attempt is saved: range, score, the questions and the answers given. Private to the user (RLS),
  like progress.
- Stats screen (later): quizzes taken, average score, units to review.

## 3. The daily summary

- A **"סיכום"** button on the day's portion on Today and on a day of a track's board. It opens a sheet
  with the summary of the day's portion.
- The summary of a unit: 3–6 short points of what happens or what is discussed, the main terms or
  people, and one "שאלה למחשבה". Each point names its verse / line.
- A day's portion is a few units (e.g. 3 chapters): the sheet shows their summaries one after another,
  under their titles. No extra AI call for the day; it is built from the stored unit summaries.
- Two lengths could come later ("בקצרה" / "בהרחבה"); the first version has one.
- Later: a **weekly summary** of a track (A5), built from the units of the week.

## 4. The text

The features need the text of every unit in the database. This is part of H7 (reading the text, from
Sefaria) in [daily-learning-and-reading.md](daily-learning-and-reading.md), with its terms check:

- A table of texts per unit (Hebrew; with or without vowels), with the source, the version and its
  license.
- Only texts whose license allows a paid app are used (decision P1 there: no non-commercial texts).
  This is checked per text before loading it.
- The first collection is **Tanakh** (already in the catalog). Daf Yomi needs the Talmud Bavli catalog
  (H3, H4) and its text, and comes after.

## 5. Architecture

```text
browser ──► backend (Express) ──► database: units, texts, stored summaries and question pools
                 │
                 └── on a miss only ──► Anthropic API (Claude)
```

- A new `aiService` in the backend with two operations: `summarizeUnit(unitId)` and
  `generateQuestions(unitId)`. Each loads the unit's text, calls the model, checks the answer and
  stores it.
- **Model:** Claude Opus 5.5 (`claude-opus-5-5`), the current default. A cheaper model (Sonnet 5.5 or
  Haiku 5.5) is an option for summaries if a sample shows the quality holds; that is a decision for the
  owner (§9), measured, not assumed.
- **Structured output:** the answer must follow a JSON schema (the API's structured outputs), and the
  backend checks it again (every question has 4 options or true/false, one correct answer, a source
  inside the unit). An answer that fails the check is not stored.
- **Refusals and errors:** the model may decline; the request then falls back to another model
  (server-side fallbacks), and a failure shows "לא הצלחנו להכין כרגע, נסו שוב" without storing anything.
- **Versions:** each stored item records the model and the prompt version. A better prompt later
  creates new items; old ones are replaced gradually.
- **Generating ahead:** once the pipeline is proven, the summaries and pools of a whole collection are
  generated at once with the Batch API (half the price, ready within hours), so users almost never
  wait.
- **Limits:** generating costs money, so it gets a per-user daily limit (e.g. 20 generations a day) and a
  global daily cap. Reading stored items has no limit. This is the first real need for rate limiting.

## 6. Data model (new tables, by migration)

| Table           | Holds                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------ |
| `unit_texts`    | `unit_id`, language, text, source, version, license (part of H7)                                             |
| `ai_summaries`  | `unit_id`, summary (JSON), model, prompt version, created at; one current per unit                           |
| `ai_questions`  | `unit_id`, question (JSON: text, options, answer, explanation, source, level), model, prompt version, hidden |
| `quiz_attempts` | owner, track, range, score, total, questions and answers (JSON), created at; private (RLS)                   |
| `ai_reports`    | a user's report on a summary or a question: owner, item, reason; reported items are reviewed                 |

Shared tables (`unit_texts`, `ai_summaries`, `ai_questions`) are read-only to users; only the backend
writes them.

## 7. API (sketch)

| Endpoint                                      | Does                                                             |
| --------------------------------------------- | ---------------------------------------------------------------- |
| `GET /api/catalog/units/:unitId/summary`      | The unit's summary; generated on a miss (waits for it)           |
| `GET /api/tracks/:trackId/days/:date/summary` | The summaries of a day's units                                   |
| `POST /api/tracks/:trackId/quiz`              | Body: range, length, level. Returns the questions (with answers) |
| `POST /api/quiz-attempts`                     | Saves a finished quiz                                            |
| `POST /api/ai-reports`                        | Reports a wrong summary or question                              |

Stored summaries are the same for everyone, so they can be kept by browsers like the catalog
(`sharedCache`).

## 8. Cost (estimates, to be measured on a sample)

Claude Opus 5.5 is $4 per million input tokens and $20 per million output tokens (Batch API: half).
Hebrew text takes more tokens per word than English, so these are rough:

| Work                                  | Per unit (in / out tokens) | One unit | Whole collection                |
| ------------------------------------- | -------------------------- | -------- | ------------------------------- |
| Tanakh chapter: summary + 8 questions | ~3,000 / ~4,000            | ~$0.09   | 929 chapters: ~$85, batch ~$43  |
| Daf of Talmud: summary + 8 questions  | ~6,000 / ~5,000            | ~$0.12   | 2,711 dafim: ~$340, batch ~$170 |

Because everything is generated once and shared, the cost is per collection, not per user: a thousand
users taking quizzes on Tanakh cost about the same as one. A cheaper model, if chosen, divides these
numbers.

## 9. Phases

| Phase | What                                                                              | Depends on                |
| ----- | --------------------------------------------------------------------------------- | ------------------------- |
| A0    | Text source and license check; Tanakh text in `unit_texts`                        | H7 (text part)            |
| A1    | Unit summaries: generated on demand and stored; "סיכום" on Today and on the board | A0, API key on the server |
| A2    | Question pools and the quiz screen for a range; attempts saved                    | A1                        |
| A3    | Batch generation of a whole collection; reports and review; limits                | A2                        |
| A4    | Daf Yomi: Talmud text, summaries and quizzes on a week of Daf Yomi                | H3, H4, A3                |
| A5    | Open questions graded by the model, weekly summary, quizzes in stats              | A2                        |

A1 alone is useful and small; it proves the pipeline (text → model → check → store) before the quiz.

## 10. Open decisions

| #   | Question                                                                                 |
| --- | ---------------------------------------------------------------------------------------- |
| Q1  | Model: Opus 5.5 everywhere, or a cheaper model for summaries after a quality sample?     |
| Q2  | Part of the paid app (H10), free with limits, or both?                                   |
| Q3  | Which text versions (and licenses) for Tanakh, and later for the Talmud?                 |
| Q4  | Quiz default: 10 questions on the last 7 learned days?                                   |
| Q5  | Who reviews reported questions and summaries, and where (a simple admin screen, or SQL)? |
