# 획 데이터 (KanjiVG, CC BY-SA 3.0)

이 폴더의 데이터는 **KanjiVG**(http://kanjivg.tagaini.net)에서 변환했습니다.

- 원 저작물: KanjiVG, Copyright (C) 2009/2010/2011 Ulrich Apel
- 라이선스: Creative Commons Attribution-Share Alike 3.0 —
  https://creativecommons.org/licenses/by-sa/3.0/
- 기준 배포본: `r20260714`의 `kanjivg-20260714-main.zip`
  (https://github.com/KanjiVG/kanjivg/releases/tag/r20260714)
- 변경 사항: 히라가나 청음 46자만 골랐고, 획 경로(`d`)와 획 순서는 바꾸지 않고 JSON으로 옮겼습니다.
  획 번호 글자, 그룹 구조, 스타일은 뺐습니다.

## 라이선스 범위

동일조건변경허락에 따라 **이 폴더의 파일(`hiragana.json`)은 CC BY-SA 3.0으로 배포합니다.**
이 데이터를 불러 쓰는 앱 코드(`src/data/strokes.ts` 등 이 폴더 밖의 파일)는 별개의 저작물이며
이 라이선스를 따르지 않습니다. 이 해석은 공개 배포 전에 법무 확인을 받습니다(기획서 6.2장, 14장).

KanjiVG와 그 저작자는 이 앱을 보증하거나 이 앱과 관계가 있지 않습니다.

## 다시 만들기

`apps/aiueo`에서 배포본을 저장소 밖에 푼 뒤 실행합니다.

```sh
node scripts/build-strokes.mjs <푼 폴더>/kanji
```

이 파일을 직접 고치지 말고 스크립트로 다시 만드세요.
