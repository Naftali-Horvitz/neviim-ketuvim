import type { ReactNode } from 'react';
import { Link, useOutletContext } from 'react-router';
import { Icon } from '../../components/Icon.tsx';
import { useSession } from '../../lib/auth/session.ts';

/** What the public layout offers to its screens. */
export type PublicOutlet = { openSignIn: () => void };

/** Starts a track from a catalog unit; visitors are asked to sign in first. */
export function NewTrackLink({ unitId, children }: { unitId: number; children: ReactNode }) {
  const { token } = useSession();
  const outlet = useOutletContext<PublicOutlet | undefined>();
  const content = (
    <>
      <Icon name="plus" size={20} strokeWidth={2.6} />
      {children}
    </>
  );
  const className = 'button button--primary new-track-link';
  return token ? (
    <Link to={`/tracks/new/build?unit=${unitId}`} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" className={className} onClick={outlet?.openSignIn}>
      {content}
    </button>
  );
}
