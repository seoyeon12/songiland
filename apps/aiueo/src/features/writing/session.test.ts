import { HIRAGANA_SEION, type KanaChar } from '../../data/kana';
import type { MasteryMap } from '../../progress/mastery';
import {
  afterStroke,
  buildWriteSession,
  MISSES_BEFORE_HINT,
  NO_STROKES,
  SKIP_GUIDED_LEVEL,
  stagesFor,
  withHint,
  WRITE_LENGTH,
} from './session';

const TODAY = '2026-11-30';

function row(...chars: string[]): KanaChar[] {
  return chars.map((char) => HIRAGANA_SEION.find((kana) => kana.char === char) as KanaChar);
}

describe('writing session', () => {
  it('walks a new character through all three stages', () => {
    expect(stagesFor(0)).toEqual(['watch', 'trace', 'write']);
    expect(stagesFor(SKIP_GUIDED_LEVEL - 1)).toEqual(['watch', 'trace', 'write']);
  });

  it('starts a character already at level 3 or above without the guide', () => {
    expect(SKIP_GUIDED_LEVEL).toBe(3);
    expect(stagesFor(3)).toEqual(['write']);
    expect(stagesFor(5)).toEqual(['write']);
  });

  it('fixes the characters and their stages from writing mastery', () => {
    const mastery: MasteryMap = {
      'hiragana-a': { box: 4, due: '2026-12-05', recent: [1, 1, 1] },
      'hiragana-i': { box: 2, due: TODAY, recent: [0, 1] },
    };
    const session = buildWriteSession(row('あ', 'い', 'う'), { seed: 3, mastery, today: TODAY });
    expect(session.map((item) => item.kana.char).sort()).toEqual(['あ', 'い', 'う']);
    const stages = Object.fromEntries(session.map((item) => [item.kana.char, item.stages.length]));
    expect(stages).toEqual({ あ: 1, い: 3, う: 3 });
    // 같은 시드면 같은 순서다(주소로 되살린다).
    expect(buildWriteSession(row('あ', 'い', 'う'), { seed: 3, mastery, today: TODAY })).toEqual(session);
  });

  it('caps a long range at ten, due characters first', () => {
    expect(WRITE_LENGTH).toBe(10);
    const due = row('ぬ', 'め');
    const mastery: MasteryMap = Object.fromEntries(
      HIRAGANA_SEION.map((kana) => [
        kana.id,
        due.includes(kana)
          ? { box: 1, due: TODAY, recent: [0] }
          : { box: 3, due: '2026-12-03', recent: [1] },
      ]),
    );
    const session = buildWriteSession(HIRAGANA_SEION, { seed: 11, mastery, today: TODAY });
    expect(session).toHaveLength(10);
    const chars = session.map((item) => item.kana.char);
    expect(chars).toContain('ぬ');
    expect(chars).toContain('め');
  });
});

describe('stroke progress', () => {
  it('moves on after a good stroke', () => {
    expect(afterStroke(NO_STROKES, true)).toEqual({ done: 1, misses: 0, hint: false, hinted: false });
  });

  it('asks for the same stroke again after one miss, without a hint', () => {
    const once = afterStroke(NO_STROKES, false);
    expect(once).toEqual({ done: 0, misses: 1, hint: false, hinted: false });
    // 한 번 틀리고 맞히면 힌트 없이 끝낸 것이다.
    expect(afterStroke(once, true)).toEqual({ done: 1, misses: 0, hint: false, hinted: false });
  });

  it('shows the hint from the second miss and remembers it for the rest of the stage', () => {
    expect(MISSES_BEFORE_HINT).toBe(2);
    const twice = afterStroke(afterStroke(NO_STROKES, false), false);
    expect(twice).toEqual({ done: 0, misses: 2, hint: true, hinted: true });
    const passed = afterStroke(twice, true);
    expect(passed).toEqual({ done: 1, misses: 0, hint: false, hinted: true });
    expect(afterStroke(passed, true).hinted).toBe(true);
  });

  it('counts a hint the learner asked for', () => {
    expect(withHint({ done: 2, misses: 0, hint: false, hinted: false })).toEqual({
      done: 2,
      misses: 0,
      hint: true,
      hinted: true,
    });
  });
});
