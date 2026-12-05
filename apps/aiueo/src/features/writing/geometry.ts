/**
 * 획 경로 계산. 좌표는 모두 획 데이터와 같은 109×109 상자 기준이다.
 * 화면 배치(getTotalLength 등)에 기대지 않아 테스트에서 그대로 쓸 수 있다.
 */
export type Point = { x: number; y: number };

/** 곡선 하나를 몇 개의 점으로 나눌지. 획 판정에는 이 정도면 충분하다. */
const CURVE_STEPS = 12;

function cubic(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

/**
 * SVG 경로(`d`)를 점 목록으로 바꾼다. KanjiVG 히라가나가 쓰는 명령(M, C, S, L과 소문자 상대 명령)을
 * 읽고, 모르는 명령이 나오면 예외를 던진다.
 */
export function samplePath(d: string): Point[] {
  const tokens = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  const points: Point[] = [];
  let index = 0;
  let command = '';
  let current: Point = { x: 0, y: 0 };
  let lastControl = null as Point | null;

  const number = () => {
    const token = tokens[index];
    index += 1;
    const value = Number(token);
    if (token === undefined || Number.isNaN(value)) {
      throw new Error(`획 경로를 읽을 수 없다: ${d.slice(0, 24)}`);
    }
    return value;
  };
  const pair = (relative: boolean): Point => {
    const x = number();
    const y = number();
    return relative ? { x: current.x + x, y: current.y + y } : { x, y };
  };
  const curve = (c1: Point, c2: Point, end: Point) => {
    for (let step = 1; step <= CURVE_STEPS; step += 1) {
      points.push(cubic(current, c1, c2, end, step / CURVE_STEPS));
    }
    lastControl = c2;
    current = end;
  };

  while (index < tokens.length) {
    const token = tokens[index] as string;
    if (/[A-Za-z]/.test(token)) {
      command = token;
      index += 1;
    }
    const relative = command === command.toLowerCase();
    switch (command.toUpperCase()) {
      case 'M':
        current = pair(relative);
        points.push(current);
        lastControl = null;
        // M 뒤에 이어지는 좌표는 L로 읽는다(SVG 규칙).
        command = relative ? 'l' : 'L';
        break;
      case 'L':
        current = pair(relative);
        points.push(current);
        lastControl = null;
        break;
      case 'C': {
        const c1 = pair(relative);
        const c2 = pair(relative);
        curve(c1, c2, pair(relative));
        break;
      }
      case 'S': {
        const reflected: Point = lastControl
          ? { x: 2 * current.x - lastControl.x, y: 2 * current.y - lastControl.y }
          : current;
        const c2 = pair(relative);
        curve(reflected, c2, pair(relative));
        break;
      }
      default:
        throw new Error(`지원하지 않는 획 경로 명령: ${command || token}`);
    }
  }
  return points;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function polylineLength(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += distance(points[i - 1] as Point, points[i] as Point);
  }
  return total;
}

/** 선을 따라 같은 간격으로 `count`개 점을 다시 찍는다. 점 하나(톡 찍기)면 그 점을 되풀이한다. */
export function resample(points: readonly Point[], count: number): Point[] {
  const first = points[0];
  if (!first) {
    return [];
  }
  const total = polylineLength(points);
  if (total === 0 || points.length === 1) {
    return Array.from({ length: count }, () => ({ ...first }));
  }
  const step = total / (count - 1);
  const result: Point[] = [{ ...first }];
  let travelled = 0;
  let target = step;
  for (let i = 1; i < points.length && result.length < count - 1; i += 1) {
    const a = points[i - 1] as Point;
    const b = points[i] as Point;
    const segment = distance(a, b);
    while (segment > 0 && travelled + segment >= target && result.length < count - 1) {
      const t = (target - travelled) / segment;
      result.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      target += step;
    }
    travelled += segment;
  }
  result.push({ ...(points[points.length - 1] as Point) });
  return result;
}
