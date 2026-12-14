import type { ReactNode } from 'react';

type OptionCardProps = {
  name: string;
  checked: boolean;
  onSelect: () => void;
  title: string;
  text: string;
  /** Controls shown only while the option is selected. */
  children?: ReactNode;
};

/** A large radio button with an explanation. */
export function OptionCard({ name, checked, onSelect, title, text, children }: OptionCardProps) {
  return (
    <div className={checked ? 'option option--checked' : 'option'}>
      <label className="option__label">
        <input type="radio" name={name} checked={checked} onChange={onSelect} />
        <span>
          <span className="option__title">{title}</span>
          <span className="option__text">{text}</span>
        </span>
      </label>
      {checked && children}
    </div>
  );
}
