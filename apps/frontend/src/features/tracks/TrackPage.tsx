import type {
  DaysChange,
  ProgressChange,
  ScheduleDay,
  Track,
  TrackSchedule,
} from '@learning-tracker/shared';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Segmented } from '../../components/Controls.tsx';
import { BackHeader } from '../../components/Headers.tsx';
import { Icon } from '../../components/Icon.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ProgressBar } from '../../components/Progress.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api, ApiError } from '../../lib/api/client.ts';
import { useAction } from '../../lib/api/useAction.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useMarks } from '../../lib/api/useMarks.ts';
import { useToken } from '../../lib/auth/session.ts';
import { formatHebrewDate, hebrewDate } from '../../lib/dates.ts';
import {
  applyToSchedule,
  dayKey,
  isDaysChange,
  isMarking,
  isProgressChange,
  markedDay,
  unitKey,
  withMarkedTotals,
} from '../../lib/marks.ts';
import { countDays, countUnits, percent, portionTitle } from '../../lib/learning.ts';
import { NotFoundPage } from '../common/NotFoundPage.tsx';
import { DayRow } from './DayRow.tsx';
import { describeStudyDays } from './studyDays.ts';
import { SaveError } from './TrackForm.tsx';
import { TrackActions, TrackMenu, type TrackMenuStep } from './TrackMenu.tsx';
import './tracks.css';

const DAYS_BEFORE = 3;
const DAYS_AFTER = 14;
const DAYS_MORE = 30;

/** One track: progress, days to catch up and the daily board. */
export function TrackPage() {
  const token = useToken();
  const id = useParams().trackId!;
  const data = useApiData(`track:${id}`, async () => {
    // Both at once, not one after the other: a track without a schedule answers 400 to the board.
    const [track, schedule] = await Promise.all([
      api.getTrack(token, id),
      api.getSchedule(token, id).catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 400) return null;
        throw err;
      }),
    ]);
    return { track, schedule: track.schedule.kind === 'none' ? null : schedule };
  });
  const [menu, setMenu] = useState<TrackMenuStep | null>(null);

  if (data.error instanceof ApiError && [400, 404].includes(data.error.status ?? 0)) {
    return <NotFoundPage />;
  }
  if (data.status === 'error') return <ErrorState error={data.error} onRetry={data.reload} />;
  if (!data.data) return <LoadingState rows={5} />;
  const { track, schedule } = data.data;
  // What the server answered to a mark: the board and the totals, without loading them again.
  const apply = (change: ProgressChange | DaysChange) =>
    data.update((d) => ({
      track: { ...d.track, completedCount: change.completedCount },
      schedule: d.schedule && applyToSchedule(d.schedule, change),
    }));

  return (
    <div className="page page--narrow">
      <BackHeader
        title={track.title}
        subtitle={schedule ? rangeText(schedule) : undefined}
        backTo="/"
        actions={
          <button
            type="button"
            className="button button--quiet button--small"
            aria-label="אפשרויות מסלול"
            onClick={() => setMenu('menu')}
          >
            <Icon name="settings" size={18} />
            אפשרויות
          </button>
        }
      />
      {(track.schedule.kind === 'custom' || track.schedule.kind === 'fixed_cycle') &&
        track.schedule.studyDays.length < 7 && (
          <p className="hint">לומדים {describeStudyDays(track.schedule.studyDays)}</p>
        )}
      {schedule ? (
        <Board
          key={schedule.startDate}
          schedule={schedule}
          cycle={track.schedule.kind === 'fixed_cycle'}
          reload={data.reload}
          apply={apply}
        />
      ) : (
        <>
          <ProgressTile track={track} />
          <p className="hint">למסלול הזה אין לוח ימים.</p>
        </>
      )}
      <TrackActions track={track} onStep={setMenu} />
      <TrackMenu track={track} step={menu} onStep={setMenu} onChanged={data.reload} />
    </div>
  );
}

function rangeText({ startDate, endDate }: TrackSchedule): string {
  const sameYear = hebrewDate(startDate).year === hebrewDate(endDate).year;
  return `${formatHebrewDate(startDate, { withYear: !sameYear })} – ${formatHebrewDate(endDate, { withYear: true })}`;
}

function ProgressTile({
  track,
}: {
  track: Pick<Track, 'leafCount' | 'leafType' | 'completedCount'>;
}) {
  const pct = percent(track.completedCount, track.leafCount);
  return (
    <div className="card tile">
      <span className="tile__label">התקדמות</span>
      <span className="tile__value">{pct}%</span>
      <ProgressBar value={pct} label="התקדמות במסלול" />
      <span className="tile__label">
        {track.completedCount.toLocaleString('he-IL')} מתוך{' '}
        {countUnits(track.leafCount, track.leafType)}
      </span>
    </div>
  );
}

/**
 * A daily cycle lasts years, so its main bar shows the part being learned now (the tractate, the
 * book or the chapter of today's portion) and the whole cycle is a small line.
 */
