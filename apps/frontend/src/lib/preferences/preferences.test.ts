import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, parsePreferences } from './preferences.ts';

describe('parsePreferences', () => {
  it('reads stored settings', () => {
    expect(parsePreferences('{"theme":"dark","gregorian":false}')).toEqual({
      theme: 'dark',
      gregorian: false,
    });
  });

  it.each([null, '', 'null', '{', '{"theme":"pink","gregorian":"yes"}'])(
    'falls back to the defaults for %s',
    (text) => {
      expect(parsePreferences(text)).toEqual(DEFAULT_PREFERENCES);
    },
  );
});
