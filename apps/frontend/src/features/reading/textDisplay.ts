/** How the reading screen shows a text (docs/design/reading-screen.md, section 3.1). */

/** What of the vowels is shown: everything, vowels without cantillation marks, or letters only. */
export type VowelMode = 'full' | 'nikkud' | 'none';

/** Text sizes of the reader, in pixels (the menu offers four steps). */
export const TEXT_SIZES = [18, 20, 23, 26] as const;
export const DEFAULT_TEXT_SIZE = 1;

// Cantillation marks (te'amim) and the meteg, which sits with them.
const TEAMIM = /[\u0591-\u05AF\u05BD]/g;
// Vowels (nikkud), dagesh, shin and sin dots, rafe. The maqaf (U+05BE), paseq (U+05C0) and sof pasuq
// (U+05C3) are punctuation and stay.
const NIKKUD = /[\u05B0-\u05BC\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/g;

/** The text as the user chose to see it. The text itself is not changed: only its display. */
export function showVowels(text: string, mode: VowelMode): string {
  if (mode === 'full') return text;
  const withoutTeamim = text.replace(TEAMIM, '');
  return mode === 'nikkud' ? withoutTeamim : withoutTeamim.replace(NIKKUD, '');
}

/** Which marks the texts have, so the menu offers only the choices that change something. */
export function marksOf(texts: string[]): { nikkud: boolean; teamim: boolean } {
  return {
    nikkud: texts.some((t) => /[\u05B0-\u05BC]/.test(t)),
    teamim: texts.some((t) => /[\u0591-\u05AF]/.test(t)),
  };
}

/** A license as the source line shows it, with a link when it has one. */
export function licenseLabel(license: string): { text: string; url: string | null } {
  const value = license.trim().toLowerCase();
  if (value === 'public domain' || value === 'pd') return { text: 'נחלת הכלל', url: null };
  if (value.startsWith('cc')) {
    return { text: license.trim(), url: 'https://creativecommons.org/licenses/' };
  }
  return { text: license.trim(), url: null };
}
