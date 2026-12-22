import type { ScheduleInput, TrackTemplate, Weekday } from '@learning-tracker/shared';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { BackHeader } from '../../components/Headers.tsx';
import { Icon } from '../../components/Icon.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api } from '../../lib/api/client.ts';
import { useAction } from '../../lib/api/useAction.ts';
import { templatesData } from '../../lib/api/tabData.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import { daysBetween, hebrewNumeral, hebrewYearRange, todayIso } from '../../lib/dates.ts';
import { countDays, countUnits, splitEvenly } from '../../lib/learning.ts';
import { NotFoundPage } from '../common/NotFoundPage.tsx';
import { OptionCard } from './OptionCard.tsx';
import { PacePreview } from './PacePreview.tsx';
import { ALL_DAYS, countStudyDays } from './studyDays.ts';
import { StudyDaysField } from './StudyDaysField.tsx';
import { SaveError, TitleField } from './TrackForm.tsx';
import './tracks.css';

/** Creates a track from an annual template, with the choice of how to join mid-year (D18). */
export function StartTemplatePage() {
  const { templateKey } = useParams();
  const templatesQuery = templatesData();
  const templates = useApiData(templatesQuery.key, templatesQuery.load);
  if (templates.status === 'error')
    return <ErrorState error={templates.error} onRetry={templates.reload} />;
  if (!templates.data) return <LoadingState rows={2} />;
  const template = templates.data.find((t) => t.catalogKey === templateKey);
  return template ? <StartForm template={template} /> : <NotFoundPage />;
}

function StartForm({ template }: { template: TrackTemplate }) {
  const token = useToken();
  const navigate = useNavigate();
  const create = useAction();
  const [plan, setPlan] = useState<'fixed' | 'fromToday'>('fixed');
  const [studyDays, setStudyDays] = useState<Weekday[]>(ALL_DAYS);
  const [title, setTitle] = useState(template.titleHe);

  const today = todayIso();
  const year = hebrewYearRange(today);
  const daysPassed = daysBetween(year.start, today);
  const daysLeft = daysBetween(today, year.end) + 1;
  const missed = splitEvenly(template.leafCount, daysPassed + daysLeft).unitsBefore(daysPassed);

  const days =
    plan === 'fixed' ? daysPassed + daysLeft : countStudyDays(today, year.end, studyDays);

  const submit = async () => {
    const schedule: ScheduleInput =
      plan === 'fixed'
        ? { kind: 'annual', hebrewYear: year.year }
        : { kind: 'custom', startDate: today, endDate: year.end, studyDays };
    let id = '';
    const ok = await create.run(async () => {
      const input = { title: title.trim(), templateKey: template.catalogKey, schedule };
      ({ id } = await api.createTrack(token, input));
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
      <BackHeader
        title={template.titleHe}
        subtitle={`${countUnits(template.leafCount, template.leafType)} · שנת ${hebrewNumeral(year.year % 1000)}`}
        backTo="/tracks/new"
      />
      {daysPassed > 0 && (
        <>
          <div className="notice">
            <Icon name="info" />
            <span>השנה התחילה לפני {countDays(daysPassed)}. איך להתחיל?</span>
          </div>
          <OptionCard
            name="plan"
            checked={plan === 'fixed'}
            onSelect={() => setPlan('fixed')}
            title="להצטרף ללוח הקבוע"
            text={`מתחילים מהמקום שהלוח נמצא בו היום. ${countUnits(missed, template.leafType)} מהימים שעברו יופיעו להשלמה, ואפשר לסמן מה שכבר למדתם.`}
          />
          <OptionCard
            name="plan"
            checked={plan === 'fromToday'}
            onSelect={() => setPlan('fromToday')}
            title="לחלק את הכל מהיום"
            text={`מתחילים מההתחלה ומסיימים בכ״ט באלול, בעוד ${countDays(daysLeft)}.`}
          />
        </>
      )}
      {plan === 'fromToday' && <StudyDaysField value={studyDays} onChange={setStudyDays} />}
      {days > 0 ? (
        <PacePreview
          leafType={template.leafType}
          units={template.leafCount}
          days={days}
          hasDaysOff={plan === 'fromToday' && studyDays.length < 7}
          endDate={year.end}
        />
      ) : (
        <p className="form-error" role="alert">
          לא נשאר יום לימוד עד סוף השנה. בחרו ימים נוספים.
        </p>
      )}
      <TitleField value={title} onChange={setTitle} />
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
