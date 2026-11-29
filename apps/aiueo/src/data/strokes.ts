import type { KanaChar } from './kana';
// 획 데이터는 KanjiVG(CC BY-SA 3.0)에서 변환했다. 라이선스 경계는 strokes/README.md를 본다.
import hiragana from './strokes/hiragana.json';

/** 획 경로 좌표계. KanjiVG 원본과 같은 `0 0 109 109`다. */
export const STROKE_VIEW_BOX = hiragana.viewBox;

/** 출처 고지에 쓰는 정보. 화면의 '정보·출처'와 데이터 파일이 같은 값을 쓴다. */
export const STROKE_SOURCE = hiragana.source;

const STROKES: Readonly<Record<string, readonly string[]>> = hiragana.chars;

/** 문자의 획 경로(SVG `d`)를 쓰는 순서대로 돌려준다. 데이터가 없으면 빈 배열. */
export function strokesOf(kana: Pick<KanaChar, 'char'>): readonly string[] {
  return STROKES[kana.char] ?? [];
}

/** 획 경로의 시작점. 모든 경로가 절대 좌표 `M x,y`로 시작한다. */
export function strokeStart(path: string): { x: number; y: number } {
  const match = /^M\s*(-?[\d.]+)[,\s]+(-?[\d.]+)/.exec(path);
  if (!match) {
    throw new Error(`획 경로가 M으로 시작하지 않는다: ${path.slice(0, 20)}`);
  }
  return { x: Number(match[1]), y: Number(match[2]) };
}
