import { createContext, useContext } from 'react';
import { formatGregorianDate, formatHebrewDate } from '../dates.ts';

export type Theme = 'system' | 'light' | 'dark';

/** Display settings. They belong to the device, so they are kept in the browser. */
export type Preferences = {
  theme: Theme;
  /** Show the Gregorian date next to the Hebrew one. */
  gregorian: boolean;
};

export const DEFAULT_PREFERENCES: Preferences = { theme: 'system', gregorian: true };

const STORAGE_KEY = 'learning-tracker.preferences';

/** Reads the stored text; anything missing or invalid falls back to the default. */
export function parsePreferences(text: string | null): Preferences {
  let value: Partial<Record<keyof Preferences, unknown>> = {};
  try {
    value = (JSON.parse(text ?? '{}') as typeof value | null) ?? {};
  } catch {
    // Not JSON: use the defaults.
  }
  const { theme, gregorian } = value;
  return {
    theme: theme === 'light' || theme === 'dark' ? theme : DEFAULT_PREFERENCES.theme,
    gregorian: typeof gregorian === 'boolean' ? gregorian : DEFAULT_PREFERENCES.gregorian,
  };
}

/** Storage may be blocked by the browser; the settings then last until the page is closed. */
export function loadPreferences(): Preferences {
  try {
    return parsePreferences(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // See loadPreferences.
  }
}

/** Applies the theme to the page (see styles/tokens.css); `system` follows the OS. */
export function applyTheme(theme: Theme): void {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

export const PreferencesContext = createContext<{
  preferences: Preferences;
  update: (change: Partial<Preferences>) => void;
}>({ preferences: DEFAULT_PREFERENCES, update: () => undefined });

export const usePreferences = () => useContext(PreferencesContext);

/** Formats a date as the user prefers: `כ״ג בכסלו`, or `כ״ג בכסלו · 3.12.2026`. */
export function useFormatDate() {
  const { gregorian } = usePreferences().preferences;
  return (iso: string, options?: { withYear?: boolean }) =>
    formatHebrewDate(iso, options) + (gregorian ? ` · ${formatGregorianDate(iso)}` : '');
}
