import type { TextPassage } from '@learning-tracker/shared';
import { usePreferences } from '../../lib/preferences/preferences.ts';
import { licenseLabel, showVowels, TEXT_SIZES } from './textDisplay.ts';

type PassageTextProps = {
  passage: TextPassage;
  /** Units to highlight (the chosen mishnah, the units of the day). */
  focusUnitId?: number | null;
};

/**
 * The text of one passage: its title, its paragraphs (each with its letter, when it has one), and
 * the source line. Shown as plain text, never as HTML.
 */
export function PassageText({ passage, focusUnitId = null }: PassageTextProps) {
  const { textSize, vowels } = usePreferences().preferences;
  const license = licenseLabel(passage.version.license);
  return (
    <>
      <h2 className="reader__title">{passage.titleHe}</h2>
      <div
        className="reader__text"
        lang="he"
        style={{ fontSize: `${TEXT_SIZES[textSize] ?? TEXT_SIZES[1]}px` }}
      >
        {passage.segments.map((segment, i) =>
          segment.text === '' ? null : (
            <p
              key={i}
              className={
                segment.unitId !== null && segment.unitId === focusUnitId
                  ? 'reader__segment reader__segment--focus'
                  : 'reader__segment'
              }
              data-unit={segment.unitId ?? undefined}
            >
              {segment.labelHe && <span className="reader__label">{segment.labelHe}</span>}
              {showVowels(segment.text, vowels)}
            </p>
          ),
        )}
      </div>
      <p className="reader__source">
        מקור:{' '}
        <a href={passage.sefariaUrl} target="_blank" rel="noreferrer">
          ספריא
        </a>
        {' · '}
        {passage.version.sourceUrl ? (
          <a href={passage.version.sourceUrl} target="_blank" rel="noreferrer" dir="ltr">
            {passage.version.title}
          </a>
        ) : (
          <span dir="ltr">{passage.version.title}</span>
        )}
        {' · '}
        {license.url ? (
          <a href={license.url} target="_blank" rel="noreferrer" dir="ltr">
            {license.text}
          </a>
        ) : (
          license.text
        )}
      </p>
    </>
  );
}
