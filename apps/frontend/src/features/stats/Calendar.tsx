import type { CalendarStatus } from '@learning-tracker/shared';
import { useState } from 'react';
import { Icon } from '../../components/Icon.tsx';
import { ErrorState } from '../../components/States.tsx';
import { api } from '../../lib/api/client.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import {
  addDays,
  formatHebrewDate,
  hebrewDate,
  hebrewMonthRange,
  todayIso,
  weekdayIndex,
} from '../../lib/dates.ts';

const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

const STATUS_TEXT: Record<CalendarStatus, string> = {
  done: 'הושלם במלואו',
  partial: 'הושלם בחלקו',
  skipped: 'דולג',
  today: 'היום',
  upcoming: 'עתידי',
  rest: 'אין לימוד',
};

/** One Hebrew month, each day colored by what was learned of its schedule. */
export function Calendar({ trackId }: { trackId: string | null }) {
  const token = useToken();
  const today = todayIso();
  const [{ start, end }, setMonth] = useState(() => hebrewMonthRange(today));
  const stats = useApiData(`calendar:${trackId}:${start}`, () =>
    api.getStats(token, { trackId: trackId ?? undefined, from: start, to: end }),
  );
  const { month, year } = hebrewDate(start);
  return (
    <section className="card calendar">
      <header className="calendar__header">
        <button
          type="button"
          className="icon-button"
          aria-label="החודש הקודם"
          onClick={() => setMonth(hebrewMonthRange(addDays(start, -1)))}
        >
          <Icon name="chevronStart" size={20} />
        </button>
        <h2 className="calendar__title" aria-live="polite">
          {month} {year}
        </h2>
        <button
          type="button"
          className="icon-button"
          aria-label="החודש הבא"
          onClick={() => setMonth(hebrewMonthRange(addDays(end, 1)))}
        >
          <Icon name="chevronEnd" size={20} />
        </button>
      </header>
      {stats.status === 'error' ? (
        <ErrorState error={stats.error} onRetry={stats.reload} />
      ) : (
        <ol className="calendar__grid" aria-busy={!stats.data}>
          {WEEKDAYS.map((d) => (
            <li key={d} className="calendar__weekday" aria-hidden="true">
              {d}
            </li>
          ))}
          {stats.data?.calendar.map((day, i) => (
            <li
              key={day.date}
              className={`calendar__day calendar__day--${day.status}${day.date === today ? ' calendar__day--now' : ''}`}
              style={i === 0 ? { gridColumnStart: weekdayIndex(day.date) + 1 } : undefined}
              title={`${formatHebrewDate(day.date)}: ${STATUS_TEXT[day.status]}`}
            >
              {hebrewDate(day.date).day}
              <span className="visually-hidden"> {STATUS_TEXT[day.status]}</span>
            </li>
          ))}
        </ol>
      )}
      <ul className="calendar__legend" aria-hidden="true">
        {(['done', 'partial', 'skipped'] as const).map((status) => (
          <li key={status}>
            <span className={`calendar__swatch calendar__day--${status}`} />
            {STATUS_TEXT[status]}
          </li>
        ))}
        <li>
          <span className="calendar__swatch calendar__day--now" />
          היום
        </li>
      </ul>
    </section>
  );
}
