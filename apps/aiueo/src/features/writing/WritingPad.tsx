import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { STROKE_VIEW_BOX } from '../../data/strokes';
import {
  distance,
  polylineLength,
  strokeLength,
  strokePoints,
  toStrokeSpace,
  type Point,
  type ScreenBox,
} from './geometry';
import { MIN_STROKE_LENGTH } from './judge';
import type { WriteStage } from './session';
import './writing.css';

export type WritingPadProps = {
  /** 문자의 획 경로(SVG `d`)를 쓰는 순서대로. */
  strokes: readonly string[];
  stage: WriteStage;
  /** 통과한 획. 학습자가 쓴 그대로 남긴다. */
  inks: readonly (readonly Point[])[];
  /** 방금 틀린 획. 붉게 보였다가 사라진다. `id`가 바뀌면 다시 보여 준다. */
  rejected: { id: number; points: readonly Point[] } | null;
  /** 힌트로 보여 줄 획(0부터). `id`가 바뀌면 애니메이션을 다시 튼다. */
  hint: { stroke: number; id: number } | null;
  /** 다 쓴 뒤 본보기를 겹쳐 보여 준다. */
  compare: boolean;
  /** 지금 쓸 수 있는가. */
  writable: boolean;
  /** 바뀌면 ①의 획순 애니메이션을 처음부터 다시 튼다. */
  replay: number;
  /** 모션 줄이기. 애니메이션 없이 획 번호와 순서만 보여 준다. */
  still: boolean;
  /** 화면 읽기 프로그램에 읽어 줄 쓰기 칸 설명. */
  label: string;
  /** 획 하나를 다 썼다(손을 뗐다). 점은 109칸 좌표다. */
  onStroke: (points: Point[]) => void;
};

/** ① 획순 애니메이션: 획 길이 1칸마다 이만큼(ms), 너무 짧거나 길지 않게 자른다. */
const DRAW_MS_PER_UNIT = 6;
const DRAW_MS_MIN = 350;
const DRAW_MS_MAX = 1100;
/** 획과 획 사이에 쉬는 시간(ms). */
const DRAW_GAP_MS = 250;

function drawMs(path: string): number {
  return Math.round(
    Math.min(DRAW_MS_MAX, Math.max(DRAW_MS_MIN, strokeLength(path) * DRAW_MS_PER_UNIT)),
  );
}

/** ①에서 획마다 언제부터 얼마 동안 그릴지. 앞 획이 끝나고 잠깐 쉰 뒤 다음 획을 그린다. */
function drawTimings(strokes: readonly string[]): Array<{ delay: number; duration: number }> {
  const timings: Array<{ delay: number; duration: number }> = [];
  let delay = 0;
  for (const path of strokes) {
    const duration = drawMs(path);
    timings.push({ delay, duration });
    delay += duration + DRAW_GAP_MS;
  }
  return timings;
}

/** 획 번호를 둘 자리. 시작점에서 획이 나아가는 반대쪽으로 조금 물러나 획을 가리지 않게 한다. */
function numberSpot(path: string): Point {
  const points = strokePoints(path);
  const start = points[0] as Point;
  const ahead = points.find((point) => distance(point, start) >= 4) ?? (points.at(-1) as Point);
  const reach = distance(ahead, start) || 1;
  const clamp = (value: number) => Math.min(STROKE_VIEW_BOX - 6, Math.max(6, value));
  return {
    x: clamp(start.x - ((ahead.x - start.x) / reach) * 7),
    y: clamp(start.y - ((ahead.y - start.y) / reach) * 7),
  };
}

function polyline(points: readonly Point[]): string {
  return points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
}

function StrokeNumber({ path, number, style }: { path: string; number: number; style?: CSSProperties }) {
  const spot = numberSpot(path);
  return (
    <g className="pad__number" style={style} aria-hidden>
      <circle cx={spot.x} cy={spot.y} r={4.6} />
      <text x={spot.x} y={spot.y} dy="0.36em" textAnchor="middle">
        {number}
      </text>
    </g>
  );
}

/**
 * 쓰기 칸(기획서 6.2). SVG와 Pointer Events만 쓴다.
 * 좌표는 획 데이터와 같은 `0 0 109 109`이고, 화면 좌표는 `toStrokeSpace`로 바꾼다.
 * 칸 안에서는 `touch-action: none`이라 손가락으로 써도 화면이 밀리지 않는다.
 */
