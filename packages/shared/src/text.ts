/** The text of the reading screen (docs/design/reading-screen.md), fetched from Sefaria on demand. */

/** One paragraph of a passage: a mishnah, a se'if, a verse, or a paragraph of an amud. */
export type TextSegment = {
  /** The unit this paragraph is (a mishnah, a se'if), or null when it is not a unit (an amud's paragraph). */
  unitId: number | null;
  /** Its letter in the passage (א׳, ב׳), or null. */
  labelHe: string | null;
  /** Plain text, without HTML. May be empty. */
  text: string;
};

/** The edition a passage was taken from, shown with its license under the text. */
export type TextVersion = {
  title: string;
  /** As Sefaria gives it: `Public Domain`, `CC-BY-SA`, … (only allowed licenses are served). */
  license: string;
  /** Where the edition comes from, when known. */
  sourceUrl: string | null;
};

/**
 * One passage: a text section of Sefaria (a Tanakh chapter, an amud, a Mishnah chapter, a siman, a
 * Mishneh Torah chapter).
 */
export type TextPassage = {
  unitId: number;
  titleHe: string;
  /** The same place at sefaria.org. */
  sefariaUrl: string;
  segments: TextSegment[];
  version: TextVersion;
  /** The neighbouring passages of the collection, for reading on. */
  prevUnitId: number | null;
  nextUnitId: number | null;
};

/** `GET /api/catalog/units/:unitId/text`. */
export type UnitText = {
  passages: TextPassage[];
  /** The unit asked for, when it is a segment of the passage (a mishnah of its chapter). */
  focusUnitId: number | null;
};
