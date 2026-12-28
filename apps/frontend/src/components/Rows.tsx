import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from './Icon.tsx';

const TILE_TONES = ['blue', 'green', 'orange'] as const;

/** The colored book icon of catalog rows; `index` picks the color. */
export function BookTile({ index = 0 }: { index?: number }) {
  return (
    <span className={`book-tile book-tile--${TILE_TONES[index % TILE_TONES.length]}`}>
      <Icon name="book" />
    </span>
  );
}

type RowLinkProps = {
  to: string;
  /** Passed to the screen it opens (e.g. where to go back to). */
  state?: unknown;
  lead: ReactNode;
  title: string;
  subtitle?: string;
};

/** A row of a card list that leads to another screen. */
export function RowLink({ to, state, lead, title, subtitle }: RowLinkProps) {
  return (
    <Link to={to} state={state} className="row">
      {lead}
      <span className="row__text">
        <span className="row__title">{title}</span>
        {subtitle && <span className="row__subtitle">{subtitle}</span>}
      </span>
      <span className="row__arrow">
        <Icon name="chevronEnd" size={20} />
      </span>
    </Link>
  );
}
