import { BOOK_TITLE_MAX, BOOK_UNITS_MAX } from './bookUnits.ts';

export function BookTitleField(props: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      שם הספר
      <input
        className="input"
        required
        maxLength={BOOK_TITLE_MAX}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  );
}

type UnitCountFieldProps = {
  /** Plural noun of the units, e.g. `פרקים`. */
  noun: string;
  /** NaN while the field is empty. */
  value: number;
  onChange: (value: number) => void;
};

export function UnitCountField({ noun, value, onChange }: UnitCountFieldProps) {
  return (
    <label className="field">
      כמה {noun}?
      <input
        className="input"
        type="number"
        inputMode="numeric"
        required
        min={1}
        max={BOOK_UNITS_MAX}
        value={Number.isNaN(value) ? '' : value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  );
}
