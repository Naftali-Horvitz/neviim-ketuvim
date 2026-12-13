import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon, type IconName } from './Icon.tsx';

/** Title of a main screen, with its icon. */
export function PageHeader({ title, icon }: { title: string; icon: IconName }) {
  return (
    <header className="page-header">
      <h1 className="page-header__title">{title}</h1>
      <span className="page-header__icon">
        <Icon name={icon} />
      </span>
    </header>
  );
}

type BackHeaderProps = { title: string; subtitle?: string; backTo: string; actions?: ReactNode };

/** Title of an inner screen, with a back link (on the start side, as in RTL). */
export function BackHeader({ title, subtitle, backTo, actions }: BackHeaderProps) {
  return (
    <header className="back-header">
      <Link to={backTo} className="icon-button" aria-label="חזרה">
        <Icon name="chevronStart" size={24} />
      </Link>
      <div className="back-header__text">
        <h1 className="back-header__title">{title}</h1>
        {subtitle && <span className="back-header__subtitle">{subtitle}</span>}
      </div>
      {actions ?? <span className="icon-button icon-button--placeholder" />}
    </header>
  );
}
