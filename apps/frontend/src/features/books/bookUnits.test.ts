import { describe, expect, it } from 'vitest';
import { isUnitCount, previewUnits } from './bookUnits.ts';

describe('previewUnits', () => {
  it('shows the first and last unit, as the server numbers them', () => {
    expect(previewUnits('chapter', 26)).toBe('26 פרקים: א׳–כ״ו');
    expect(previewUnits('daf', 63)).toBe('63 דפים: ב׳–ס״ד');
    expect(previewUnits('page', 300)).toBe('300 עמודים: 1–300');
    expect(previewUnits('siman', 1)).toBe('סימן אחד: א׳');
    expect(previewUnits('daf', 900)).toBe('900 דפים: ב׳–תתק״א');
  });
});

describe('isUnitCount', () => {
  it('accepts whole numbers within the limits of the server', () => {
    expect([1, 900].every(isUnitCount)).toBe(true);
    expect([0, 901, 1.5, NaN].some(isUnitCount)).toBe(false);
  });
});
