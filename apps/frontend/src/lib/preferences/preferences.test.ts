import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, parsePreferences } from './preferences.ts';

describe('parsePreferences', () => {
  it('reads stored settings', () => {
    expect(parsePreferences('{"theme":"dark","gregorian":false}')).toEqual({
      ...DEFAULT_PREFERENCES,
      theme: 'dark',
      gregorian: false,
    });
    expect(parsePreferences('{"textSize":3,"vowels":"none"}')).toEqual({
      ...DEFAULT_PREFERENCES,
      textSize: 3,
      vowels: 'none',
    });
  });

  it.each([
    null,
    '',
    'null',
    '{',
    '{"theme":"pink","gregorian":"yes"}',
    '{"textSize":9,"vowels":"all"}',
    '{"textSize":1.5}',
  ])('falls back to the defaults for %s', (text) => {
    expect(parsePreferences(text)).toEqual(DEFAULT_PREFERENCES);
  });
});
