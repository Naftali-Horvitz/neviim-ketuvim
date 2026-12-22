import type { Stats } from '@learning-tracker/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { Chips } from '../../components/Controls.tsx';
import { PageHeader } from '../../components/Headers.tsx';
import { ProgressBar, ProgressRing } from '../../components/Progress.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { statsData, tracksData } from '../../lib/api/tabData.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import { countDays, countUnits, percent, unitNouns } from '../../lib/learning.ts';
import { NoTracks } from '../common/NoTracks.tsx';
import { Calendar } from './Calendar.tsx';
import './stats.css';

/** Progress and learning days, over all tracks or one of them. */
export function StatsPage() {
  const token = useToken();
  const list = tracksData(token);
  const tracks = useApiData(list.key, list.load);
  const [trackId, setTrackId] = useState<string | null>(null);
  // The totals and the calendar load together with the list of tracks, not after it.
  return (
    <div className="page">
      <PageHeader title="סטטיסטיקות" icon="stats" />
      {tracks.status === 'error' ? (
        <ErrorState error={tracks.error} onRetry={tracks.reload} />
      ) : tracks.data?.length === 0 ? (
        <NoTracks />
      ) : (
        <>
          {tracks.data && tracks.data.length > 1 && (
            <Chips
              label="בחירת מסלול"
              value={trackId}
              onChange={setTrackId}
              options={[
                { value: null, label: 'כל המסלולים' },
                ...tracks.data.map((t) => ({ value: t.id, label: t.title })),
              ]}
            />
          )}
          <Summary trackId={trackId} />
        </>
      )}
    </div>
  );
}

function Summary({ trackId }: { trackId: string | null }) {
  const token = useToken();
  const { key, load } = statsData(token, trackId);
  const stats = useApiData(key, load);
  return (
    <div className="stats">
      {stats.status === 'error' ? (
        <ErrorState error={stats.error} onRetry={stats.reload} />
      ) : !stats.data ? (
        <LoadingState />
      ) : (
        <Totals stats={stats.data} />
      )}
      <Calendar trackId={trackId} />
    </div>
  );
}

function Totals({ stats: s }: { stats: Stats }) {
  const pct = percent(s.completedCount, s.leafCount);
  return (
    <>
      <div className="page">
        <section className="stats__total">
          <ProgressRing value={pct} text={`${pct}%`} label={`${pct}% הושלמו`} size={96} />
          <span className="stats__total-text">
            <span>התקדמות כוללת</span>
            <span className="stats__total-value">
              {s.completedCount.toLocaleString('he-IL')} מתוך {s.leafCount.toLocaleString('he-IL')}
            </span>
            <span>{unitNouns(s.leafType).plural}</span>
          </span>
        </section>
        <section className="card stats__days">
          <Figure value={s.activeDays} label="ימים עם לימוד" />
          <Figure value={s.completedDays} label="ימים שהושלמו במלואם" tone="done" />
          <Figure value={s.partialDays} label="ימים שהושלמו בחלקם" />
          <Figure
            value={s.skippedDays}
            label="ימים שדולגו"
            tone={s.skippedDays > 0 ? 'skipped' : undefined}
          />
        </section>
        <h2 className="section-title">לפי מסלול</h2>
        <section className="card list">
          {s.tracks.map((t) => (
            <TrackRow key={t.id} track={t} />
          ))}
        </section>
      </div>
    </>
  );
}

function Figure(props: { value: number; label: string; tone?: 'done' | 'skipped' }) {
  return (
    <span className={`figure${props.tone ? ` figure--${props.tone}` : ''}`}>
      <span className="figure__value">{props.value.toLocaleString('he-IL')}</span>
      <span className="figure__label">{props.label}</span>
    </span>
  );
}

function TrackRow({ track }: { track: Stats['tracks'][number] }) {
  const pct = percent(track.completedCount, track.leafCount);
  const late = track.daysBehind > 0;
  return (
    <Link to={`/tracks/${track.id}${late ? '?view=behind' : ''}`} className="row stats__track">
      <span className="stats__track-line">
        <span className="row__title">{track.title}</span>
        <b>{pct}%</b>
      </span>
      <ProgressBar value={pct} label={track.title} />
      <span className="stats__track-line row__subtitle">
        <span>
          {track.completedCount.toLocaleString('he-IL')} מתוך{' '}
          {countUnits(track.leafCount, track.leafType)}
        </span>
        <span className={late ? 'stats__late' : 'stats__on-time'}>
          {late ? `${countDays(track.daysBehind)} להשלמה` : 'בזמן'}
        </span>
      </span>
    </Link>
  );
}
