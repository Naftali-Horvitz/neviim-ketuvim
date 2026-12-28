import type { TextPassage } from '@learning-tracker/shared';
import { Segmented } from '../../components/Controls.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { usePreferences } from '../../lib/preferences/preferences.ts';
import { marksOf, type VowelMode } from './textDisplay.ts';

type ReaderMenuProps = {
  open: boolean;
  onClose: () => void;
  /** The passages loaded, to know which vowel choices change something. */
  passages: TextPassage[];
  /** The passage in view, at sefaria.org. */
  sefariaUrl: string;
};

const SIZES = [
  { value: '0', label: 'קטן' },
  { value: '1', label: 'רגיל' },
  { value: '2', label: 'גדול' },
  { value: '3', label: 'ענק' },
];

/** The reader's options: text size, vowels (only when the text has them), and Sefaria. */
export function ReaderMenu({ open, onClose, passages, sefariaUrl }: ReaderMenuProps) {
  const { preferences, update } = usePreferences();
  const marks = marksOf(passages.flatMap((p) => p.segments.map((s) => s.text)));
  const vowelOptions: { value: VowelMode; label: string }[] = [
    { value: 'full', label: marks.teamim ? 'עם טעמים' : 'מלא' },
    ...(marks.teamim ? [{ value: 'nikkud' as const, label: 'ניקוד' }] : []),
    { value: 'none', label: 'ללא ניקוד' },
  ];
  return (
    <Sheet open={open} onClose={onClose} label="אפשרויות קריאה">
      <h2 className="sheet__title">אפשרויות קריאה</h2>
      <div className="reader-menu__field">
        <span className="reader-menu__label">גודל הטקסט</span>
        <Segmented
          label="גודל הטקסט"
          value={String(preferences.textSize)}
          onChange={(value) => update({ textSize: Number(value) })}
          options={SIZES}
        />
      </div>
      {marks.nikkud && (
        <div className="reader-menu__field">
          <span className="reader-menu__label">ניקוד</span>
          <Segmented
            label="ניקוד"
            value={preferences.vowels === 'nikkud' && !marks.teamim ? 'full' : preferences.vowels}
            onChange={(value) => update({ vowels: value })}
            options={vowelOptions}
          />
        </div>
      )}
      <a className="button button--outline" href={sefariaUrl} target="_blank" rel="noreferrer">
        פתיחה בספריא
      </a>
    </Sheet>
  );
}
