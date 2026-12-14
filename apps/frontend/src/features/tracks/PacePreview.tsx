import { countDays, countUnits, splitEvenly } from '../../lib/learning.ts';
import { useFormatDate } from '../../lib/preferences/preferences.ts';

type PacePreviewProps = {
  units: number;
  leafType: string | null;
  /** Number of days with learning. */
  days: number;
  /** True when some days of the week have no learning. */
  hasDaysOff?: boolean;
  endDate: string;
};

/** How many units a day a plan asks for, and when it ends. */
export function PacePreview({ units, leafType, days, hasDaysOff, endDate }: PacePreviewProps) {
  const formatDate = useFormatDate();
  const { perDay, extraDays } = splitEvenly(units, days);
  const daily = (n: number) => (n === 0 ? 'ללא לימוד' : `${countUnits(n, leafType)} ביום`);
  return (
    <div className="pace" role="status">
      <span className="pace__total">
        {countUnits(units, leafType)} ב־{countDays(days)}
        {hasDaysOff && ' של לימוד'}
      </span>
      {extraDays === 0 ? (
        <span className="pace__row">
          <span>{hasDaysOff ? 'כל יום לימוד' : 'כל הימים'}</span>
          <b>{daily(perDay)}</b>
        </span>
      ) : (
        <>
          <span className="pace__row">
            <span>{extraDays === 1 ? 'היום הראשון' : `${extraDays} ימים ראשונים`}</span>
            <b>{daily(perDay + 1)}</b>
          </span>
          <span className="pace__row">
            <span>
              {days - extraDays === 1 ? 'היום האחרון' : `${days - extraDays} ימים אחרונים`}
            </span>
            <b>{daily(perDay)}</b>
          </span>
        </>
      )}
      <span className="pace__row">
        <span>מסיימים</span>
        <b>{formatDate(endDate)}</b>
      </span>
    </div>
  );
}
