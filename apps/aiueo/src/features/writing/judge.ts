import { distance, polylineLength, resample, samplePath, type Point } from './geometry';

/**
 * 획 판정(기획서 6.2). 글씨 모양을 정밀하게 채점하지 않고, 순서와 방향을 익혔는지만 느슨하게 본다.
 * 허용 오차는 109×109 상자 기준이며, 실제 손가락 입력으로 조정할 수 있게 여기에 모아 둔다(13장).
 */
export const TOLERANCE = {
  /** 시작점이 이만큼 안에 있어야 한다(상자 폭의 약 18%). */
  start: 20,
  /** 끝점이 이만큼 안에 있어야 한다. */
  end: 24,
  /** 같은 간격으로 찍은 점끼리의 평균 거리. 진행 방향과 대강의 모양을 함께 본다. */
  mean: 15,
  /** 그은 길이가 원래 획 길이의 이 비율보다 짧으면 "짧아요". */
  minLengthRatio: 0.35,
  /**
   * 시작점→끝점 거리가 이보다 긴 획은 그은 방향이 원래 방向과 90도 넘게 어긋나면 틀린다.
   * 짧은 획은 시작·끝 허용 범위가 획보다 커서, 이 검사가 없으면 거꾸로 그어도 맞는다.
   */
  directionChord: 12,
} as const;

/** 비교할 때 획마다 다시 찍는 점 수. */
const SAMPLES = 24;

export type StrokeMiss = 'order' | 'reversed' | 'start' | 'short' | 'end' | 'shape';

export type StrokeVerdict = { ok: true } | { ok: false; miss: StrokeMiss };

/** 판정에 쓰려고 미리 계산해 둔 획. */
export type PreparedStroke = { points: Point[]; length: number };

export function prepareStrokes(paths: readonly string[]): PreparedStroke[] {
  return paths.map((path) => {
    const points = samplePath(path);
    return { points: resample(points, SAMPLES), length: polylineLength(points) };
  });
}

function meanDistance(a: readonly Point[], b: readonly Point[]): number {
  let total = 0;
  for (let i = 0; i < a.length; i += 1) {
    total += distance(a[i] as Point, b[i] as Point);
  }
  return total / a.length;
}

function sameDirection(drawn: readonly Point[], target: readonly Point[]): boolean {
  const t0 = target[0] as Point;
  const t1 = target[target.length - 1] as Point;
  if (distance(t0, t1) < TOLERANCE.directionChord) {
    return true;
  }
  const d0 = drawn[0] as Point;
  const d1 = drawn[drawn.length - 1] as Point;
  return (d1.x - d0.x) * (t1.x - t0.x) + (d1.y - d0.y) * (t1.y - t0.y) > 0;
}

function fits(drawn: readonly Point[], target: readonly Point[]): boolean {
  return (
    sameDirection(drawn, target) &&
    distance(drawn[0] as Point, target[0] as Point) <= TOLERANCE.start &&
    distance(drawn[drawn.length - 1] as Point, target[target.length - 1] as Point) <=
      TOLERANCE.end &&
    meanDistance(drawn, target) <= TOLERANCE.mean
  );
}

/**
 * `index`번째(0부터) 획으로 그은 선을 판정한다. 틀리면 가장 도움이 되는 이유 하나를 돌려준다.
 * 반대로 그었는지, 다른(뒤) 획을 먼저 그었는지를 먼저 보고, 그다음 시작점·길이·끝점·모양 순이다.
 */
export function judgeStroke(
  drawn: readonly Point[],
  strokes: readonly PreparedStroke[],
  index: number,
): StrokeVerdict {
  const expected = strokes[index];
  if (!expected || drawn.length === 0) {
    return { ok: false, miss: 'shape' };
  }
  const line = resample(drawn, SAMPLES);
  const target = expected.points;
  const longEnough = polylineLength(drawn) >= expected.length * TOLERANCE.minLengthRatio;

  if (longEnough && fits(line, target)) {
    return { ok: true };
  }
  if (fits(line, [...target].reverse())) {
    return { ok: false, miss: 'reversed' };
  }
  if (strokes.slice(index + 1).some((later) => fits(line, later.points))) {
    return { ok: false, miss: 'order' };
  }
  if (distance(line[0] as Point, target[0] as Point) > TOLERANCE.start) {
    return { ok: false, miss: 'start' };
  }
  if (!longEnough) {
    return { ok: false, miss: 'short' };
  }
  if (distance(line[line.length - 1] as Point, target[target.length - 1] as Point) > TOLERANCE.end) {
    return { ok: false, miss: 'end' };
  }
  return { ok: false, miss: 'shape' };
}

/** 틀린 이유를 학습자에게 보여 줄 말. */
export const MISS_TEXT: Record<StrokeMiss, string> = {
  order: '획 순서가 달라요. 다른 획을 먼저 써요.',
  reversed: '방향이 반대예요. 시작점에서부터 그어요.',
  start: '시작 위치가 달라요.',
  short: '조금 더 길게 그어요.',
  end: '끝나는 위치가 달라요.',
  shape: '모양이 조금 달라요. 한 번 더!',
};
