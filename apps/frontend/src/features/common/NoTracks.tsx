import { Link } from 'react-router';
import { Icon } from '../../components/Icon.tsx';
import { EmptyState } from '../../components/States.tsx';

/** Shown on every screen that needs a track, until the user creates one. */
export function NoTracks() {
  return (
    <EmptyState
      title="עדיין אין מסלול אישי"
      text="בחרו ספר מהקטלוג או התחילו מתבנית מוכנה"
      action={
        <Link to="/tracks/new" className="button button--primary">
          <Icon name="plus" size={20} strokeWidth={2.6} />
          בחירת מסלול
        </Link>
      }
    />
  );
}
