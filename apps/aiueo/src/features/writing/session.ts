import type { KanaChar } from '../../data/kana';
import { masteryLevel, type MasteryMap } from '../../progress/mastery';
import { pickQuizKana, QUIZ_LENGTH } from '../quiz/questions';

/**
 * 쓰기 한 판의 구성(기획서 6.2, 2026-11-30 개발자 결정).
 *
 * - 한 판은 퀴즈와 같은 규칙으로 최대 10자. 범위가 넘치면 쓰기 숙련도 기준으로 복습일이 된 문자 →
 *   아직 써 보지 않은 문자 → 나머지(낮은 상자부터) 순으로 고른다.
 * - 문자마다 ① 획순 보기 → ② 안내선 따라 쓰기 → ③ 안내선 없이 쓰기. 쓰기 숙련도가
 *   `SKIP_GUIDED_LEVEL`단계 이상이면 ③부터 한다.
 * - 같은 획을 `MISSES_BEFORE_HINT`번 틀리면 그 획의 힌트를 보여 준다.
 * - ③을 힌트 없이 끝내면 맞음, 힌트를 봤으면 틀림으로 쓰기 숙련도에 기록한다(획마다 한 번 실수는 봐준다).
 */
export const WRITE_LENGTH = QUIZ_LENGTH;

/** 쓰기 숙련도가 이 단계 이상이면 ①②를 건너뛰고 ③부터 쓴다. */
export const SKIP_GUIDED_LEVEL = 3;

/** 같은 획을 이만큼 틀리면 그 획의 힌트 애니메이션을 보여 준다. */
export const MISSES_BEFORE_HINT = 2;

/** ① 획순 보기, ② 안내선 따라 쓰기, ③ 안내선 없이 쓰기. */
export type WriteStage = 'watch' | 'trace' | 'write';

const ALL_STAGES: readonly WriteStage[] = ['watch', 'trace', 'write'];

/** 이 숙련도의 문자가 거칠 단계. */
export function stagesFor(level: number): readonly WriteStage[] {
  return level >= SKIP_GUIDED_LEVEL ? ['write'] : ALL_STAGES;
}

export type WritePlan = {
  /** 섞기 시드. 주소에 들어간다. */
  seed: number;
  /** 쓰기 숙련도. */
  mastery: MasteryMap;
  /** 오늘(`YYYY-MM-DD`). */
  today: string;
};

export type WriteItem = { kana: KanaChar; stages: readonly WriteStage[] };

/** 이번 판에 쓸 문자와 문자별 단계. 시작할 때 한 번 만들고 끝날 때까지 고정한다. */
export function buildWriteSession(kana: readonly KanaChar[], plan: WritePlan): WriteItem[] {
  return pickQuizKana(kana, plan).map((item) => ({
    kana: item,
    stages: stagesFor(masteryLevel(plan.mastery[item.id])),
  }));
}

/** 한 단계 안에서 획을 쓰는 진도. */
export type StrokeProgress = {
  /** 통과한 획 수. 다음에 쓸 획의 번호이기도 하다(0부터). */
  done: number;
  /** 지금 획을 틀린 횟수. */
  misses: number;
  /** 지금 획의 힌트를 보여 주고 있다. */
  hint: boolean;
  /** 이 단계에서 힌트를 한 번이라도 봤다. ③에서는 이 문자가 틀림이 된다. */
  hinted: boolean;
};

export const NO_STROKES: StrokeProgress = { done: 0, misses: 0, hint: false, hinted: false };

/** 획 하나를 판정한 뒤의 진도. 맞으면 다음 획으로, 틀리면 그 획만 다시(두 번째부터 힌트). */
export function afterStroke(progress: StrokeProgress, ok: boolean): StrokeProgress {
  if (ok) {
    return { done: progress.done + 1, misses: 0, hint: false, hinted: progress.hinted };
  }
  const misses = progress.misses + 1;
  const hint = progress.hint || misses >= MISSES_BEFORE_HINT;
  return { done: progress.done, misses, hint, hinted: progress.hinted || hint };
}

/** 학습자가 힌트를 직접 청했다. */
export function withHint(progress: StrokeProgress): StrokeProgress {
  return { ...progress, hint: true, hinted: true };
}
