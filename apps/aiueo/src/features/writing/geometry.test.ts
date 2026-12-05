import { HIRAGANA_SEION } from '../../data/kana';
import { STROKE_VIEW_BOX, strokesOf, strokeStart } from '../../data/strokes';
import {
  distanceToPolyline,
  parseStrokePath,
  polylineLength,
  resample,
  strokeLength,
  strokePoints,
  toScreenSpace,
  toStrokeSpace,
} from './geometry';

describe('stroke paths', () => {
  it('turns M and relative c commands into absolute curves', () => {
    expect(parseStrokePath('M10,20c1,2,3,4,5,6')).toEqual([
      [
        { x: 10, y: 20 },
        { x: 11, y: 22 },
        { x: 13, y: 24 },
        { x: 15, y: 26 },
      ],
    ]);
  });

  it('repeats c for following coordinates and reads signs used as separators', () => {
    const curves = parseStrokePath('M0,0c1,0,2,0,3,0c0.5-0.25,1-.5,1.5-1,0,1,0,2,0,3');
    expect(curves).toHaveLength(3);
    expect(curves[1]?.[3]).toEqual({ x: 4.5, y: -1 });
    // 상대 좌표는 바로 앞 구간의 끝점에서 잰다.
    expect(curves[2]?.[0]).toEqual({ x: 4.5, y: -1 });
    expect(curves[2]?.[3]).toEqual({ x: 4.5, y: 2 });
  });

  it('refuses commands it does not know instead of guessing', () => {
    expect(() => parseStrokePath('M0,0L5,5')).toThrow(/모르는 획 경로 명령/);
    expect(() => parseStrokePath('c1,1,2,2,3,3')).toThrow(/M으로 시작/);
    expect(() => parseStrokePath('M0,0c1,1,2,2')).toThrow(/좌표가 모자란다/);
    expect(() => parseStrokePath('M0,0')).toThrow(/곡선이 없다/);
  });

  it('parses all 104 strokes of the 46 characters, inside the box and long enough to draw', () => {
    let count = 0;
    for (const kana of HIRAGANA_SEION) {
      for (const path of strokesOf(kana)) {
        count += 1;
        const points = strokePoints(path);
        expect(points[0]).toEqual(strokeStart(path));
        for (const point of points) {
          expect(point.x).toBeGreaterThanOrEqual(0);
          expect(point.x).toBeLessThanOrEqual(STROKE_VIEW_BOX);
          expect(point.y).toBeGreaterThanOrEqual(0);
          expect(point.y).toBeLessThanOrEqual(STROKE_VIEW_BOX);
        }
        expect(strokeLength(path)).toBeGreaterThan(15);
      }
    }
    expect(count).toBe(104);
  });

  it('measures a straight curve exactly', () => {
    expect(strokeLength('M10,10c10,0,20,0,30,0')).toBeCloseTo(30, 6);
  });
});

describe('polylines', () => {
  const corner = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];

  it('resamples evenly along the length, keeping both ends', () => {
    expect(polylineLength(corner)).toBe(20);
    const points = resample(corner, 5);
    expect(points).toHaveLength(5);
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points[1]).toEqual({ x: 5, y: 0 });
    expect(points[2]).toEqual({ x: 10, y: 0 });
    expect(points[3]).toEqual({ x: 10, y: 5 });
    expect(points[4]).toEqual({ x: 10, y: 10 });
  });

  it('evens out a stroke drawn fast at one end and slowly at the other', () => {
    const uneven = [0, 1, 2, 3, 4, 5, 30, 60].map((x) => ({ x, y: 0 }));
    expect(resample(uneven, 4).map((point) => point.x)).toEqual([0, 20, 40, 60]);
  });

  it('copes with a stroke that never moved', () => {
    // 비교할 점 수는 맞춰 주되, 모두 같은 자리다.
    expect(resample([{ x: 3, y: 4 }], 3)).toEqual(Array(3).fill({ x: 3, y: 4 }));
    expect(resample([], 3)).toEqual([]);
  });

  it('measures the distance to the nearest part of a line', () => {
    expect(distanceToPolyline({ x: 5, y: 3 }, corner)).toBe(3);
    expect(distanceToPolyline({ x: 13, y: 14 }, corner)).toBe(5);
  });
});

describe('screen ↔ stroke coordinates', () => {
  it('maps a square pad on screen onto the 109 box', () => {
    const box = { left: 16, top: 120, width: 288, height: 288 };
    expect(toStrokeSpace({ x: 16, y: 120 }, box, 109)).toEqual({ x: 0, y: 0 });
    expect(toStrokeSpace({ x: 304, y: 408 }, box, 109)).toEqual({ x: 109, y: 109 });
    const middle = toStrokeSpace({ x: 160, y: 264 }, box, 109);
    expect(middle.x).toBeCloseTo(54.5, 6);
    expect(middle.y).toBeCloseTo(54.5, 6);
  });

  it('centres the box in a pad that is not square, like the SVG viewBox does', () => {
    const wide = { left: 0, top: 0, width: 400, height: 218 };
    // 짧은 변(218px)에 맞춰 2배로 그려지고, 좌우로 91px씩 남는다.
    expect(toStrokeSpace({ x: 91, y: 0 }, wide, 109)).toEqual({ x: 0, y: 0 });
    expect(toStrokeSpace({ x: 309, y: 218 }, wide, 109)).toEqual({ x: 109, y: 109 });
  });

  it('keeps points outside the pad as out-of-range coordinates', () => {
    const box = { left: 100, top: 100, width: 109, height: 109 };
    expect(toStrokeSpace({ x: 90, y: 220 }, box, 109)).toEqual({ x: -10, y: 120 });
  });

  it('does not divide by zero before the pad has a size', () => {
    expect(toStrokeSpace({ x: 5, y: 5 }, { left: 0, top: 0, width: 0, height: 0 }, 109)).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('round-trips through screen coordinates', () => {
    const box = { left: 37, top: 211, width: 412, height: 380 };
    const back = toStrokeSpace(toScreenSpace({ x: 31.01, y: 33 }, box, 109), box, 109);
    expect(back.x).toBeCloseTo(31.01, 6);
    expect(back.y).toBeCloseTo(33, 6);
  });
});