export function WritingPad({
  strokes,
  stage,
  inks,
  rejected,
  hint,
  compare,
  writable,
  replay,
  still,
  label,
  onStroke,
}: WritingPadProps) {
  /** 지금 쓰고 있는 획. 손을 떼면 `onStroke`로 넘기고 비운다. */
  const [live, setLive] = useState<Point[] | null>(null);
  const active = useRef<{ pointer: number; box: ScreenBox; points: Point[] } | null>(null);

  function locate(event: PointerEvent<SVGSVGElement>, box: ScreenBox): Point {
    return toStrokeSpace({ x: event.clientX, y: event.clientY }, box, STROKE_VIEW_BOX);
  }

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    // 한 번에 한 손가락만 받는다. 마우스는 왼쪽 버튼만.
    if (!writable || active.current || (event.pointerType === 'mouse' && event.button !== 0)) {
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    try {
      // 칸 밖으로 나가도 이 획이 끝날 때까지 이벤트를 계속 받는다.
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // 이미 끝난 포인터면 잡을 수 없다. 칸 안에서만 받으면 된다.
    }
    const points = [locate(event, box)];
    active.current = { pointer: event.pointerId, box, points };
    setLive(points);
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    const stroke = active.current;
    if (!stroke || stroke.pointer !== event.pointerId) {
      return;
    }
    const point = locate(event, stroke.box);
    // 제자리에서 떨리는 점은 버린다.
    if (distance(point, stroke.points.at(-1) as Point) < 0.4) {
      return;
    }
    stroke.points.push(point);
    setLive([...stroke.points]);
  }

  function finish(event: PointerEvent<SVGSVGElement>, commit: boolean) {
    const stroke = active.current;
    if (!stroke || stroke.pointer !== event.pointerId) {
      return;
    }
    active.current = null;
    setLive(null);
    // 살짝 닿기만 한 입력은 획으로 치지 않는다(틀린 횟수에도 넣지 않는다).
    if (commit && polylineLength(stroke.points) >= MIN_STROKE_LENGTH) {
      onStroke(stroke.points);
    }
  }

  const timings = drawTimings(strokes);

  const next = strokes[inks.length];
  const nextStart = next ? (strokePoints(next)[0] as Point) : null;
  const hintPath = hint ? strokes[hint.stroke] : undefined;
  const half = STROKE_VIEW_BOX / 2;

  return (
    <div className={`pad pad--${stage}${still ? ' pad--still' : ''}`}>
      <svg
        className="pad__svg"
        viewBox={`0 0 ${STROKE_VIEW_BOX} ${STROKE_VIEW_BOX}`}
        role="img"
        aria-label={label}
        data-writable={writable}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => finish(event, true)}
        onPointerCancel={(event) => finish(event, false)}
      >
        {/* 공책처럼 가운데 십자 점선을 둔다. 안내선이 없는 ③에서도 자리를 가늠할 수 있다. */}
        <g className="pad__grid" aria-hidden>
          <line x1={half} y1={3} x2={half} y2={STROKE_VIEW_BOX - 3} />
          <line x1={3} y1={half} x2={STROKE_VIEW_BOX - 3} y2={half} />
        </g>

        {stage === 'watch' && (
          <g key={replay} className="pad__model">
            {strokes.map((path, index) => {
              const timing = timings[index] as { delay: number; duration: number };
              const style = {
                '--pad-delay': `${timing.delay}ms`,
                '--pad-duration': `${timing.duration}ms`,
              } as CSSProperties;
              return (
                <g key={index}>
                  <path className="pad__draw" d={path} pathLength={1} style={style} />
                  <StrokeNumber path={path} number={index + 1} style={style} />
                </g>
              );
            })}
          </g>
        )}

        {stage === 'trace' && (
          <g className="pad__guide" aria-hidden>
            {strokes.map((path, index) => (
              <path key={index} d={path} />
            ))}
          </g>
        )}

        <g className="pad__inks" aria-hidden>
          {inks.map((points, index) => (
            <polyline key={index} points={polyline(points)} />
          ))}
        </g>

        {compare && (
          <g className="pad__compare" aria-hidden>
            {strokes.map((path, index) => (
              <path key={index} d={path} />
            ))}
          </g>
        )}

        {/* ②에서는 다음 획을 어디서 시작하는지 점으로 알려 준다. */}
        {stage === 'trace' && writable && nextStart && !hintPath && (
          <circle className="pad__start" cx={nextStart.x} cy={nextStart.y} r={3.2} aria-hidden />
        )}

        {hint && hintPath && (
          <g key={hint.id} className="pad__hint" data-hint-stroke={hint.stroke + 1}>
            <path
              className="pad__draw"
              d={hintPath}
              pathLength={1}
              style={{ '--pad-delay': '0ms', '--pad-duration': `${drawMs(hintPath)}ms` } as CSSProperties}
            />
            <StrokeNumber path={hintPath} number={hint.stroke + 1} />
          </g>
        )}

        {rejected && (
          <polyline
            key={rejected.id}
            className="pad__rejected"
            points={polyline(rejected.points)}
            aria-hidden
          />
        )}

        {live && <polyline className="pad__live" points={polyline(live)} aria-hidden />}
      </svg>
    </div>
  );
}
