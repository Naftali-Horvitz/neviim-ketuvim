import { Icon } from './Icon.tsx';

type CheckButtonProps = {
  checked: boolean;
  /** What is marked, e.g. `שמואל א ט״ו–י״ז`. */
  label: string;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Shown already, not saved yet. */
  saving?: boolean;
  tone?: 'default' | 'late' | 'now';
};

/** A round button that marks something as learned. */
export function CheckButton({
  checked,
  label,
  onChange,
  disabled,
  saving,
  tone,
}: CheckButtonProps) {
  return (
    <button
      type="button"
      className={`check check--${tone ?? 'default'}`}
      role="checkbox"
      aria-checked={checked}
      aria-busy={saving || undefined}
      aria-label={`נלמד: ${label}`}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="check__mark">
        {checked && <Icon name="check" size={19} strokeWidth={3} />}
      </span>
    </button>
  );
}
