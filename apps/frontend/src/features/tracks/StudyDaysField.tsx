import type { Weekday } from '@learning-tracker/shared';
import { Chips } from '../../components/Controls.tsx';
import { ALL_DAYS, presetOf, PRESETS, WEEKDAYS } from './studyDays.ts';

type StudyDaysFieldProps = { value: Weekday[]; onChange: (days: Weekday[]) => void };

/** Choosing the days of the week: a common choice, or any day by itself (at least one). */
export function StudyDaysField({ value, onChange }: StudyDaysFieldProps) {
  return (
    <div className="field study-days">
      <span>באילו ימים לומדים?</span>
      <Chips
        label="בחירה מהירה של ימי לימוד"
        value={presetOf(value)?.value ?? null}
        onChange={(preset) => onChange(PRESETS.find((p) => p.value === preset)!.days)}
        options={PRESETS}
      />
      <div className="study-days__week" role="group" aria-label="ימי לימוד">
        {WEEKDAYS.map(({ day, label, name }) => {
          const on = value.includes(day);
          return (
            <button
              key={day}
              type="button"
              className="study-days__day"
              aria-label={name}
              aria-pressed={on}
              disabled={on && value.length === 1}
              onClick={() =>
                onChange(ALL_DAYS.filter((d) => (d === day ? !on : value.includes(d))))
              }
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
