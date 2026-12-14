import { useCallback, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import {
  applyTheme,
  loadPreferences,
  PreferencesContext,
  savePreferences,
  type Preferences,
} from './preferences.ts';

/** Makes the display settings available to the app, and applies the theme. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(loadPreferences);
  useLayoutEffect(() => {
    applyTheme(preferences.theme);
    savePreferences(preferences);
  }, [preferences]);

  const update = useCallback(
    (change: Partial<Preferences>) => setPreferences((p) => ({ ...p, ...change })),
    [],
  );
  const value = useMemo(() => ({ preferences, update }), [preferences, update]);
  return <PreferencesContext value={value}>{children}</PreferencesContext>;
}
