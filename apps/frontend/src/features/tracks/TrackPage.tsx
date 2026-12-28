import type {
  DaysChange,
  ProgressChange,
  ScheduleDay,
  Track,
  TrackSchedule,
} from '@learning-tracker/shared';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Segmented } from '../../components/Controls.tsx';
import { BackHeader } from '../../components/Headers.tsx';
import { Icon } from '../../components/Icon.tsx';
import { Sheet } from '../../components/Sheet.tsx';
import { ProgressBar } from '../../components/Progress.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api, ApiError } from '../../lib/api/client.ts';
import { tracksData } from '../../lib/api/tabData.ts';
import { useAction } from '../../lib/api/useAction.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useMarks } from '../../lib/api/useMarks.ts';
import { useToken } from '../../lib/auth/session.ts';
import { daysBetween, formatHebrewDate, hebrewDate, todayIso } from '../../lib/dates.ts';
import { useFormatDate } from '../../lib/preferences/preferences.ts';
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
import { TrackMenu, type TrackMenuStep } from './TrackMenu.tsx';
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
    <div className={schedule ? 'page page--narrow page--fill' : 'page page--narrow'}>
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
      {track.schedule.kind === 'fixed_cycle' && track.templateKey && (
        <NextCycleOffer
          title={track.title}
          templateKey={track.templateKey}
          endDate={track.schedule.endDate}
        />
      )}
      <TrackMenu track={track} step={menu} onStep={setMenu} onChanged={data.reload} />
    </div>
  );
}

/** How long before the end of a cycle the next one is offered. */
const NEXT_CYCLE_DAYS = 30;

/**
 * Near the end of a daily cycle (its last month), or after it: joining the next cycle, from its
 * start. Not offered when the user already has a track of that cycle that starts later.
 */
