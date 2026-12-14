import { Icon } from './Icon.tsx';

type SearchFieldProps = { value: string; onChange: (value: string) => void; label?: string };

export function SearchField({ value, onChange, label = 'חיפוש ספר' }: SearchFieldProps) {
  return (
    <label className="search">
      <Icon name="search" size={20} />
      <input
        className="search__input"
        type="search"
        aria-label={label}
        placeholder={`${label}…`}
        maxLength={50}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

type ChoiceProps<T> = {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/** A row of filter chips; one is always selected. */
export function Chips<T extends string | number | null>(props: ChoiceProps<T>) {
  return <Choice {...props} className="chips" optionClassName="chip" />;
}

/** A segmented control with a few options. */
export function Segmented<T extends string>(props: ChoiceProps<T>) {
  return <Choice {...props} className="segmented" optionClassName="segmented__option" />;
}

function Choice<T extends string | number | null>({
  label,
  options,
  value,
  onChange,
  className,
  optionClassName,
}: ChoiceProps<T> & { className: string; optionClassName: string }) {
  return (
    <div className={className} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          className={optionClassName}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
