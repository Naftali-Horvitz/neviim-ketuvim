import type { ScheduleDay } from '@learning-tracker/shared';
import { useState } from 'react';
import { CheckButton } from '../../components/CheckButton.tsx';
import { Icon } from '../../components/Icon.tsx';
import {
  formatGregorianDate,
  formatHebrewDate,
  hebrewDate,
  weekdayIndex,
} from '../../lib/dates.ts';
import { commonType, countUnits, portionTitle } from '../../lib/learning.ts';
import { usePreferences } from '../../lib/preferences/preferences.ts';

const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

type DayRowProps = {
  day: ScheduleDay;
  isToday: boolean;
  /** A mark of this day is shown already, not saved yet. */
  saving: boolean;
  /** Nothing can be marked (everything up to a day is being marked). */
  busy: boolean;
  onDay: (completed: boolean) => void;
  onUnit: (unitId: number, completed: boolean) => void;
  /** Marks everything up to this day; absent when no earlier day is left to learn. */
  onThrough?: () => void;
  /** Choosing days to mark together: the row chooses the day instead of marking it. */
  onSelect?: () => void;
  selected?: boolean;
};

function statusText({ status, units, completedCount }: ScheduleDay): string {
  const amount = countUnits(units.length, commonType(units.map((u) => u.unitType)));
  if (status === 'done') return `${amount} · נלמד`;
  if (completedCount > 0) return `נלמדו ${completedCount} מתוך ${units.length}`;
  return amount + (status === 'missed' ? ' · לא נלמד' : '');
}

/** A day of the board: marked as a whole, or opened to mark single chapters. */
export function DayRow(props: DayRowProps) {
  const { day, isToday, saving, busy, onDay, onUnit, onThrough, onSelect, selected } = props;
  const [open, setOpen] = useState(false);
  const { gregorian } = usePreferences().preferences;
  const date = hebrewDate(day.date);
  const title = portionTitle(day.units);
  // The topics of the day's units (הלכות שבת), when their book has topics.
  const topics = [...new Set(day.units.flatMap((u) => u.topicTitleHe ?? []))];
  const status = (
    <span className="day__status">
      {topics.length > 0 && `${topics.join(' · ')} · `}
      {statusText(day)}
      {gregorian && ` · ${formatGregorianDate(day.date)}`}
    </span>
  );
  const dateBox = (
    <span className="day__date">
      <span className="day__weekday">יום {WEEKDAYS[weekdayIndex(day.date)]}</span>
      <span className="day__number">{date.day}</span>
      <span className="day__month">{isToday ? 'היום' : date.month}</span>
    </span>
  );
  if (onSelect && day.units.length > 0) {
    return (
      <li className={`day day--${isToday ? 'today' : day.status}`}>
        <label className={`day__main day__pick${selected ? ' day__pick--on' : ''}`}>
          {dateBox}
          <span className="day__text">
            <span className="day__title">{title}</span>
            {status}
          </span>
          <input
            type="checkbox"
            className="day__pick-box"
            checked={selected ?? false}
            onChange={onSelect}
            aria-label={`בחירה: ${title}, ${formatHebrewDate(day.date)}`}
          />
        </label>
      </li>
    );
  }
  return (
    <li className={`day day--${isToday ? 'today' : day.status}`}>
      <div className="day__main">
        {dateBox}
        {day.units.length === 0 ? (
          <span className="day__text day__status">אין לימוד</span>
        ) : (
          <>
            <button
              type="button"
              className="day__text day__toggle"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <span className="day__title">{title}</span>
              {status}
            </button>
            <CheckButton
              checked={day.status === 'done'}
              label={`${title}, ${formatHebrewDate(day.date)}`}
              tone={day.status === 'missed' ? 'late' : isToday ? 'now' : 'default'}
              disabled={busy}
              saving={saving}
              onChange={onDay}
            />
          </>
        )}
      </div>
      {open && !onSelect && (
        <div className="day__details">
          <ul className="day__units">
            {day.units.map((unit) => (
              <li key={unit.id}>
                <label className="day__unit">
                  <input
                    type="checkbox"
                    checked={unit.completed}
                    disabled={busy}
                    onChange={(e) => onUnit(unit.id, e.target.checked)}
                  />
                  {unit.titleHe}
                </label>
              </li>
            ))}
          </ul>
          {onThrough && (
            <button
              type="button"
              className="button button--outline button--small"
              disabled={busy}
              onClick={onThrough}
            >
              <Icon name="check" size={18} strokeWidth={2.6} />
              למדתי עד כאן
            </button>
          )}
        </div>
      )}
    </li>
  );
}
