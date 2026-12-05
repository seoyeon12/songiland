import { useRef, useState, type PointerEvent } from 'react';
import { STROKE_VIEW_BOX, strokeStart } from '../../data/strokes';
import type { Point } from './geometry';

const BOX = STROKE_VIEW_BOX;
const VIEW_BOX = `0 0 ${BOX} ${BOX}`;

/** 한 획을 그리는 시간(초)과 획 사이 간격. */
const DRAW_SECONDS = 0.7;
const GAP_SECONDS = 0.25;

/** 쓰기 칸 바탕의 열십자 안내선. */
function Grid() {
  const middle = BOX / 2;
  return (
    <g className="stroke-grid" aria-hidden>
      <line x1={middle} y1={0} x2={middle} y2={BOX} />
      <line x1={0} y1={middle} x2={BOX} y2={middle} />
    </g>
  );
}

/** 획 시작점에 붙이는 획 번호. 시작점에서 왼쪽 위로 조금 띄운다. */
function StrokeNumber({ path, number }: { path: string; number: number }) {
  const start = strokeStart(path);
  const x = Math.min(Math.max(start.x - 6, 4), BOX - 4);
  const y = Math.min(Math.max(start.y - 4, 7), BOX - 2);
  return (
    <text className="stroke-number" x={x} y={y}>
      {number}
    </text>
  );
}

/**
 * ① 획순 보기: 흐린 글자 위에 획을 하나씩 순서대로 그린다. 획 번호는 시작점에 둔다.
 * `playKey`가 바뀌면 처음부터 다시 그린다. 움직임 줄이기 설정이면 그리지 않고 완성된 모양을 보여 준다.
 */
export function StrokeOrder({
  paths,
  playKey,
  label,
}: {
  paths: readonly string[];
  playKey: number;
  label: string;
}) {
  return (
    <svg className="stroke-svg" viewBox={VIEW_BOX} role="img" aria-label={label}>
      <Grid />
      <g className="stroke-guide" aria-hidden>
        {paths.map((path, index) => (
          <path key={index} d={path} />
        ))}
      </g>
      <g key={playKey} className="stroke-ink" aria-hidden>
        {paths.map((path, index) => (
          <path
            key={index}
            d={path}
            pathLength={1}
            className="stroke-draw"
            style={{
              animationDuration: `${DRAW_SECONDS}s`,
              animationDelay: `${index * (DRAW_SECONDS + GAP_SECONDS)}s`,
            }}
          />
        ))}
      </g>
      <g aria-hidden>
        {paths.map((path, index) => (
          <StrokeNumber key={index} path={path} number={index + 1} />
        ))}
      </g>
    </svg>
  );
}

export type StrokePadProps = {
  paths: readonly string[];
  /** 흐린 안내선(글자 전체)과 다음 획 시작점을 보여 줄까(② 따라 쓰기). */
  guide: boolean;
  /** 맞게 쓴 획 수. 앞에서부터 이만큼은 바른 모양으로 바꿔 보여 준다. */
  done: number;
  /** 힌트로 그려 줄 획. `hintKey`가 바뀌면 다시 그린다. */
  hint: number | null;
  hintKey: number;
  /** 다 써서 더 받지 않는다. */
  locked: boolean;
  label: string;
  /** 획 하나를 다 그었다. 좌표는 109×109 상자 기준이다. */
  onStroke: (points: Point[]) => void;
};

/**
 * ②·③ 쓰기 칸. Pointer Events로 손가락·펜·마우스를 함께 받는다.
 * 칸 안에서는 `touch-action: none`(CSS)으로 스크롤·확대가 일어나지 않게 한다.
 */
export function StrokePad({
  paths,
  guide,
  done,
  hint,
  hintKey,
  locked,
  label,
  onStroke,
}: StrokePadProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pointerRef = useRef<number | null>(null);
  const pointsRef = useRef<Point[]>([]);
  const [drawing, setDrawing] = useState<Point[]>([]);

  function toBox(event: PointerEvent<SVGSVGElement>): Point | null {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) {
      return null;
    }
    return {
      x: ((event.clientX - rect.left) / rect.width) * BOX,
      y: ((event.clientY - rect.top) / rect.height) * BOX,
    };
  }

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    if (locked || !event.isPrimary || pointerRef.current !== null) {
      return;
    }
    const point = toBox(event);
    if (!point) {
      return;
    }
    event.preventDefault();
    // 칸 밖으로 손가락이 나가도 획이 끊기지 않게 잡아 둔다.
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointerRef.current = event.pointerId;
    pointsRef.current = [point];
    setDrawing([point]);
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (event.pointerId !== pointerRef.current) {
      return;
    }
    const point = toBox(event);
    const last = pointsRef.current[pointsRef.current.length - 1];
    if (!point || (last && Math.hypot(point.x - last.x, point.y - last.y) < 0.5)) {
      return;
    }
    pointsRef.current = [...pointsRef.current, point];
    setDrawing(pointsRef.current);
  }

  function finish(event: PointerEvent<SVGSVGElement>, cancelled: boolean) {
    if (event.pointerId !== pointerRef.current) {
      return;
    }
    const points = pointsRef.current;
    pointerRef.current = null;
    pointsRef.current = [];
    setDrawing([]);
    if (!cancelled && points.length > 0) {
      onStroke(points);
    }
  }

  const next = guide && !locked ? paths[done] : undefined;

  return (
    <svg
      ref={svgRef}
      className={`stroke-svg stroke-pad${locked ? ' stroke-pad--locked' : ''}`}
      viewBox={VIEW_BOX}
      role="img"
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => finish(event, false)}
      onPointerCancel={(event) => finish(event, true)}
    >
      <Grid />
      {guide && (
        <g className="stroke-guide" aria-hidden>
          {paths.map((path, index) => (
            <path key={index} d={path} />
          ))}
        </g>
      )}
      <g className="stroke-ink" aria-hidden>
        {paths.slice(0, done).map((path, index) => (
          <path key={index} d={path} />
        ))}
      </g>
      {hint !== null && paths[hint] && (
        <g key={hintKey} className="stroke-hint" aria-hidden>
          <path
            d={paths[hint]}
            pathLength={1}
            className="stroke-draw"
            style={{ animationDuration: `${DRAW_SECONDS}s` }}
          />
          <StrokeNumber path={paths[hint]} number={hint + 1} />
        </g>
      )}
      {next && (
        <g className="stroke-next" aria-hidden>
          <circle cx={strokeStart(next).x} cy={strokeStart(next).y} r={3.5} />
          <StrokeNumber path={next} number={done + 1} />
        </g>
      )}
      {drawing.length > 0 && (
        <polyline
          className="stroke-drawing"
          points={drawing.map((point) => `${point.x},${point.y}`).join(' ')}
          aria-hidden
        />
      )}
    </svg>
  );
}
