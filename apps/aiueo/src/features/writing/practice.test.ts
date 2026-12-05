import { practiceReducer, startPractice, isStepDone, type PracticeAction, type PracticeState } from './practice';

const ok: PracticeAction = { type: 'stroke', verdict: { ok: true } };
const miss: PracticeAction = { type: 'stroke', verdict: { ok: false, miss: 'reversed' } };

function run(state: PracticeState, actions: PracticeAction[]) {
  return actions.reduce(practiceReducer, state);
}

describe('writing practice', () => {
  it('starts by watching the stroke order and ignores strokes until writing', () => {
    const state = startPractice(3);
    expect(state.step).toBe('watch');
    expect(practiceReducer(state, ok)).toBe(state);
  });

  it('moves to the next stroke only when the stroke is right', () => {
    let state = run(startPractice(3), [{ type: 'step', step: 'trace' }, ok]);
    expect(state.stroke).toBe(1);
    expect(state.message).toContain('2번 획');
    state = practiceReducer(state, miss);
    expect(state).toMatchObject({ stroke: 1, misses: 1, hint: null });
    expect(state.message).toContain('방향이 반대');
  });

  it('shows a hint for the stroke missed twice and clears it once that stroke is right', () => {
    let state = run(startPractice(2), [{ type: 'step', step: 'trace' }, miss, miss]);
    expect(state).toMatchObject({ stroke: 0, misses: 2, hint: 0 });
    const key = state.hintKey;
    state = practiceReducer(state, miss);
    expect(state.hintKey).toBe(key + 1);
    state = practiceReducer(state, ok);
    expect(state).toMatchObject({ stroke: 1, misses: 0, hint: null });
  });

  it('finishes tracing without a mastery result', () => {
    const state = run(startPractice(2), [{ type: 'step', step: 'trace' }, ok, ok]);
    expect(isStepDone(state)).toBe(true);
    expect(state.freeResult).toBeNull();
    expect(practiceReducer(state, ok)).toBe(state);
  });

  it('marks writing without guides as clean only with no misses or hints', () => {
    const free = run(startPractice(2), [{ type: 'step', step: 'free' }]);
    expect(run(free, [ok, ok]).freeResult).toBe('clean');
    expect(run(free, [ok, miss, ok]).freeResult).toBe('mistakes');
    expect(run(free, [{ type: 'hint' }, ok, ok]).freeResult).toBe('mistakes');
  });

  it('keeps the first result when writing again', () => {
    const first = run(startPractice(1), [{ type: 'step', step: 'free' }, miss, ok]);
    const again = run(first, [{ type: 'again' }, ok]);
    expect(again.freeResult).toBe('mistakes');
    expect(again.message).toContain('완벽해요');
  });

  it('does not count hints while tracing', () => {
    const state = run(startPractice(1), [{ type: 'step', step: 'trace' }, { type: 'hint' }]);
    expect(state).toMatchObject({ hint: 0, freeMistakes: 0 });
  });
});
