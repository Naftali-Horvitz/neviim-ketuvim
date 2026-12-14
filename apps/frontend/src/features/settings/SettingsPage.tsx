import type { Profile } from '@learning-tracker/shared';
import { useState } from 'react';
import { Segmented } from '../../components/Controls.tsx';
import { BackHeader } from '../../components/Headers.tsx';
import { ErrorState, LoadingState } from '../../components/States.tsx';
import { api } from '../../lib/api/client.ts';
import { useAction } from '../../lib/api/useAction.ts';
import { useApiData } from '../../lib/api/useApiData.ts';
import { useToken } from '../../lib/auth/session.ts';
import { formatGregorianDate, formatHebrewDate, todayIso } from '../../lib/dates.ts';
import { usePreferences, type Theme } from '../../lib/preferences/preferences.ts';
import { SaveError } from '../tracks/TrackForm.tsx';
import './settings.css';

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'לפי המכשיר' },
  { value: 'light', label: 'בהיר' },
  { value: 'dark', label: 'כהה' },
];

/** Display name (stored on the server) and display settings (stored on this device). */
export function SettingsPage() {
  const token = useToken();
  const me = useApiData('me', () => api.getMe(token));
  const { preferences, update } = usePreferences();
  const today = todayIso();
  return (
    <div className="page page--narrow">
      <BackHeader title="הגדרות" backTo="/profile" />
      <h2 className="section-title">חשבון</h2>
      {me.status === 'error' ? (
        <ErrorState error={me.error} onRetry={me.reload} />
      ) : me.data ? (
        <NameForm profile={me.data} />
      ) : (
        <LoadingState rows={0} />
      )}
      <h2 className="section-title">תצוגה</h2>
      <section className="card">
        <div className="settings__group">
          <span className="settings__label">מצב תצוגה</span>
          <Segmented
            label="מצב תצוגה"
            value={preferences.theme}
            onChange={(theme) => update({ theme })}
            options={THEMES}
          />
        </div>
        <label className="settings__row">
          <span className="row__text">
            <span className="settings__label">תאריך לועזי ליד העברי</span>
            <span className="row__subtitle">
              {formatHebrewDate(today)} · {formatGregorianDate(today)}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={preferences.gregorian}
            onChange={(e) => update({ gregorian: e.target.checked })}
          />
        </label>
      </section>
      <p className="hint">הגדרות התצוגה נשמרות במכשיר הזה.</p>
    </div>
  );
}

function NameForm({ profile }: { profile: Profile }) {
  const token = useToken();
  const save = useAction();
  const [savedName, setSavedName] = useState(profile.displayName);
  const [name, setName] = useState(profile.displayName);
  const trimmed = name.trim();
  const submit = async () => {
    if (await save.run(() => api.updateMe(token, { displayName: trimmed }))) setSavedName(trimmed);
  };
  return (
    <form
      className="card settings__group"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className="field" htmlFor="display-name">
        שם תצוגה
      </label>
      <span className="settings__name">
        <input
          id="display-name"
          className="input"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="submit"
          className="button button--primary button--small"
          disabled={save.busy || !trimmed || trimmed === savedName}
        >
          שמירה
        </button>
      </span>
      {save.failed && <SaveError />}
      {savedName !== profile.displayName && trimmed === savedName && (
        <span className="hint" role="status">
          השם נשמר.
        </span>
      )}
    </form>
  );
}
