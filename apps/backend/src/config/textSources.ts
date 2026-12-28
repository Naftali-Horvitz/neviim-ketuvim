/**
 * Which Sefaria text versions the reading screen may show (docs/design/reading-screen.md, section
 * 4). Configuration, not catalog content: the units and their references are in the database.
 */

/**
 * Hebrew versions of each collection (by its catalog key), in order of preference. One request
 * asks for all of them; the first one that exists with an allowed license is shown. The Shulchan
 * Aruch has an edition for each of its parts.
 */
export const TEXT_VERSIONS: Readonly<Record<string, readonly string[]>> = {
  tanakh: ["Tanach with Ta'amei Hamikra"],
  // Vilna has no chapter 4 of Bikkurim: the Kaufmann manuscript (vowelled) fills in.
  mishnah: [
    'Mishnah, ed. Romm, Vilna 1913',
    "Mishnah based on the Kaufmann manuscript, edited by Dan Be'eri",
  ],
  bavli: ['Wikisource Talmud Bavli'],
  'shulchan-arukh': [
    'Maginei Eretz: Shulchan Aruch Orach Chaim, Lemberg, 1893',
    'Ashlei Ravrevei: Shulchan Aruch Yoreh Deah, Lemberg, 1888',
    'Apei Ravrevei: Shulchan Aruch Even HaEzer, Lemberg, 1886',
    'Shulhan Arukh, Hoshen ha-Mishpat, Lemberg, 1898',
  ],
  // Wikisource lacks a few chapters (נערה בתולה ג׳); Mechon Mamre fills in, under several names.
  'mishneh-torah': [
    'Wikisource Mishneh Torah',
    'Mechon Mamre',
    'Mechon Mamre Mishneh Torah',
    'Mechon-mamre Mishneh Torah',
    'Mishneh Torah',
  ],
};

/** The collections that have text (catalog keys). */
export const TEXT_COLLECTIONS = Object.keys(TEXT_VERSIONS);

/**
 * Licenses that allow showing a text in an app that charges a fee (decision P1): public domain,
 * CC0, CC-BY and CC-BY-SA, with or without a version number. Anything else, including "unknown",
 * an empty license and CC-BY-NC, is refused.
 */
export function isAllowedLicense(license: unknown): boolean {
  if (typeof license !== 'string') return false;
  const value = license.trim().toLowerCase().replace(/\s+/g, ' ');
  return (
    value === 'public domain' ||
    value === 'pd' ||
    value === 'cc0' ||
    /^cc[- ]by(-sa)?( \d(\.\d)?)?$/.test(value)
  );
}
