import { HIRAGANA_SEION } from '../../data/kana';
import { strokesOf } from '../../data/strokes';
import { polylineLength, resample, strokePoints, type Point } from './geometry';
import { JUDGE, judgeStroke, judgeStrokeInOrder, judgeStrokePath } from './judge';

/** 시드가 같으면 늘 같은 수열(mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 46자의 모든 획. */
const ALL_STROKES = HIRAGANA_SEION.flatMap((kana) =>
  strokesOf(kana).map((path, index) => ({ name: `${kana.char} ${index + 1}획`, path })),
);

/** 획 경로를 따라 손가락이 지나간 것처럼 점을 찍는다(기준 획 그대로). */
function trace(path: string, count = 24): Point[] {
  return resample(strokePoints(path), count);
}

/**
 * 손가락으로 쓴 것처럼 흔든다: 자리 ±6칸, 크기 ±12%, 기울기 ±7°, 물결 ±2.5칸, 고르지 않은 속도,
 * 끝 삐침을 조금 빼먹기.
 */
function wobble(path: string, random: () => number): Point[] {
  const spread = (range: number) => (random() * 2 - 1) * range;
  const reference = strokePoints(path);
  const dense = resample(reference, 80);
  const total = polylineLength(reference);
  const dx = spread(6);
  const dy = spread(6);
  const scaleX = 1 + spread(0.12);
  const scaleY = 1 + spread(0.12);
  const tilt = spread((7 * Math.PI) / 180);
  const wave = spread(2.5);
  const waves = 1 + random() * 2;
  const phase = random() * Math.PI * 2;
  const speed = spread(0.1);
  const cut = random() < 0.5 ? random() * 0.08 : 0;
  const count = 12 + Math.floor(random() * 40);
  return Array.from({ length: count }, (_, index) => {
    const even = index / (count - 1);
    const t = Math.min(1 - cut, Math.max(0, even + speed * Math.sin(Math.PI * even)));
    const at = t * 79;
    const low = Math.min(78, Math.floor(at));
    const from = dense[low] as Point;
    const to = dense[low + 1] as Point;
    const x = from.x + (to.x - from.x) * (at - low) - 54.5;
    const y = from.y + (to.y - from.y) * (at - low) - 54.5;
    const ripple = (waves * t * total) / 15;
    return {
      x: 54.5 + (x * Math.cos(tilt) - y * Math.sin(tilt)) * scaleX + dx + wave * Math.sin(phase + ripple),
      y: 54.5 + (x * Math.sin(tilt) + y * Math.cos(tilt)) * scaleY + dy + wave * Math.cos(phase * 1.7 + ripple),
    };
  });
}

describe('stroke judgement', () => {
  it('passes every stroke of all 46 characters when traced along its path', () => {
    expect(ALL_STROKES).toHaveLength(104);
    for (const { name, path } of ALL_STROKES) {
      expect([name, judgeStrokePath(trace(path), path)]).toEqual([name, { ok: true }]);
    }
  });

  it('passes the same strokes sampled as coarsely or finely as a pointer would', () => {
    for (const { name, path } of ALL_STROKES) {
      for (const count of [6, 90]) {
        expect([name, count, judgeStrokePath(trace(path, count), path).ok]).toEqual([name, count, true]);
      }
    }
  });

  it('fails every stroke drawn backwards', () => {
    for (const { name, path } of ALL_STROKES) {
      expect([name, judgeStrokePath(trace(path).reverse(), path).ok]).toEqual([name, false]);
    }
  });

  it('names the direction when a long stroke is drawn backwards', () => {
    // し: 위에서 아래로 내려가 오른쪽으로 삐친다.
    const [shi] = strokesOf({ char: 'し' });
    expect(judgeStrokePath(trace(shi as string).reverse(), shi as string)).toEqual({
      ok: false,
      fault: 'direction',
    });
  });

  it('fails every stroke drawn in the wrong place', () => {
    for (const { name, path } of ALL_STROKES) {
      for (const [dx, dy] of [
        [45, 0],
        [-45, 0],
        [0, 45],
        [0, -45],
        [32, 32],
      ] as const) {
        const moved = trace(path).map((point) => ({ x: point.x + dx, y: point.y + dy }));
        expect([name, dx, dy, judgeStrokePath(moved, path).ok]).toEqual([name, dx, dy, false]);
      }
    }
  });

  it('fails a different stroke of the same character drawn in its own place', () => {
    for (const kana of HIRAGANA_SEION) {
      const strokes = strokesOf(kana);
      strokes.forEach((expected, index) => {
        strokes.forEach((other, otherIndex) => {
          if (index !== otherIndex) {
            expect([kana.char, index, otherIndex, judgeStrokePath(trace(other), expected).ok]).toEqual(
              [kana.char, index, otherIndex, false],
            );
          }
        });
      });
    }
  });

  it('passes strokes wobbled the way a finger wobbles', () => {
    const random = seeded(20261130);
    let passed = 0;
    let total = 0;
    for (const { path } of ALL_STROKES) {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        total += 1;
        passed += judgeStrokePath(wobble(path, random), path).ok ? 1 : 0;
      }
    }
    // 느슨한 판정이라 보통으로 흔들린 획은 거의 다 통과해야 한다.
    expect(passed / total).toBeGreaterThanOrEqual(0.99);
  });

  it('still fails wobbled strokes drawn backwards', () => {
    const random = seeded(7);
    for (const { name, path } of ALL_STROKES) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        expect([name, judgeStrokePath(wobble(path, random).reverse(), path).ok]).toEqual([name, false]);
      }
    }
  });
});