function CyclePartTile({ schedule }: { schedule: TrackSchedule }) {
  const day =
    schedule.days.find((d) => d.date >= schedule.today && d.units.length > 0) ??
    schedule.days.findLast((d) => d.units.length > 0);
  const part = day?.units[0]?.parentTitleHe;
  if (!part) return <ProgressTile track={schedule} />;
  const units = schedule.days.flatMap((d) => d.units).filter((u) => u.parentTitleHe === part);
  const done = units.filter((u) => u.completed).length;
  const pct = percent(done, units.length);
  return (
    <div className="card tile">
      <span className="tile__label">{part}</span>
      <span className="tile__value">{pct}%</span>
      <ProgressBar value={pct} label={`התקדמות ב${part}`} />
      <span className="tile__label">
        {done.toLocaleString('he-IL')} מתוך {countUnits(units.length, schedule.leafType)} · כל
        המחזור {percent(schedule.completedCount, schedule.leafCount)}%
      </span>
    </div>
  );
}

function StatusTile({ schedule, onCatchUp }: { schedule: TrackSchedule; onCatchUp: () => void }) {
  if (schedule.daysBehind > 0) {
    return (
      <button type="button" className="tile tile--late" onClick={onCatchUp}>
        <span className="tile__label">
          <Icon name="clock" size={16} /> פיגור
        </span>
        <span className="tile__value">{countDays(schedule.daysBehind)}</span>
        <span className="tile__action">להשלמה ←</span>
      </button>
    );
  }
  return (
    <div className="tile tile--on-time">
      <span className="tile__label">
        <Icon name="check" size={16} /> מצב
      </span>
      <span className="tile__value">
        {schedule.completedCount === schedule.leafCount ? 'הושלם' : 'בזמן'}
      </span>
      <span className="tile__label">אין ימים להשלמה</span>
    </div>
  );
}

/** The daily board: the days around today (more on request), or only the days to catch up. */
type BoardProps = {
  schedule: TrackSchedule;
  /** A daily cycle: the main tile shows the part being learned now. */
  cycle: boolean;
  reload: () => Promise<boolean>;
  apply: (change: ProgressChange | DaysChange) => Promise<void>;
};

const isChange = (answer: unknown): answer is ProgressChange | DaysChange =>
  isProgressChange(answer) || isDaysChange(answer);

