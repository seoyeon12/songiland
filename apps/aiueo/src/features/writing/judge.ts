import {
  distance,
  distanceToPolyline,
  polylineLength,
  resample,
  strokePoints,
  type Point,
} from './geometry';

/**
 * 획 판정(기획서 6.2). 획마다 느슨하게 본다. 목표는 순서와 방향이고, 글씨 모양은 정밀하게 채점하지 않는다.
 *
 * 허용치는 109칸 좌표 기준이다. 320px 휴대폰에서 쓰기 칸은 약 288px이라 1칸이 약 2.6px이고,
 * 손가락 끝 폭(약 50px)이 19칸쯤이다. 2026-11-30 개발자 결정으로 "느슨"에서 시작하고, 실제
 * 손가락으로 써 보며 이 상수만 조정한다(기획서 13장).
 *
 * 한 문자 안에서 가장 가까운 두 획(き·ま의 가로획)이 19칸 떨어져 있다. 경로 거리 허용치가 그보다
 * 작아야 순서를 바꿔 쓴 획이 그대로는 통과하지 않는다.
 */
export const JUDGE = {
  /** 시작점이 기준 획의 시작점에서 이 안에 있어야 한다(≈58px). */
  startTolerance: 22,
  /** 끝점은 삐침·날림으로 더 흔들리므로 조금 더 봐준다(≈74px). */
  endTolerance: 28,
  /** 쓴 획과 기준 획 사이의 평균 거리(≈37px). */
  pathTolerance: 14,
  /** 쓴 획의 길이는 기준 획의 이 배수 안이어야 한다. 점만 찍거나 한참 더 긋는 것을 거른다. */
  minLengthRatio: 0.4,
  maxLengthRatio: 2.5,
  /** 비교할 때 두 획을 이만큼의 점으로 고르게 다시 찍는다. */
  samples: 33,
} as const;

/** 이보다 짧게 움직인 입력은 획이 아니라 실수로 닿은 것으로 보고 판정하지 않는다. */
export const MIN_STROKE_LENGTH = 3;

/** `order`는 지금 획 대신 뒤에 쓸 획을 먼저 쓴 경우다(`judgeStrokeInOrder`만 돌려준다). */
export type StrokeFault = 'order' | 'short' | 'long' | 'direction' | 'start' | 'end' | 'path';

export type StrokeVerdict = { ok: true } | { ok: false; fault: StrokeFault };

function pairedDistance(a: readonly Point[], b: readonly Point[]): number {
  let total = 0;
  for (let index = 0; index < a.length; index += 1) {
    total += distance(a[index] as Point, b[index] as Point);
  }
  return total / a.length;
}

function meanDistanceTo(points: readonly Point[], line: readonly Point[]): number {
  let total = 0;
  for (const point of points) {
    total += distanceToPolyline(point, line);
  }
  return total / points.length;
}

/**
 * 쓴 획(`drawn`, 109칸 좌표의 점 목록)을 기준 획(`reference`, 쓰는 방향대로)과 견준다.
 * 틀리면 가장 먼저 걸린 까닭 하나를 돌려준다. 보는 순서는 길이 → 방향 → 시작점 → 끝점 → 경로다.
 * 방향을 자리보다 먼저 봐야 거꾸로 쓴 획에 "방향이 달라요"라고 알려 줄 수 있다.
 */
export function judgeStroke(drawn: readonly Point[], reference: readonly Point[]): StrokeVerdict {
  const drawnLength = polylineLength(drawn);
  const referenceLength = polylineLength(reference);
  if (drawn.length < 2 || drawnLength < referenceLength * JUDGE.minLengthRatio) {
    return { ok: false, fault: 'short' };
  }
  if (drawnLength > referenceLength * JUDGE.maxLengthRatio) {
    return { ok: false, fault: 'long' };
  }

  const mine = resample(drawn, JUDGE.samples);
  const model = resample(reference, JUDGE.samples);

  // 진행 방향: 같은 비율 지점끼리 댔을 때, 바로 댄 쪽이 거꾸로 댄 쪽보다 기준에 가까워야 한다.
  // 고리나 꺾임이 있는 획도 한 가지 방법으로 볼 수 있고, 끝의 삐침을 빼먹어도 흔들리지 않는다.
  if (pairedDistance(mine, model) > pairedDistance([...mine].reverse(), model)) {
    return { ok: false, fault: 'direction' };
  }
  if (distance(mine[0] as Point, model[0] as Point) > JUDGE.startTolerance) {
    return { ok: false, fault: 'start' };
  }
  if (distance(mine.at(-1) as Point, model.at(-1) as Point) > JUDGE.endTolerance) {
    return { ok: false, fault: 'end' };
  }
  // 경로와의 평균 거리: 쓴 획이 기준에서 벗어났는지와, 기준의 일부를 건너뛰었는지를 함께 본다.
  // 가장 가까운 점까지의 거리라서 쓰는 속도가 고르지 않아도 달라지지 않는다.
  const off = Math.max(meanDistanceTo(mine, model), meanDistanceTo(model, mine));
  if (off > JUDGE.pathTolerance) {
    return { ok: false, fault: 'path' };
  }
  return { ok: true };
}

/** 쓴 획을 획 경로(SVG `d`)와 견준다. */
export function judgeStrokePath(drawn: readonly Point[], path: string): StrokeVerdict {
  return judgeStroke(drawn, strokePoints(path));
}

/**
 * 한 문자의 `index`번째 획(0부터)으로 쓴 획을 판정한다. 틀렸는데 뒤에 쓸 획과는 맞으면 `order`로 알려 준다.
 * 순서를 익히는 것이 쓰기의 목표라서 "자리가 달라요"보다 "순서가 달라요"가 더 쓸모 있다.
 */
export function judgeStrokeInOrder(
  drawn: readonly Point[],
  paths: readonly string[],
  index: number,
): StrokeVerdict {
  const path = paths[index];
  if (path === undefined) {
    return { ok: false, fault: 'path' };
  }
  const verdict = judgeStrokePath(drawn, path);
  if (verdict.ok) {
    return verdict;
  }
  const later = paths.slice(index + 1).some((next) => judgeStrokePath(drawn, next).ok);
  return later ? { ok: false, fault: 'order' } : verdict;
}
