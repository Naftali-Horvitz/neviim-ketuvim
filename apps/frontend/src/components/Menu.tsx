import { Icon, type IconName } from './Icon.tsx';

type MenuItemProps = {
  icon: IconName;
  title: string;
  text?: string;
  danger?: boolean;
  onClick: () => void;
};

/** A row of a menu inside a sheet. */
export function MenuItem({ icon, title, text, danger, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      className={danger ? 'menu__item menu__item--danger' : 'menu__item'}
      onClick={onClick}
    >
      <span className="menu__icon">
        <Icon name={icon} size={20} />
      </span>
      <span className="row__text">
        <span className="row__title">{title}</span>
        {text && <span className="row__subtitle">{text}</span>}
      </span>
    </button>
  );
}
