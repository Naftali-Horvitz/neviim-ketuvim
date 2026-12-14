import { describe, expect, it } from 'vitest';
import { commonType, countUnits, percent, portionTitle, splitEvenly } from './learning.ts';

const unit = (parentTitleHe: string, labelHe: string) => ({
  titleHe: `${parentTitleHe} ${labelHe}`,
  labelHe,
  parentTitleHe,
});

describe('countUnits', () => {
  it('names the units by their type', () => {
    expect(countUnits(1, 'chapter')).toBe('פרק אחד');
    expect(countUnits(63, 'daf')).toBe('63 דפים');
    expect(countUnits(5, null)).toBe('5 יחידות לימוד');
    expect(countUnits(1, 'something-new')).toBe('יחידת לימוד אחת');
  });

  it('uses a type only when all the units share it', () => {
    expect(commonType(['daf', 'daf'])).toBe('daf');
    expect(commonType(['daf', 'chapter'])).toBeNull();
    expect(commonType([])).toBeNull();
  });
});

describe('portionTitle', () => {
  it('shows one unit, a range, and a range over two books', () => {
    expect(portionTitle([unit('רות', 'א׳')])).toBe('רות א׳');
    expect(portionTitle([unit('רות', 'א׳'), unit('רות', 'ב׳'), unit('רות', 'ג׳')])).toBe(
      'רות א׳–ג׳',
    );
    expect(portionTitle([unit('רות', 'ד׳'), unit('איכה', 'א׳'), unit('איכה', 'ב׳')])).toBe(
      'רות ד׳ · איכה א׳–ב׳',
    );
    expect(portionTitle([])).toBe('');
  });
});

describe('splitEvenly', () => {
  it('gives the extra unit to the first days', () => {
    expect(splitEvenly(8, 3)).toMatchObject({ perDay: 2, extraDays: 2 });
    expect(splitEvenly(150, 60)).toMatchObject({ perDay: 2, extraDays: 30 });
    expect(splitEvenly(4, 10)).toMatchObject({ perDay: 0, extraDays: 4 });
  });

  it('counts the units before a day: 246 chapters before 23 Kislev in the annual Tanakh', () => {
    expect(splitEvenly(929, 385).unitsBefore(82)).toBe(246);
    expect(splitEvenly(929, 385).unitsBefore(385)).toBe(929);
  });
});

describe('percent', () => {
  it('rounds down, so 100% means everything was learned', () => {
    expect(percent(243, 929)).toBe(26);
    expect(percent(928, 929)).toBe(99);
    expect(percent(929, 929)).toBe(100);
    expect(percent(0, 0)).toBe(0);
  });
});
