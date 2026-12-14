import { countDays, countUnits, splitEvenly } from '../../lib/learning.ts';

type PacePreviewProps = { units: number; leafType: string | null; days: number };

/** How many units a day a plan asks for. */
export function PacePreview({ units, leafType, days }: PacePreviewProps) {
  const { perDay, extraDays } = splitEvenly(units, days);
  const daily = (n: number) => (n === 0 ? 'ללא לימוד' : `${countUnits(n, leafType)} ביום`);
  return (
    <div className="pace" role="status">
      <span className="pace__total">
        {countUnits(units, leafType)} ב־{countDays(days)}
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
