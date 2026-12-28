import { describe, expect, it } from 'vitest';
import { licenseLabel, marksOf, showVowels } from './textDisplay.ts';

// Genesis 1:1 with vowels and cantillation marks, and a maqaf, as Sefaria gives it.
const VERSE = 'בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ׃';
const MAQAF = 'עַל־פְּנֵ֥י';

describe('showVowels', () => {
  it('keeps the text as it is', () => {
    expect(showVowels(VERSE, 'full')).toBe(VERSE);
  });

  it('removes the cantillation marks and keeps the vowels', () => {
    expect(showVowels(VERSE, 'nikkud')).toBe('בְּרֵאשִׁית בָּרָא אֱלֹהִים אֵת הַשָּׁמַיִם וְאֵת הָאָרֶץ׃');
  });

  it('leaves the letters, the maqaf and the punctuation', () => {
    expect(showVowels(VERSE, 'none')).toBe('בראשית ברא אלהים את השמים ואת הארץ׃');
    expect(showVowels(MAQAF, 'none')).toBe('על־פני');
    expect(showVowels('מאימתי קורין, את שמע.', 'none')).toBe('מאימתי קורין, את שמע.');
  });
});

describe('marksOf', () => {
  it('tells which marks the texts have', () => {
    expect(marksOf([VERSE])).toEqual({ nikkud: true, teamim: true });
    expect(marksOf(['מאימתי קורין', showVowels(VERSE, 'nikkud')])).toEqual({
      nikkud: true,
      teamim: false,
    });
    expect(marksOf(['מאימתי קורין'])).toEqual({ nikkud: false, teamim: false });
  });
});

describe('licenseLabel', () => {
  it('shows public domain in Hebrew, and links Creative Commons licenses', () => {
    expect(licenseLabel('Public Domain')).toEqual({ text: 'נחלת הכלל', url: null });
    expect(licenseLabel('PD')).toEqual({ text: 'נחלת הכלל', url: null });
    expect(licenseLabel('CC-BY-SA')).toEqual({
      text: 'CC-BY-SA',
      url: 'https://creativecommons.org/licenses/',
    });
  });
});
