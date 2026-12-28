import type { ContentUnit, Weekday } from '@learning-tracker/shared';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { BackHeader } from '../../components/Headers.tsx';
import { Icon } from '../../components/Icon.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api } from '../../lib/api/client.ts';
import { useAction } from '../../lib/api/useAction.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import { addDays, daysBetween, hebrewYearRange, todayIso } from '../../lib/dates.ts';
import { countDays } from '../../lib/learning.ts';
import { useFormatDate } from '../../lib/preferences/preferences.ts';
import { loadLibrary, type ShelfGroup } from '../catalog/shelf.ts';
import { ContentPicker } from './ContentPicker.tsx';
import { OptionCard } from './OptionCard.tsx';
import { PacePreview } from './PacePreview.tsx';
import {
  countSelected,
  selectedType,
  toSelection,
  toUnitIds,
  type Selection,
} from './selection.ts';
import { ALL_DAYS, countStudyDays, dateOfStudyDay } from './studyDays.ts';
import { StudyDaysField } from './StudyDaysField.tsx';
import { SaveError, SelectionSummary, TitleField } from './TrackForm.tsx';
import { scrollScreenToTop } from '../../lib/screen.ts';
import './tracks.css';

/** The longest schedule the server accepts. */
const DAYS_MAX = 3660;

/** Self-build: step 1 chooses the content, step 2 the pace. `?unit=` starts with that content. */
export function BuildTrackPage() {
  const unitId = Number(useSearchParams()[0].get('unit'));
  const token = useToken();
  const library = useApiData('library', () => loadLibrary(token));
  // The unit the track starts from (`מסלול חדש מ…` in the catalog): a book, or part of one.
  const start = useApiData(unitId ? `unit:${unitId}:start` : null, () => api.getUnit(unitId));
  if (library.status === 'error')
    return <ErrorState error={library.error} onRetry={library.reload} />;
  if (start.status === 'error') return <ErrorState error={start.error} onRetry={start.reload} />;
  if (!library.data || (unitId && !start.data)) return <LoadingState rows={5} />;
  return <BuildSteps key={unitId} library={library.data} start={start.data ?? null} />;
}

function BuildSteps({ library, start }: { library: ShelfGroup[]; start: ContentUnit | null }) {
  const [selection, setSelection] = useState<Selection>(() =>
    toSelection(library, start ? [start] : []),
  );
  const [step, setStep] = useState<'content' | 'pace'>(selection.size > 0 ? 'pace' : 'content');
  const count = countSelected(selection);

  if (step === 'pace') {
    return <PaceStep library={library} selection={selection} onBack={() => setStep('content')} />;
  }
  return (
    <div className="page page--narrow">
      <BackHeader title="בנייה עצמית" subtitle="שלב 1 מתוך 2 · מה לומדים" backTo="/tracks/new" />
      <ContentPicker library={library} selection={selection} onChange={setSelection} />
      <div className="action-bar">
        <SelectionSummary selection={selection} />
        <button
          type="button"
          className="button button--primary"
          disabled={count === 0}
          onClick={() => {
            setStep('pace');
            scrollScreenToTop();
          }}
        >
          המשך
        </button>
      </div>
    </div>
  );
}

type PaceStepProps = { library: ShelfGroup[]; selection: Selection; onBack: () => void };

