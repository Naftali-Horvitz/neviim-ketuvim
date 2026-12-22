import type { ProgressChange, Today } from '@learning-tracker/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { CatchUpCard } from '../../components/CatchUpCard.tsx';
import { CheckButton } from '../../components/CheckButton.tsx';
import { PageHeader } from '../../components/Headers.tsx';
import { Icon } from '../../components/Icon.tsx';
import { ProgressBar } from '../../components/Progress.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { EmptyState, ErrorState, LoadingState } from '../../components/States.tsx';
import { api } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useMarks } from '../../lib/api/useMarks.ts';
import { useToken } from '../../lib/auth/session.ts';
import { addDays, hebrewDate } from '../../lib/dates.ts';
import { countDays, countUnits, portionTitle } from '../../lib/learning.ts';
import { applyToToday, dayKey, isMarking, isProgressChange, markedDay } from '../../lib/marks.ts';
import { useFormatDate } from '../../lib/preferences/preferences.ts';
import { NoTracks } from '../common/NoTracks.tsx';
import { SaveError } from '../tracks/TrackForm.tsx';
import './today.css';
import { behind, dueToday, type DueTrack } from './todayTracks.ts';

/** The work screen: today's portion of every track, marked directly from the list. */
export function TodayPage() {
  const token = useToken();
  const today = useApiData('today', () => api.getToday(token));
  return (
    <div className="page page--narrow">
      <PageHeader title="היום" icon="today" />
      {today.status === 'error' ? (
        <ErrorState error={today.error} onRetry={today.reload} />
      ) : !today.data ? (
        <LoadingState />
      ) : today.data.tracks.length === 0 ? (
        <NoTracks />
      ) : (
        <Work today={today.data} reload={today.reload} update={today.update} />
      )}
    </div>
  );
}

type WorkProps = {
  today: Today;
  reload: () => Promise<boolean>;
  update: (change: (today: Today) => Today) => Promise<void>;
};

function Work({ today: loaded, reload, update }: WorkProps) {
  const token = useToken();
  const formatDate = useFormatDate();
  const { marks, failed, mark } = useMarks<ProgressChange>({
    apply: (change) => update((t) => applyToToday(t, change)),
    usable: isProgressChange,
    refresh: reload,
  });
  /** What was just completed and how many tracks are left, for the "well done" sheet. */
  const [finished, setFinished] = useState<{ portion: string; left: number } | null>(null);
  // Shown with the marks not saved yet.
  const today: Today = {
    ...loaded,
    tracks: loaded.tracks.map((t) =>
      t.day ? { ...t, day: markedDay(t.day, t.id, loaded.date, marks) } : t,
    ),
  };
  const { due, remaining } = dueToday(today);
  const done = due.length - remaining.length;
  const next = remaining[0];

  const setDone = (track: DueTrack, completed: boolean) => {
    const { date } = track.day;
    mark(dayKey(track.id, date), completed, () => api.setDay(token, track.id, date, completed));
    if (completed) {
      setFinished({ portion: portionTitle(track.day.units), left: remaining.length - 1 });
    }
  };

  return (
    <>
      <section className="today-summary">
        <span className="today-summary__row">
          <h2 className="today-summary__title">הלימוד היומי שלך</h2>
          <span>
            {hebrewDate(today.date).weekday} · {formatDate(today.date)}
          </span>
        </span>
        {due.length > 0 && (
          <>
            <ProgressBar value={(done / due.length) * 100} label="הלימוד היומי" />
            <span>
              הושלמו {done} מתוך {due.length === 1 ? 'מסלול אחד' : `${due.length} מסלולים`}
            </span>
          </>
        )}
      </section>

      {failed && <SaveError />}

      {next && (
        <section className="card next-up">
          <span className="next-up__track">הבא בתור · {next.title}</span>
          <span className="next-up__portion">{portionTitle(next.day.units)}</span>
          <span className="next-up__track">{amount(next)}</span>
          <button
            type="button"
            className="button button--primary button--block"
            onClick={() => setDone(next, true)}
          >
            <Icon name="check" size={20} strokeWidth={2.8} />
            סימון כהושלם
          </button>
        </section>
      )}

      {due.length > 0 ? (
        <>
          <h2 className="section-title">המסלולים של היום ({due.length})</h2>
          <ul className="tasks">
            {due.map((track) => (
              <Task
                key={track.id}
                track={track}
                isNext={track === next}
                saving={isMarking(track.day, track.id, marks)}
                onChange={(value) => setDone(track, value)}
              />
            ))}
          </ul>
        </>
      ) : (
        <EmptyState title="אין לימוד להיום" text="אפשר להתקדם לימים הבאים מתוך לוח המסלול." />
      )}

      {behind(today).map((track) => (
        <CatchUpCard
          key={track.id}
          title={`${countDays(track.daysBehind)} להשלמה`}
          text={`במסלול ״${track.title}״`}
          to={`/tracks/${track.id}?view=behind`}
        />
      ))}

      <Tomorrow today={today} />

      <Sheet open={finished !== null} onClose={() => setFinished(null)} label="כל הכבוד">
        <span className="success-mark">
          <Icon name="check" size={46} strokeWidth={3} />
        </span>
        <h2 className="sheet__title">כל הכבוד!</h2>
        <p className="sheet__text">
          סיימת את {finished?.portion}
          {finished?.left === 0 && (
            <>
              <br />
              וגם את כל הלימוד להיום.
            </>
          )}
        </p>
        {finished !== null && finished.left > 0 && (
          <button type="button" className="button button--navy" onClick={() => setFinished(null)}>
            המשך למסלול הבא
            <Icon name="chevronEnd" size={18} strokeWidth={2.6} />
          </button>
        )}
        <Link to="/" className="button button--outline">
          <Icon name="home" size={20} />
          חזרה למסך הבית
        </Link>
      </Sheet>
    </>
  );
}