function NextCycleOffer(props: { title: string; templateKey: string; endDate: string }) {
  const token = useToken();
  const navigate = useNavigate();
  const formatDate = useFormatDate();
  const join = useAction();
  const today = todayIso();
  const near = daysBetween(today, props.endDate) < NEXT_CYCLE_DAYS;
  const tracksQuery = tracksData(token);
  const tracks = useApiData(near ? tracksQuery.key : null, tracksQuery.load);
  if (!near || !tracks.data) return null;
  const joined = tracks.data.some(
    (t) =>
      t.templateKey === props.templateKey &&
      t.schedule.kind === 'fixed_cycle' &&
      t.schedule.startDate > props.endDate,
  );
  if (joined) return null;
  const ended = props.endDate < today;
  const submit = async () => {
    let id = '';
    const ok = await join.run(async () => {
      // After the end, the current cycle is already the next one.
      const schedule = { kind: 'fixed_cycle', join: ended ? 'start' : 'next' } as const;
      ({ id } = await api.createTrack(token, {
        title: props.title,
        templateKey: props.templateKey,
        schedule,
      }));
    });
    if (ok) void navigate(`/tracks/${id}`);
  };
  return (
    <div className="card next-cycle" role="status">
      <Icon name="refresh" />
      <span className="next-cycle__text">
        {ended
          ? 'המחזור הסתיים. ממשיכים יחד עם כולם במחזור הבא?'
          : `המחזור מסתיים ב־${formatDate(props.endDate)}. להצטרף כבר עכשיו למחזור הבא?`}
      </span>
      {join.failed && <SaveError />}
      <button
        type="button"
        className="button button--primary button--small"
        disabled={join.busy}
        onClick={() => void submit()}
      >
        {join.busy ? 'מצטרפים…' : 'הצטרפות למחזור הבא'}
      </button>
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
 * A daily cycle lasts years, so its main bar shows the book being learned now (the tractate or
 * the book of today's portion, `bookTitleHe`) and the whole cycle is a small line.
 */
function CyclePartTile({ schedule }: { schedule: TrackSchedule }) {
  const day =
    schedule.days.find((d) => d.date >= schedule.today && d.units.length > 0) ??
    schedule.days.findLast((d) => d.units.length > 0);
  const first = day?.units[0];
  const part = first?.bookTitleHe ?? first?.parentTitleHe;
  if (!part) return <ProgressTile track={schedule} />;
  const units = schedule.days
    .flatMap((d) => d.units)
    .filter((u) => (u.bookTitleHe ?? u.parentTitleHe) === part);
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
/** The most days the server marks in one request (`PUT …/days`). */
const DAYS_PER_REQUEST = 1000;

/** Marks (or unmarks) any number of days: a long range is sent in parts, one after another. */
async function setManyDays(
  token: string,
  trackId: string,
  dates: string[],
  done: boolean,
): Promise<DaysChange> {
  let answer: DaysChange | null = null;
  const changed: ScheduleDay[] = [];
  for (let i = 0; i < dates.length; i += DAYS_PER_REQUEST) {
    answer = await api.setDays(token, trackId, dates.slice(i, i + DAYS_PER_REQUEST), done);
    changed.push(...answer.days);
  }
  return { ...answer!, days: changed };
}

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
  /** Choosing a range (tap the first day, then the last) or single days. */
  const [pickMode, setPickMode] = useState<'range' | 'single'>('range');
  /** The first day of a range, until its last day is chosen. */
  const [anchor, setAnchor] = useState<string | null>(null);
  const selectable = shown.filter((d) => d.units.length > 0);
  const allSelected = selected !== null && selectable.every((d) => selected.has(d.date));
  const startSelecting = () => {
    setSelected(new Set());
    setAnchor(null);
  };
  const pick = (date: string) => {
    const next = new Set(selected);
    if (pickMode === 'single') {
      if (!next.delete(date)) next.add(date);
    } else if (anchor === null) {
      next.add(date);
      setAnchor(date);
    } else {
      // Every day with units between the two, also days not shown yet (of this view).
      const [from, to] = anchor < date ? [anchor, date] : [date, anchor];
      const pool = view === 'behind' ? missed : days;
      for (const d of pool)
        if (d.units.length > 0 && d.date >= from && d.date <= to) next.add(d.date);
      setAnchor(null);
    }
    setSelected(next);
  };
  const markSelected = (done: boolean) => {
    if (!selected || selected.size === 0) return;
    const dates = [...selected].sort();
    setSelected(null);
    setAnchor(null);
    mark(
      dates.map((date) => dayKey(trackId, date)),
      done,
      () => setManyDays(token, trackId, dates, done),
    );
  };

  return (
    <>
      {/* While days are chosen, the list gets the room of the tiles. */}
      {selected === null && (
        <section className="tiles">
          {cycle ? <CyclePartTile schedule={schedule} /> : <ProgressTile track={schedule} />}
          <StatusTile schedule={schedule} onCatchUp={() => setView('behind')} />
        </section>
      )}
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
          onClick={startSelecting}
        >
          <Icon name="check" size={18} strokeWidth={2.6} />
          בחירת כמה ימים
        </button>
      ) : (
        <div className="board__selecting">
          <Segmented
            label="איך בוחרים"
            value={pickMode}
            onChange={(mode) => {
              setPickMode(mode);
              setAnchor(null);
            }}
            options={[
              { value: 'range', label: 'טווח' },
              { value: 'single', label: 'ימים בודדים' },
            ]}
          />
          <p className="hint" role="status">
            {pickMode === 'single'
              ? 'לחצו על הימים שתרצו לסמן, ואז סמנו אותם יחד.'
              : anchor === null
                ? 'לחצו על היום הראשון בטווח, ואז על היום האחרון. אפשר לבחור כמה טווחים.'
                : 'עכשיו לחצו על היום האחרון בטווח.'}
          </p>
          <button
            type="button"
            className="button button--quiet button--small"
            onClick={() => {
              setAnchor(null);
              setSelected(allSelected ? new Set() : new Set(selectable.map((d) => d.date)));
            }}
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
      <div className="board__scroll">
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
                onSelect={selected ? () => pick(day.date) : undefined}
                onDay={(done) =>
                  mark(dayKey(trackId, day.date), done, () =>
                    api.setDay(token, trackId, day.date, done),
                  )
                }
                onThrough={
                  firstOpen && firstOpen.date < day.date ? () => setThrough(day) : undefined
                }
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
      </div>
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