function Board({ schedule: loaded, cycle, reload, apply }: BoardProps) {
  const token = useToken();
  /** Marking everything up to a day: waits for the server, nothing else can be marked meanwhile. */
  const markAll = useAction();
  const { marks, failed, mark } = useMarks({ apply, usable: isChange, refresh: reload });
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'behind' ? 'behind' : 'all';
  const setView = (next: 'behind' | 'all') =>
    setParams(next === 'behind' ? { view: 'behind' } : {}, { replace: true });

  const { trackId, today } = loaded;
  // Shown with the marks not saved yet: the days, and the totals in the tiles.
  const schedule = withMarkedTotals(
    loaded,
    loaded.days.map((d) => markedDay(d, trackId, today, marks)),
  );
  const { days } = schedule;
  const [range, setRange] = useState(() => {
    const next = days.findIndex((d) => d.date >= today);
    const anchor = next === -1 ? days.length - 1 : next;
    return {
      from: Math.max(0, anchor - DAYS_BEFORE),
      to: Math.min(days.length, anchor + DAYS_AFTER),
    };
  });
  /** The day chosen with "learned up to here", until it is confirmed. */
  const [through, setThrough] = useState<ScheduleDay | null>(null);
  const missed = days.filter((d) => d.status === 'missed');
  // Joining a cycle from its start can leave years to catch up: the latest days come first.
  const [behindShown, setBehindShown] = useState(DAYS_MORE);
  const firstOpen = days.find((d) => d.units.length > 0 && d.status !== 'done');
  const shown =
    view === 'behind'
      ? missed.slice(Math.max(0, missed.length - behindShown))
      : days.slice(range.from, range.to);
  /** The dates chosen to mark (or unmark) together; null when not choosing. */
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null);
  const selectable = shown.filter((d) => d.units.length > 0);
  const allSelected = selected !== null && selectable.every((d) => selected.has(d.date));
  const toggle = (date: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(date)) next.add(date);
      return next;
    });
  const markSelected = (done: boolean) => {
    if (!selected || selected.size === 0) return;
    const dates = [...selected].sort();
    setSelected(null);
    mark(
      dates.map((date) => dayKey(trackId, date)),
      done,
      () => api.setDays(token, trackId, dates, done),
    );
  };

  return (
    <>
      <section className="tiles">
        {cycle ? <CyclePartTile schedule={schedule} /> : <ProgressTile track={schedule} />}
        <StatusTile schedule={schedule} onCatchUp={() => setView('behind')} />
      </section>
      <Segmented
        label="הימים המוצגים"
        value={view}
        onChange={setView}
        options={[
          { value: 'all', label: 'כל הימים' },
          { value: 'behind', label: `להשלמה (${missed.length})` },
        ]}
      />
      {selected === null ? (
        <button
          type="button"
          className="button button--outline button--small board__select"
          disabled={markAll.busy || selectable.length === 0}
          onClick={() => setSelected(new Set())}
        >
          <Icon name="check" size={18} strokeWidth={2.6} />
          בחירת כמה ימים
        </button>
      ) : (
        <div className="board__selecting">
          <p className="hint">בחרו את הימים, ואז סמנו אותם יחד כנלמדו או בטלו את הסימון.</p>
          <button
            type="button"
            className="button button--quiet button--small"
            onClick={() =>
              setSelected(allSelected ? new Set() : new Set(selectable.map((d) => d.date)))
            }
          >
            {allSelected ? 'ניקוי הבחירה' : 'בחירת כל הימים המוצגים'}
          </button>
        </div>
      )}
      {(failed || markAll.failed) && <SaveError />}
      {view === 'behind' && missed.length > 1 && selected === null && (
        <p className="hint">
          כבר למדתם חלק מהימים? לחצו על היום האחרון שלמדתם ובחרו ״למדתי עד כאן״.
        </p>
      )}
      {view === 'behind' && missed.length > shown.length && (
        <button
          type="button"
          className="button button--quiet button--small"
          onClick={() => setBehindShown(behindShown + DAYS_MORE)}
        >
          ימים קודמים
        </button>
      )}
      {view === 'all' && range.from > 0 && (
        <button
          type="button"
          className="button button--quiet button--small"
          onClick={() => setRange({ ...range, from: Math.max(0, range.from - DAYS_MORE) })}
        >
          ימים קודמים
        </button>
      )}
      {shown.length > 0 ? (
        <ol className="card list">
          {shown.map((day) => (
            <DayRow
              key={day.date}
              day={day}
              isToday={day.date === today}
              saving={isMarking(day, trackId, marks)}
              busy={markAll.busy}
              selected={selected?.has(day.date)}
              onSelect={selected ? () => toggle(day.date) : undefined}
              onDay={(done) =>
                mark(dayKey(trackId, day.date), done, () =>
                  api.setDay(token, trackId, day.date, done),
                )
              }
              onThrough={firstOpen && firstOpen.date < day.date ? () => setThrough(day) : undefined}
              onUnit={(unitId, done) =>
                mark(unitKey(trackId, unitId), done, () =>
                  api.setUnit(token, trackId, unitId, done),
                )
              }
            />
          ))}
        </ol>
      ) : (
        <p className="hint" role="status">
          הכול מעודכן, אין ימים להשלמה. <Link to="/today">ללימוד של היום</Link>
        </p>
      )}
      {view === 'all' && range.to < days.length && (
        <button
          type="button"
          className="button button--quiet button--small"
          onClick={() => setRange({ ...range, to: Math.min(days.length, range.to + DAYS_MORE) })}
        >
          ימים נוספים
        </button>
      )}
      {selected !== null && (
        <div className="action-bar board__bar">
          <span className="selection-summary" role="status">
            <strong>
              {selected.size === 0 ? 'לא נבחרו ימים' : `נבחרו ${countDays(selected.size)}`}
            </strong>
          </span>
          <button
            type="button"
            className="button button--primary button--small"
            disabled={selected.size === 0}
            onClick={() => markSelected(true)}
          >
            סימון כנלמד
          </button>
          <button
            type="button"
            className="button button--outline button--small"
            disabled={selected.size === 0}
            onClick={() => markSelected(false)}
          >
            ביטול סימון
          </button>
          <button
            type="button"
            className="button button--quiet button--small"
            onClick={() => setSelected(null)}
          >
            סיום
          </button>
        </div>
      )}
      <Sheet open={through !== null} onClose={() => setThrough(null)} label="למדתי עד כאן">
        {through && (
          <ThroughConfirm
            days={days}
            leafType={schedule.leafType}
            through={through}
            onCancel={() => setThrough(null)}
            onConfirm={() => {
              setThrough(null);
              void markAll
                .run(() => api.markThrough(token, trackId, through.date))
                .then((ok) => ok && reload());
            }}
          />
        )}
      </Sheet>
    </>
  );
}

type ThroughConfirmProps = {
  days: ScheduleDay[];
  leafType: string | null;
  through: ScheduleDay;
  onCancel: () => void;
  onConfirm: () => void;
};

function ThroughConfirm({ days, leafType, through, onCancel, onConfirm }: ThroughConfirmProps) {
  const open = days
    .filter((d) => d.date <= through.date)
    .reduce((sum, d) => sum + d.units.length - d.completedCount, 0);
  return (
    <>
      <h2 className="sheet__title">למדתם הכול עד כאן?</h2>
      <p className="sheet__text">
        יסומנו כנלמדו {countUnits(open, leafType)}, מתחילת המסלול ועד {portionTitle(through.units)}{' '}
        ({formatHebrewDate(through.date)}).
        <br />
        אין ביטול לכל הסימונים יחד, רק יום אחר יום.
      </p>
      <div className="sheet-actions">
        <button type="button" className="button button--primary" onClick={onConfirm}>
          סימון הכול
        </button>
        <button type="button" className="button button--quiet" onClick={onCancel}>
          ביטול
        </button>
      </div>
    </>
  );
}