describe('what went wrong', () => {
  // 왼쪽에서 오른쪽으로 긋는 60칸짜리 가로획.
  const line: Point[] = [
    { x: 20, y: 50 },
    { x: 80, y: 50 },
  ];
  const drawn = (fromX: number, toX: number, y = 50): Point[] =>
    resample(
      [
        { x: fromX, y },
        { x: toX, y },
      ],
      12,
    );

  it('accepts a stroke that is a little off', () => {
    expect(judgeStroke(drawn(28, 90, 58), line)).toEqual({ ok: true });
  });

  it('calls a dab too short and a scribble too long', () => {
    expect(judgeStroke(drawn(20, 40), line)).toEqual({ ok: false, fault: 'short' });
    expect(judgeStroke([{ x: 20, y: 50 }], line)).toEqual({ ok: false, fault: 'short' });
    const scribble = [20, 80, 20, 80].map((x) => ({ x, y: 50 }));
    expect(judgeStroke(scribble, line)).toEqual({ ok: false, fault: 'long' });
  });

  it('checks the direction before the position', () => {
    expect(judgeStroke(drawn(80, 20), line)).toEqual({ ok: false, fault: 'direction' });
  });

  it('checks where the stroke starts and ends', () => {
    const start = 20 + JUDGE.startTolerance;
    expect(judgeStroke(drawn(start + 2, 100), line)).toEqual({ ok: false, fault: 'start' });
    expect(judgeStroke(drawn(start - 2, 100), line).ok).toBe(true);
    const end = 80 + JUDGE.endTolerance;
    expect(judgeStroke(drawn(20, end + 2), line)).toEqual({ ok: false, fault: 'end' });
    expect(judgeStroke(drawn(20, end - 2), line).ok).toBe(true);
  });

  it('checks the path between two good ends', () => {
    // 시작과 끝은 맞지만 가운데가 한참 아래로 처진 획.
    const sag = resample(
      [
        { x: 20, y: 50 },
        { x: 35, y: 95 },
        { x: 65, y: 95 },
        { x: 80, y: 50 },
      ],
      24,
    );
    expect(judgeStroke(sag, line)).toEqual({ ok: false, fault: 'path' });
  });
});

describe('stroke order', () => {
  // 46자 모든 획: 제 차례의 획은 맞고, 다음 획을 먼저 쓰면 "순서"로 알려 준다.
  for (const kana of HIRAGANA_SEION) {
    it(`tells ${kana.char} written out of order`, () => {
      const paths = strokesOf(kana);
      paths.forEach((path, index) => {
        expect(judgeStrokeInOrder(trace(path), paths, index)).toEqual({ ok: true });
        const next = paths[index + 1];
        if (next) {
          expect(judgeStrokeInOrder(trace(next), paths, index)).toEqual({ ok: false, fault: 'order' });
        }
      });
    });
  }

  it('keeps the plain fault when the stroke matches no later stroke', () => {
    const paths = strokesOf({ char: 'く' });
    const reversed = [...trace(paths[0] as string)].reverse();
    expect(judgeStrokeInOrder(reversed, paths, 0)).toEqual({ ok: false, fault: 'direction' });
    expect(judgeStrokeInOrder(reversed, paths, 5)).toEqual({ ok: false, fault: 'path' });
  });
});
