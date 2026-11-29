import { HIRAGANA_SEION } from './kana';
import { STROKE_SOURCE, STROKE_VIEW_BOX, strokeStart, strokesOf } from './strokes';

// 교과서 획수. KanjiVG 데이터가 바뀌어 획수가 달라지면 여기서 걸린다.
const STROKE_COUNTS: Record<string, number> = {
  あ: 3, い: 2, う: 2, え: 2, お: 3, か: 3, き: 4, く: 1, け: 3, こ: 2,
  さ: 3, し: 1, す: 2, せ: 3, そ: 1, た: 4, ち: 2, つ: 1, て: 1, と: 2,
  な: 4, に: 3, ぬ: 2, ね: 2, の: 1, は: 3, ひ: 1, ふ: 4, へ: 1, ほ: 4,
  ま: 3, み: 2, む: 3, め: 2, も: 3, や: 3, ゆ: 2, よ: 2, ら: 2, り: 2,
  る: 1, れ: 2, ろ: 1, わ: 2, を: 3, ん: 1,
};

describe('stroke data', () => {
  it('has the textbook stroke count for every seion character', () => {
    for (const kana of HIRAGANA_SEION) {
      expect([kana.char, strokesOf(kana).length]).toEqual([kana.char, STROKE_COUNTS[kana.char]]);
    }
  });

  it('starts every stroke inside the 109×109 box', () => {
    expect(STROKE_VIEW_BOX).toBe(109);
    for (const kana of HIRAGANA_SEION) {
      for (const path of strokesOf(kana)) {
        const { x, y } = strokeStart(path);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(STROKE_VIEW_BOX);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(STROKE_VIEW_BOX);
      }
    }
  });

  it('reads the start point of a stroke path', () => {
    expect(strokeStart('M31.01,33c0.88,0.88,2.75,1.82')).toEqual({ x: 31.01, y: 33 });
  });

  it('returns no strokes for characters without data', () => {
    expect(strokesOf({ char: 'ア' })).toEqual([]);
  });

  it('carries the KanjiVG attribution with the data', () => {
    expect(STROKE_SOURCE).toMatchObject({
      name: 'KanjiVG',
      author: 'Ulrich Apel',
      url: 'http://kanjivg.tagaini.net',
      license: 'CC BY-SA 3.0',
      release: 'r20260714',
    });
  });
});
