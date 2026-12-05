import { HIRAGANA_SEION } from './kana';
import { isWordText, kanaOf, wordRomaji, WORDS, wordsWith } from './words';

describe('example words', () => {
  it('uses only the 46 basic hiragana', () => {
    for (const word of WORDS) {
      expect(() => kanaOf(word.text)).not.toThrow();
    }
    expect(() => kanaOf('がっこう')).toThrow();
  });

  it('gives every seion character at least two example words', () => {
    const thin = HIRAGANA_SEION.filter((kana) => wordsWith(kana).length < 2).map((kana) => kana.char);
    expect(thin).toEqual([]);
  });

  it('has unique texts and ids, and a meaning for each', () => {
    expect(new Set(WORDS.map((word) => word.text)).size).toBe(WORDS.length);
    expect(new Set(WORDS.map((word) => word.id)).size).toBe(WORDS.length);
    for (const word of WORDS) {
      expect(word.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(word.meaning.trim()).not.toBe('');
    }
    expect(WORDS.length).toBeGreaterThanOrEqual(100);
  });

  it('reads words letter by letter in Hepburn romaji', () => {
    expect(wordRomaji('ねこ')).toBe('neko');
    expect(wordRomaji('ちかてつ')).toBe('chikatetsu');
    expect(wordRomaji('ほんを よむ')).toBe('hon o yomu');
    expect(WORDS.find((word) => word.text === 'ほんを よむ')?.id).toBe('honwo-yomu');
  });

  it('finds words by character and by text', () => {
    expect(wordsWith({ id: 'hiragana-wo' }).map((word) => word.text)).toEqual([
      'ほんを よむ',
      'はなを みる',
    ]);
    expect(isWordText('ねこ')).toBe(true);
    expect(isWordText('ねね')).toBe(false);
  });
});
