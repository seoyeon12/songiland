/**
 * 획 경로 기하(기획서 6.2). DOM 없이 계산한다. jsdom에는 `getTotalLength`·`getPointAtLength`가 없어서
 * 판정과 테스트가 모두 이 순수 함수에 기대야 한다.
 *
 * 획 데이터의 경로 명령은 46자 104획 모두 `M`(절대 이동)과 `c`(상대 3차 베지어)뿐이다.
 * 다른 명령이 들어오면 조용히 틀린 점을 내지 않고 바로 실패한다(데이터를 다시 만들 때 걸린다).
 */
export type Point = { x: number; y: number };

/** 3차 베지어 한 구간. 절대 좌표. */
export type Cubic = readonly [Point, Point, Point, Point];

const TOKEN = /[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g;

/** 곡선 한 구간을 이만큼 잘라 꺾은선으로 만든다. 109칸 좌표에서 오차가 0.1칸 아래다. */
const STEPS_PER_CURVE = 12;

/** SVG 경로(`M x,y c …`)를 절대 좌표 베지어 구간으로 푼다. */
export function parseStrokePath(path: string): Cubic[] {
  const tokens = path.match(TOKEN) ?? [];
  const curves: Cubic[] = [];
  let at: Point | null = null;
  let index = 0;

  const isNumber = (token: string | undefined) => token !== undefined && !/^[A-Za-z]$/.test(token);
  const take = (count: number): number[] => {
    const values = tokens.slice(index, index + count).map(Number);
    if (values.length < count || values.some((value) => !Number.isFinite(value))) {
      throw new Error(`획 경로의 좌표가 모자란다: ${path.slice(0, 24)}`);
    }
    index += count;
    return values;
  };

  while (index < tokens.length) {
    const command = tokens[index];
    index += 1;
    if (command === 'M') {
      const [x, y] = take(2) as [number, number];
      at = { x, y };
    } else if (command === 'c') {
      if (!at) {
        throw new Error(`획 경로가 M으로 시작하지 않는다: ${path.slice(0, 24)}`);
      }
      // 숫자가 이어지는 동안 같은 명령을 되풀이한다(`c a b c d e f g h i j k l`).
      do {
        const [x1, y1, x2, y2, x, y] = take(6) as [number, number, number, number, number, number];
        const start: Point = at;
        const end = { x: start.x + x, y: start.y + y };
        curves.push([
          start,
          { x: start.x + x1, y: start.y + y1 },
          { x: start.x + x2, y: start.y + y2 },
          end,
        ]);
        at = end;
      } while (isNumber(tokens[index]));
    } else {
      throw new Error(`모르는 획 경로 명령 "${command}": ${path.slice(0, 24)}`);
    }
  }
  if (curves.length === 0) {
    throw new Error(`획 경로에 곡선이 없다: ${path.slice(0, 24)}`);
  }
  return curves;
}

function cubicAt([p0, p1, p2, p3]: Cubic, t: number): Point {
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

const strokeCache = new Map<string, readonly Point[]>();

/** 획 경로를 쓰는 방향대로 따라간 꺾은선. 같은 경로는 한 번만 계산한다. */
export function strokePoints(path: string): readonly Point[] {
  const cached = strokeCache.get(path);
  if (cached) {
    return cached;
  }
  const points: Point[] = [];
  for (const curve of parseStrokePath(path)) {
    for (let step = points.length === 0 ? 0 : 1; step <= STEPS_PER_CURVE; step += 1) {
      points.push(cubicAt(curve, step / STEPS_PER_CURVE));
    }
  }
  strokeCache.set(path, points);
  return points;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** 꺾은선 길이. */
export function polylineLength(points: readonly Point[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    length += distance(points[index - 1] as Point, points[index] as Point);
  }
  return length;
}

/** 획 경로의 길이(109칸 좌표). 애니메이션 시간과 판정의 길이 비교에 쓴다. */
export function strokeLength(path: string): number {
  return polylineLength(strokePoints(path));
}

/**
 * 꺾은선을 길이 기준으로 고르게 나눈 `count`개의 점으로 다시 찍는다(처음과 끝 포함).
 * 손가락은 빠른 곳에서 점이 듬성하고 느린 곳에서 촘촘하다. 비교 전에 간격을 맞춘다.
 */
export function resample(points: readonly Point[], count: number): Point[] {
  const first = points[0];
  if (!first || count < 2) {
    return first ? [first] : [];
  }
  const total = polylineLength(points);
  if (total === 0) {
    return Array.from({ length: count }, () => ({ ...first }));
  }
  const result: Point[] = [];
  let segment = 1;
  let walked = 0;
  for (let index = 0; index < count; index += 1) {
    const target = (total * index) / (count - 1);
    while (segment < points.length - 1) {
      const step = distance(points[segment - 1] as Point, points[segment] as Point);
      if (walked + step >= target) {
        break;
      }
      walked += step;
      segment += 1;
    }
    const from = points[segment - 1] as Point;
    const to = points[segment] as Point;
    const step = distance(from, to);
    const t = step > 0 ? Math.min(1, Math.max(0, (target - walked) / step)) : 0;
    result.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  }
  return result;
}

/** 점에서 선분까지의 거리. */
function distanceToSegment(point: Point, from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    return distance(point, from);
  }
  const t = Math.min(
    1,
    Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared),
  );
  return distance(point, { x: from.x + dx * t, y: from.y + dy * t });
}

/** 점에서 꺾은선까지의 가장 가까운 거리. */
export function distanceToPolyline(point: Point, line: readonly Point[]): number {
  const first = line[0];
  if (!first) {
    return Infinity;
  }
  let nearest = distance(point, first);
  for (let index = 1; index < line.length; index += 1) {
    nearest = Math.min(
      nearest,
      distanceToSegment(point, line[index - 1] as Point, line[index] as Point),
    );
  }
  return nearest;
}

/** 화면에서 쓰기 칸이 차지하는 자리(`getBoundingClientRect()`의 일부). */
export type ScreenBox = { left: number; top: number; width: number; height: number };

/**
 * 화면 좌표(`clientX`, `clientY`)를 획 좌표(`0 0 size size`)로 바꾼다.
 * SVG 기본값(`preserveAspectRatio="xMidYMid meet"`)처럼 칸이 정사각형이 아니면 짧은 변에 맞추고
 * 가운데에 둔다. 칸 밖의 점은 0보다 작거나 `size`보다 큰 값으로 그대로 나온다.
 */
export function toStrokeSpace(client: Point, box: ScreenBox, size: number): Point {
  const scale = Math.min(box.width, box.height) / size;
  if (!(scale > 0)) {
    return { x: 0, y: 0 };
  }
  const left = box.left + (box.width - size * scale) / 2;
  const top = box.top + (box.height - size * scale) / 2;
  return { x: (client.x - left) / scale, y: (client.y - top) / scale };
}

/** 획 좌표를 화면 좌표로. `toStrokeSpace`의 반대이고 e2e가 획을 따라 그릴 때 쓴다. */
export function toScreenSpace(point: Point, box: ScreenBox, size: number): Point {
  const scale = Math.min(box.width, box.height) / size;
  const left = box.left + (box.width - size * scale) / 2;
  const top = box.top + (box.height - size * scale) / 2;
  return { x: left + point.x * scale, y: top + point.y * scale };
}