function PaceStep({ library, selection, onBack }: PaceStepProps) {
  const token = useToken();
  const navigate = useNavigate();
  const formatDate = useFormatDate();
  const create = useAction();
  const today = todayIso();
  const yearEnd = hebrewYearRange(today).end;
  const units = countSelected(selection);

  const [pace, setPace] = useState<'year' | 'date' | 'days'>('days');
  const [dayCount, setDayCount] = useState(Math.min(units, 30));
  const [endDate, setEndDate] = useState(addDays(today, 29));
  const [studyDays, setStudyDays] = useState<Weekday[]>(ALL_DAYS);
  /** Null until the user changes the suggested name. */
  const [typedTitle, setTypedTitle] = useState<string | null>(null);

  const daysOk = dayCount >= 1 && dayCount <= DAYS_MAX;
  /** The last day; null while the number of days or the date is missing or out of range. */
  const lastDay = {
    year: yearEnd,
    date: endDate || null,
    days: daysOk ? dateOfStudyDay(today, dayCount, studyDays) : null,
  }[pace];
  const span = lastDay ? daysBetween(today, lastDay) + 1 : 0;
  const inRange = span >= 1 && span <= DAYS_MAX;
  const days = lastDay && inRange ? countStudyDays(today, lastDay, studyDays) : 0;
  const hasDaysOff = studyDays.length < 7;
  const firstBook = library.flatMap((g) => g.books).find((b) => selection.has(b.id))!;
  const suggested =
    firstBook.titleHe +
    (selection.size > 2
      ? ` ועוד ${selection.size - 1} ספרים`
      : selection.size === 2
        ? ' ועוד ספר'
        : '') +
    (pace === 'days' && daysOk ? ` ב־${countDays(dayCount)}` : '');
  const title = typedTitle ?? suggested;

  const submit = async () => {
    if (!lastDay) return;
    let id = '';
    const ok = await create.run(async () => {
      ({ id } = await api.createTrack(token, {
        title: title.trim(),
        unitIds: toUnitIds(library, selection),
        schedule: { kind: 'custom', startDate: today, endDate: lastDay, studyDays },
      }));
    });
    if (ok) void navigate(`/tracks/${id}`, { replace: true });
  };

  return (
    <form
      className="page page--narrow"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <BackHeader title="בנייה עצמית" subtitle="שלב 2 מתוך 2 · קצב" backTo="/tracks/new" />
      <button type="button" className="notice notice--button" onClick={onBack}>
        <Icon name="book" />
        <SelectionSummary selection={selection} />
        <span className="notice__action">שינוי</span>
      </button>
      <OptionCard
        name="pace"
        checked={pace === 'year'}
        onSelect={() => setPace('year')}
        title="עד סוף השנה"
        text={`חלוקה שווה עד ${formatDate(yearEnd)}`}
      />
      <OptionCard
        name="pace"
        checked={pace === 'date'}
        onSelect={() => setPace('date')}
        title="עד תאריך"
        text={endDate ? `מסיימים ב־${formatDate(endDate)}` : 'בוחרים תאריך סיום'}
      >
        <input
          className="input"
          type="date"
          aria-label="תאריך סיום"
          min={today}
          max={addDays(today, DAYS_MAX - 1)}
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
        />
      </OptionCard>
      <OptionCard
        name="pace"
        checked={pace === 'days'}
        onSelect={() => setPace('days')}
        title="מספר ימים"
        text={hasDaysOff ? 'מתחילים היום, וסופרים רק ימי לימוד' : 'מתחילים היום'}
      >
        <div className="stepper">
          <button
            type="button"
            className="stepper__button"
            aria-label="פחות"
            disabled={dayCount <= 1}
            onClick={() => setDayCount(dayCount - 1)}
          >
            −
          </button>
          <input
            className="input stepper__input"
            type="number"
            aria-label="מספר ימים"
            min={1}
            max={DAYS_MAX}
            value={dayCount || ''}
            onChange={(e) => setDayCount(Math.floor(Number(e.target.value)))}
          />
          <button
            type="button"
            className="stepper__button"
            aria-label="יותר"
            disabled={dayCount >= DAYS_MAX}
            onClick={() => setDayCount(dayCount + 1)}
          >
            +
          </button>
        </div>
      </OptionCard>
      <StudyDaysField value={studyDays} onChange={setStudyDays} />
      {lastDay && days > 0 ? (
        <PacePreview
          units={units}
          leafType={selectedType(selection)}
          days={days}
          hasDaysOff={hasDaysOff}
          endDate={lastDay}
        />
      ) : (
        <p className="form-error" role="alert">
          {inRange
            ? 'אין אף יום לימוד עד התאריך הזה. בחרו תאריך מאוחר יותר או ימים נוספים.'
            : `הלוח יכול להימשך בין יום אחד ל־${DAYS_MAX.toLocaleString('he-IL')} ימים.`}
        </p>
      )}
      <TitleField value={title} onChange={setTypedTitle} />
      {create.failed && <SaveError />}
      <button
        type="submit"
        className="button button--primary"
        disabled={create.busy || days === 0 || !title.trim()}
      >
        {create.busy ? 'יוצרים…' : 'יצירת מסלול'}
      </button>
    </form>
  );
}
