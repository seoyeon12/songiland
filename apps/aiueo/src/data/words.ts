import { HIRAGANA_SEION, type KanaChar } from './kana';

/**
 * 예시 단어(기획서 4장·6.5). 직접 작성했다.
 *
 * - 4단계는 청음 46자만으로 쓴 단어만 둔다. 탁음·반탁음·요음·촉음·장음이 든 단어는 그 단원(6단계)에서 늘린다.
 * - 글자를 하나씩 읽은 그대로가 발음인 단어만 고른다(えい를 "ee"로 읽는 せんせい, 조사 は처럼 글자와
 *   소리가 다른 것은 뺀다). 그래야 로마자를 글자에서 그대로 만들 수 있다.
 * - を는 조사로만 쓰여서 짧은 구(ほんを よむ)로 둔다. 띄어쓰기는 구 안의 낱말 경계다.
 * - 뜻이 여럿인 단어(はし: 젓가락·다리)는 초학자에게 익숙한 뜻 하나만 적는다.
 */
export type Word = {
  /** 고유 키. 음원 파일 이름(`word-<id>`)과 문제 시드에 쓴다. 로마자로 만든다. */
  id: string;
  /** 히라가나 표기. 띄어쓰기는 구에서만 쓴다. */
  text: string;
  /** 한국어 뜻. */
  meaning: string;
};

type WordSpec = readonly [text: string, meaning: string];

const WORD_SPECS: readonly WordSpec[] = [
  // あ행
  ['あめ', '비'],
  ['あさ', '아침'],
  ['あし', '다리, 발'],
  ['あたま', '머리'],
  ['いぬ', '개'],
  ['いす', '의자'],
  ['いえ', '집'],
  ['いけ', '연못'],
  ['うみ', '바다'],
  ['うし', '소'],
  ['うた', '노래'],
  ['うえ', '위'],
  ['えき', '역'],
  ['えほん', '그림책'],
  ['まえ', '앞'],
  ['こえ', '목소리'],
  ['おに', '도깨비'],
  ['おかし', '과자'],
  ['おと', '소리'],
  ['おなか', '배(몸)'],
  // か행
  ['かさ', '우산'],
  ['かお', '얼굴'],
  ['かみ', '종이'],
  ['さかな', '물고기'],
  ['きた', '북쪽'],
  ['きのこ', '버섯'],
  ['あき', '가을'],
  ['ゆき', '눈(날씨)'],
  ['くつ', '신발'],
  ['くち', '입'],
  ['くま', '곰'],
  ['くも', '구름'],
  ['けむり', '연기'],
  ['たけ', '대나무'],
  ['ねこ', '고양이'],
  ['こめ', '쌀'],
  // さ행
  ['さる', '원숭이'],
  ['しお', '소금'],
  ['しか', '사슴'],
  ['すし', '초밥'],
  ['すな', '모래'],
  ['からす', '까마귀'],
  ['せなか', '등'],
  ['せみ', '매미'],
  ['あせ', '땀'],
  ['みせ', '가게'],
  ['そら', '하늘'],
  ['そと', '밖'],
  ['うそ', '거짓말'],
  // た행
  ['たこ', '문어'],
  ['した', '아래'],
  ['ちから', '힘'],
  ['みち', '길'],
  ['ちかてつ', '지하철'],
  ['つき', '달'],
  ['なつ', '여름'],
  ['つくえ', '책상'],
  ['てら', '절'],
  ['てんき', '날씨'],
  ['とり', '새'],
  ['ひと', '사람'],
  // な행
  ['はな', '꽃'],
  ['にく', '고기'],
  ['かに', '게'],
  ['にわ', '마당'],
  ['ぬの', '천'],
  ['きぬ', '비단'],
  ['ふね', '배(탈것)'],
  ['あね', '언니, 누나'],
  ['むね', '가슴'],
  ['のり', '김'],
  ['つの', '뿔'],
  // は행
  ['はし', '젓가락'],
  ['はこ', '상자'],
  ['はる', '봄'],
  ['ひる', '낮'],
  ['ひかり', '빛'],
  ['ふく', '옷'],
  ['ふゆ', '겨울'],
  ['ふえ', '피리'],
  ['へや', '방'],
  ['へそ', '배꼽'],
  ['ほし', '별'],
  ['ほん', '책'],
  ['ほね', '뼈'],
  // ま행
  ['まめ', '콩'],
  ['やま', '산'],
  ['むし', '벌레'],
  ['むら', '마을'],
  ['ゆめ', '꿈'],
  ['もり', '숲'],
  ['もち', '떡'],
  // や행
  ['やさい', '채소'],
  ['やね', '지붕'],
  ['よる', '밤'],
  ['よこ', '옆'],
  // ら행
  ['りす', '다람쥐'],
  ['はれ', '맑음'],
  ['これ', '이것'],
  ['れきし', '역사'],
  ['いろ', '색'],
  ['ふろ', '목욕'],
  ['しろ', '흰색'],
  // わ행·ん
  ['わに', '악어'],
  ['かわ', '강'],
  ['ほんを よむ', '책을 읽다'],
  ['はなを みる', '꽃을 보다'],
  ['みかん', '귤'],
];

const BY_CHAR = new Map(HIRAGANA_SEION.map((kana) => [kana.char, kana]));

/** 단어를 이루는 문자(띄어쓰기 제외). 청음 46자 밖의 글자가 있으면 예외를 던진다. */
export function kanaOf(text: string): KanaChar[] {
  return [...text.replace(/\s+/g, '')].map((char) => {
    const kana = BY_CHAR.get(char);
    if (!kana) {
      throw new Error(`청음 46자 밖의 글자: ${char} (${text})`);
    }
    return kana;
  });
}

/** 글자를 하나씩 읽은 로마자. 구는 낱말마다 띄우고, 조사 を도 띄어 적는다(`hon o yomu`). */
export function wordRomaji(text: string): string {
  return text
    .split(/\s+/)
    .map((part) =>
      kanaOf(part)
        .map((kana) => (kana.id === 'hiragana-wo' ? ` ${kana.romaji}` : kana.romaji))
        .join(''),
    )
    .join(' ');
}

/** id는 문자 id 키를 이어 만든다(を는 `wo`라 お와 겹치지 않는다). */
function wordId(text: string): string {
  return text
    .split(/\s+/)
    .map((part) =>
      kanaOf(part)
        .map((kana) => kana.id.replace(/^hiragana-/, ''))
        .join(''),
    )
    .join('-');
}

export const WORDS: readonly Word[] = WORD_SPECS.map(([text, meaning]) => ({
  id: wordId(text),
  text,
  meaning,
}));

const WORD_TEXTS = new Set(WORDS.map((word) => word.text));

/** 이 단어 목록에 있는 표기인가. 빈칸에 다른 글자를 넣어 다른 단어가 되는지 볼 때 쓴다. */
export function isWordText(text: string): boolean {
  return WORD_TEXTS.has(text);
}

const WORDS_BY_KANA = new Map<string, Word[]>();
for (const word of WORDS) {
  for (const kana of new Set(kanaOf(word.text))) {
    const list = WORDS_BY_KANA.get(kana.id) ?? [];
    list.push(word);
    WORDS_BY_KANA.set(kana.id, list);
  }
}

/** 이 문자가 들어 있는 단어. 목록 순서대로. */
export function wordsWith(kana: Pick<KanaChar, 'id'>): readonly Word[] {
  return WORDS_BY_KANA.get(kana.id) ?? [];
}
