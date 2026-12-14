import { countUnits } from '../../lib/learning.ts';
import { countSelected, selectedType, type Selection } from './selection.ts';

export function TitleField(props: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      שם המסלול
      <input
        className="input"
        required
        maxLength={120}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  );
}

export function SaveError() {
  return (
    <p className="form-error" role="alert">
      השמירה נכשלה. בדקו את החיבור ונסו שוב.
    </p>
  );
}

/** How much was chosen: the number of books and of units. */
export function SelectionSummary({ selection }: { selection: Selection }) {
  const books = selection.size;
  const units = countSelected(selection);
  return (
    <span className="selection-summary" role="status">
      <span className="hint">נבחר</span>
      <b>
        {units === 0
          ? 'עוד לא נבחר'
          : `${books === 1 ? 'ספר אחד' : `${books} ספרים`} · ${countUnits(units, selectedType(selection))}`}
      </b>
    </span>
  );
}
