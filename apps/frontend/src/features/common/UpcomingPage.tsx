import { PageHeader } from '../../components/Headers.tsx';
import type { IconName } from '../../components/Icon.tsx';
import { EmptyState } from '../../components/States.tsx';

/** Placeholder for a main screen that is built in the next phase (G8). */
export function UpcomingPage({ title, icon }: { title: string; icon: IconName }) {
  return (
    <>
      <PageHeader title={title} icon={icon} />
      <EmptyState title="המסך הזה בבנייה" text="הוא יתווסף בשלב הבא." />
    </>
  );
}