type TaskProps = {
  track: DueTrack;
  isNext: boolean;
  /** The mark is not saved yet. */
  saving: boolean;
  onChange: (done: boolean) => void;
};

function Task({ track, isNext, saving, onChange }: TaskProps) {
  const portion = portionTitle(track.day.units);
  const done = track.day.status === 'done';
  return (
    <li className={`task${done ? ' task--done' : isNext ? ' task--now' : ''}`}>
      <CheckButton
        checked={done}
        label={`${track.title}, ${portion}`}
        tone="now"
        saving={saving}
        onChange={onChange}
      />
      <Link to={`/tracks/${track.id}`} className="task__text">
        <span className="row__subtitle">{track.title}</span>
        <span className="task__portion">{portion}</span>
        <span className="row__subtitle">{amount(track)}</span>
      </Link>
      {done && <span className="task__tag">הושלם</span>}
    </li>
  );
}

function amount({ day, leafType }: DueTrack): string {
  const partly = day.completedCount > 0 && day.status !== 'done';
  return countUnits(day.units.length, leafType) + (partly ? ` · נלמדו ${day.completedCount}` : '');
}

/** One line with tomorrow's portions. An extra: hidden while loading or when it fails. */
function Tomorrow({ today }: { today: Today }) {
  const token = useToken();
  const date = addDays(today.date, 1);
  const ids = today.tracks
    .filter((t) => t.status === 'active' || t.status === 'notStarted')
    .map((t) => t.id);
  const schedules = useApiData(ids.length ? `tomorrow:${date}:${ids.join()}` : null, () =>
    Promise.all(ids.map((id) => api.getSchedule(token, id, { from: date, to: date }))),
  );
  const portions = (schedules.data ?? [])
    .flatMap((s) => s.days)
    .filter((d) => d.units.length > 0 && d.status !== 'done')
    .map((d) => portionTitle(d.units));
  if (portions.length === 0) return null;
  return <p className="hint tomorrow">מחר: {portions.join(' · ')}</p>;
}
