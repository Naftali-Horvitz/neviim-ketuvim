import type { Today, TodayTrack } from '@learning-tracker/shared';
import { Link } from 'react-router';
import { BooksArt } from '../../components/BooksArt.tsx';
import { CatchUpCard } from '../../components/CatchUpCard.tsx';
import { Icon } from '../../components/Icon.tsx';
import { ProgressBar, ProgressRing } from '../../components/Progress.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { todayData } from '../../lib/api/tabData.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import { countDays, countUnits, percent, portionTitle } from '../../lib/learning.ts';
import { NoTracks } from '../common/NoTracks.tsx';
import { behind, dueToday, type DueTrack } from '../today/todayTracks.ts';
import './home.css';

/** Overview: what is left for today, days to catch up and all tracks. */
export function HomePage() {
  const token = useToken();
  const { key, load } = todayData(token);
  const today = useApiData(key, load);
  return (
    <div className="page">
      <header className="home__bar brand">
        <span className="brand__logo">
          <Icon name="today" size={26} />
        </span>
        <span className="brand__name">מעקב לימודי</span>
      </header>
      {today.status === 'error' ? (
        <ErrorState error={today.error} onRetry={today.reload} />
      ) : !today.data ? (
        <LoadingState />
      ) : today.data.tracks.length === 0 ? (
        <NoTracks />
      ) : (
        <Overview today={today.data} />
      )}
    </div>
  );
}

function dailyTitle(due: DueTrack[], remaining: DueTrack[]): string {
  if (due.length === 0) return 'אין לימוד להיום';
  if (remaining.length === 0) return 'סיימת את הלימוד להיום!';
  return remaining.length === 1
    ? 'נשאר מסלול אחד להיום'
    : `נשארו ${remaining.length} מסלולים להיום`;
}

function Overview({ today }: { today: Today }) {
  const { due, remaining } = dueToday(today);
  const [latest, ...others] = behind(today);
  const done = due.length - remaining.length;
  return (
    <>
      <div className="home__hero">
        <BooksArt width={230} />
        <h1 className="home__title">
          לומדים כל יום.
          <br />
          רואים את ההתקדמות.
        </h1>
      </div>
      <Link to="/today" className="daily-card">
        <span className="daily-card__text">
          <span className="daily-card__title">{dailyTitle(due, remaining)}</span>
          {remaining[0] && <span>{portionTitle(remaining[0].day.units)}</span>}
        </span>
        {due.length > 0 && (
          <ProgressRing
            value={(done / due.length) * 100}
            text={`${done}/${due.length}`}
            label={`הושלמו ${done} מתוך ${due.length} מסלולים`}
            tone="on-dark"
          />
        )}
      </Link>
      {latest && (
        <CatchUpCard
          title={`פיגור של ${countDays(latest.daysBehind)}`}
          text={`במסלול ״${latest.title}״${others.length > 0 ? ` (ועוד ${others.length})` : ''}`}
          to={`/tracks/${latest.id}?view=behind`}
        />
      )}
      <div className="home__tracks-bar">
        <h2 className="home__tracks-title">המסלולים שלי</h2>
        <Link to="/tracks/new" className="home__new">
          <Icon name="plus" size={18} strokeWidth={2.6} />
          מסלול חדש
        </Link>
      </div>
      <ul className="home__tracks">
        {today.tracks.map((track) => (
          <li key={track.id}>
            <TrackCard track={track} />
          </li>
        ))}
      </ul>
    </>
  );
}

const STATUS_NOTE = {
  notStarted: ' · עוד לא התחיל',
  ended: ' · הסתיים',
  active: '',
  unscheduled: '',
};

function TrackCard({ track }: { track: TodayTrack }) {
  const pct = percent(track.completedCount, track.leafCount);
  return (
    <Link to={`/tracks/${track.id}`} className="card track-card">
      <ProgressRing value={pct} text={`${pct}%`} label={`${pct}% הושלמו`} size={48} />
      <span className="track-card__text">
        <span className="row__title">{track.title}</span>
        <span className="row__subtitle">
          {track.completedCount.toLocaleString('he-IL')} מתוך{' '}
          {countUnits(track.leafCount, track.leafType)}
          {STATUS_NOTE[track.status]}
        </span>
        <ProgressBar value={pct} label={track.title} />
      </span>
      <span className="row__arrow">
        <Icon name="chevronEnd" size={20} />
      </span>
    </Link>
  );
}
