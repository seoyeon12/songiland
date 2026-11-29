#!/usr/bin/env node
/**
 * KanjiVG 배포본에서 히라가나 획 데이터를 뽑아 `src/data/strokes/hiragana.json`을 만든다.
 *
 * 쓰는 법 (apps/aiueo에서):
 *   1. https://github.com/KanjiVG/kanjivg/releases/tag/r20260714 에서
 *      kanjivg-20260714-main.zip을 받아 저장소 밖에 푼다.
 *   2. node scripts/build-strokes.mjs <푼 폴더의 kanji 디렉터리>
 *
 * 원본 SVG의 획 경로(d)와 획 순서를 그대로 옮기고, 문자 하나당 획 경로 배열만 남긴다.
 * 획 번호 글자·그룹 구조·스타일은 버린다. 결과 데이터는 원본과 같은 CC BY-SA 3.0을 따른다
 * (src/data/strokes/README.md).
 *
 * 외부 패키지 없이 Node 내장 모듈만 쓴다. KanjiVG SVG는 형식이 일정해서 정규식으로 읽는다.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 기준 배포본. 바꾸면 README와 기획서 6.2장도 함께 고친다. */
const RELEASE = 'r20260714';

/** 변환할 문자. 지금은 청음 46자(src/data/kana.ts와 같은 순서). */
const CHARS =
  'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん';

const VIEW_BOX = 109;

const here = dirname(fileURLToPath(import.meta.url));
const output = join(here, '../src/data/strokes/hiragana.json');

const kanjiDir = process.argv[2];
if (!kanjiDir) {
  console.error('KanjiVG 배포본의 kanji 디렉터리를 인자로 주세요.');
  process.exit(1);
}

function fileName(char) {
  return `${char.codePointAt(0).toString(16).padStart(5, '0')}.svg`;
}

function readStrokes(char) {
  const name = fileName(char);
  const svg = readFileSync(resolve(kanjiDir, name), 'utf8');
  if (!svg.includes(`viewBox="0 0 ${VIEW_BOX} ${VIEW_BOX}"`)) {
    throw new Error(`${name}: viewBox가 0 0 ${VIEW_BOX} ${VIEW_BOX}가 아니다`);
  }
  const code = name.slice(0, 5);
  const strokes = [];
  const pattern = /<path\s+id="kvg:([0-9a-f]{5})-s(\d+)"[^>]*\sd="([^"]+)"/g;
  for (const [, owner, number, d] of svg.matchAll(pattern)) {
    if (owner !== code) {
      throw new Error(`${name}: 다른 문자의 획(${owner})이 들어 있다`);
    }
    if (Number(number) !== strokes.length + 1) {
      throw new Error(`${name}: 획 번호가 ${strokes.length + 1} 자리에 ${number}`);
    }
    strokes.push(d.trim());
  }
  if (strokes.length === 0) {
    throw new Error(`${name}: 획이 없다`);
  }
  return strokes;
}

const chars = {};
for (const char of CHARS) {
  chars[char] = readStrokes(char);
}

const data = {
  source: {
    name: 'KanjiVG',
    author: 'Ulrich Apel',
    url: 'http://kanjivg.tagaini.net',
    release: RELEASE,
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    changes:
      'Hiragana only; stroke paths and order copied unchanged into JSON, stroke numbers and styles removed.',
  },
  viewBox: VIEW_BOX,
  chars,
};

writeFileSync(output, `${JSON.stringify(data, null, 2)}\n`);
console.log(`${Object.keys(chars).length}자 → ${output}`);
