import { HIRAGANA_SEION, getKana, type KanaChar } from '../../data/kana';
import { strokesOf } from '../../data/strokes';
import { polylineLength, resample, samplePath, type Point } from './geometry';
import { judgeStroke, prepareStrokes } from './judge';

const kana = (key: string) => getKana(`hiragana-${key}`) as KanaChar;
const shift = (points: Point[], dx: number, dy: number) =>
  points.map((point) => ({ x: point.x + dx, y: point.y + dy }));

describe('samplePath', () => {
  it('reads absolute moves and relative curves, ending at the right point', () => {
    const points = samplePath('M10,20c0,0,10,0,10,10');
    expect(points[0]).toEqual({ x: 10, y: 20 });
    expect(points.at(-1)).toEqual({ x: 20, y: 30 });
  });

  it('chains several curves after one c command', () => {
    const points = samplePath('M0,0c0,0,10,0,10,0c0,0,10,0,10,0');
    expect(points.at(-1)).toEqual({ x: 20, y: 0 });
  });

  it('rejects path commands it does not know', () => {
    expect(() => samplePath('M0,0a5,5,0,0,1,10,10')).toThrow();
  });
});

describe('resample', () => {
  it('spaces points evenly along the line', () => {
    const points = resample(
      [
        { x: 0, y: 0 },
        { x: 30, y: 0 },
      ],
      4,
    );
    expect(points.map((point) => Math.round(point.x))).toEqual([0, 10, 20, 30]);
  });

  it('repeats a single tap', () => {
    expect(resample([{ x: 5, y: 6 }], 3)).toEqual([
      { x: 5, y: 6 },
      { x: 5, y: 6 },
      { x: 5, y: 6 },
    ]);
  });
});

describe('judgeStroke', () => {
  // 모든 문자, 모든 획에 대해 판정이 말이 되는지 본다.
  for (const item of HIRAGANA_SEION) {
    it(`judges every stroke of ${item.char}`, () => {
      const paths = strokesOf(item);
      const strokes = prepareStrokes(paths);
      paths.forEach((path, index) => {
        const line = samplePath(path);
        // 원래 획을 그대로, 또 조금 비껴 그어도 맞다.
        expect(judgeStroke(line, strokes, index)).toEqual({ ok: true });
        expect(judgeStroke(shift(line, 7, -7), strokes, index)).toEqual({ ok: true });
        // 거꾸로 그으면 방향을 알려 준다.
        expect(judgeStroke([...line].reverse(), strokes, index)).toEqual({
          ok: false,
          miss: 'reversed',
        });
        // 다음 획을 먼저 그으면 순서를 알려 준다.
        const next = paths[index + 1];
        if (next) {
          expect(judgeStroke(samplePath(next), strokes, index)).toEqual({ ok: false, miss: 'order' });
        }
      });
    });
  }

  it('asks for a short line, not a tap, even on the shortest stroke (お의 점)', () => {
    const paths = strokesOf(kana('o'));
    const strokes = prepareStrokes(paths);
    const start = samplePath(paths[2] as string)[0] as Point;
    expect(judgeStroke([start], strokes, 2)).toEqual({ ok: false, miss: 'short' });
  });

  it('says where it went wrong', () => {
    const paths = strokesOf(kana('ku'));
    const strokes = prepareStrokes(paths);
    const line = samplePath(paths[0] as string);
    expect(judgeStroke(shift(line, 40, 0), strokes, 0)).toEqual({ ok: false, miss: 'start' });
    // 앞쪽 4분의 1만 그으면 짧다.
    const part = line.slice(0, Math.ceil(line.length / 4));
    expect(polylineLength(part)).toBeLessThan(polylineLength(line) * 0.35);
    expect(judgeStroke(part, strokes, 0)).toEqual({ ok: false, miss: 'short' });
    expect(judgeStroke([], strokes, 0)).toEqual({ ok: false, miss: 'shape' });
  });
});
