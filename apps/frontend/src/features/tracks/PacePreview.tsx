import { countDays, countUnits, splitEvenly } from '../../lib/learning.ts';

/** How many units a day a plan asks for. */
export function PacePreview({ units, days }: { units: number; days: number }) {
  const { perDay, extraDays } = splitEvenly(units, days);
  const daily = (n: number) => (n === 0 ? 'ללא לימוד' : `${countUnits(n)} ביום`);
  return (
    <div className="pace" role="status">
      <span className="pace__total">
        {countUnits(units)} ב־{countDays(days)}
      </span>
      {extraDays === 0 ? (
        <span className="pace__row">
          <span>כל הימים</span>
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
    </div>
  );
}
