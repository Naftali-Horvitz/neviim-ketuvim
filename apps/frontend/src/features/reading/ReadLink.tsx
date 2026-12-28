import type { ContentUnit } from '@learning-tracker/shared';
import { Link, useLocation } from 'react-router';
import { Icon } from '../../components/Icon.tsx';
import { readingPath, type ReaderState } from './paths.ts';
import './reading.css';

/** The book icon that opens a unit in reading mode (signed-in users only, decision R-4). */
export function ReadLink({ unit }: { unit: ContentUnit }) {
  const { pathname } = useLocation();
  return (
    <Link
      to={readingPath(unit.id)}
      state={{ back: pathname } satisfies ReaderState}
      className="icon-button read-button"
      aria-label={`לימוד: ${unit.titleHe}`}
    >
      <Icon name="bookOpen" />
    </Link>
  );
}
