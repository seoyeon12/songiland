import { MISS_TEXT, type StrokeVerdict } from './judge';

/**
 * 한 글자 쓰기 연습의 진행(기획서 6.2).
 * ① 획순 보기 → ② 흐린 안내선 위에 따라 쓰기 → ③ 안내선 없이 쓰기.
 * 틀리면 그 획만 다시 쓰고, 같은 획을 두 번 틀리면 그 획 힌트 애니메이션을 보여 준다.
 * 숙련도에는 ③을 끝까지 썼을 때 한 번만 남긴다(실수 없이 썼으면 맞음).
 */
export type PracticeStep = 'watch' | 'trace' | 'free';

export const PRACTICE_STEPS: readonly PracticeStep[] = ['watch', 'trace', 'free'];

/** 같은 획을 이만큼 틀리면 힌트를 보여 준다. */
export const HINT_AFTER_MISSES = 2;

export type PracticeState = {
  step: PracticeStep;
  strokeCount: number;
  /** 지금 써야 할 획(0부터). `strokeCount`면 다 썼다. */
  stroke: number;
  /** 지금 획을 틀린 횟수. */
  misses: number;
  /** 힌트로 보여 줄 획. 다시 그리려면 `hintKey`가 바뀐다. */
  hint: number | null;
  hintKey: number;
  /** ③에서 틀리거나 힌트를 본 횟수. 0이면 실수 없이 썼다. */
  freeMistakes: number;
  /** ③을 끝까지 쓴 결과. 이 값이 처음 생길 때 숙련도에 남긴다. */
  freeResult: 'clean' | 'mistakes' | null;
  /** 화면에 보여 주고 읽어 줄 말. */
  message: string;
  /** 같은 말이 다시 나와도 읽어 주도록 바뀌는 값. */
  messageKey: number;
};

export type PracticeAction =
  | { type: 'step'; step: PracticeStep }
  | { type: 'stroke'; verdict: StrokeVerdict }
  | { type: 'hint' }
  | { type: 'again' };

const STEP_START_TEXT: Record<PracticeStep, string> = {
  watch: '획순을 보고 따라 써 봐요.',
  trace: '흐린 글자 위에 1번 획부터 따라 써요.',
  free: '이번에는 안내선 없이 써요.',
};

export function startPractice(strokeCount: number, step: PracticeStep = 'watch'): PracticeState {
  return {
    step,
    strokeCount,
    stroke: 0,
    misses: 0,
    hint: null,
    hintKey: 0,
    freeMistakes: 0,
    freeResult: null,
    message: STEP_START_TEXT[step],
    messageKey: 0,
  };
}

export function isStepDone(state: PracticeState): boolean {
  return state.step !== 'watch' && state.stroke >= state.strokeCount;
}

function say(state: PracticeState, message: string): PracticeState {
  return { ...state, message, messageKey: state.messageKey + 1 };
}

function restartStep(state: PracticeState, step: PracticeStep): PracticeState {
  return say(
    {
      ...state,
      step,
      stroke: 0,
      misses: 0,
      hint: null,
      freeMistakes: 0,
    },
    STEP_START_TEXT[step],
  );
}

export function practiceReducer(state: PracticeState, action: PracticeAction): PracticeState {
  switch (action.type) {
    case 'step':
      return restartStep(state, action.step);
    case 'again':
      return restartStep(state, state.step);
    case 'hint':
      if (state.step === 'watch' || isStepDone(state)) {
        return state;
      }
      return say(
        {
          ...state,
          hint: state.stroke,
          hintKey: state.hintKey + 1,
          freeMistakes: state.freeMistakes + (state.step === 'free' ? 1 : 0),
        },
        `${state.stroke + 1}번 획은 이렇게 써요.`,
      );
    case 'stroke': {
      if (state.step === 'watch' || isStepDone(state)) {
        return state;
      }
      if (!action.verdict.ok) {
        const misses = state.misses + 1;
        const showHint = misses >= HINT_AFTER_MISSES;
        return say(
          {
            ...state,
            misses,
            hint: showHint ? state.stroke : state.hint,
            hintKey: showHint ? state.hintKey + 1 : state.hintKey,
            freeMistakes: state.freeMistakes + (state.step === 'free' ? 1 : 0),
          },
          `${MISS_TEXT[action.verdict.miss]}${showHint ? ' 힌트를 보고 다시 써요.' : ''}`,
        );
      }
      const stroke = state.stroke + 1;
      const next = { ...state, stroke, misses: 0, hint: null };
      if (stroke < state.strokeCount) {
        return say(next, `좋아요! 다음은 ${stroke + 1}번 획.`);
      }
      if (state.step === 'trace') {
        return say(next, '다 썼어요! 이제 안내선 없이 써 봐요.');
      }
      const result = state.freeMistakes === 0 ? 'clean' : 'mistakes';
      return say(
        { ...next, freeResult: state.freeResult ?? result },
        result === 'clean' ? '완벽해요! 실수 없이 썼어요.' : '다 썼어요! 다음엔 실수 없이 써 봐요.',
      );
    }
  }
}
