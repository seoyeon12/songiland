# Third-Party Notices

송이랜드의 앱들(포털, 송이의 행운 로또쇼, 한영타 변환기, 견생극장, 아이우에오)은 아래 오픈소스
패키지를 배포물에 포함합니다.
버전은 `pnpm-lock.yaml` 기준이며, 모두 MIT 라이선스입니다. MIT 라이선스는
저작권 및 허가 고지를 배포물에 포함할 것을 요구합니다.

첫 버전에는 BGM·효과음 등 음원 자산이 없으므로 사운드 관련 고지는 포함하지
않습니다.

| 패키지 | 버전 | 라이선스 | 출처 |
| --- | --- | --- | --- |
| react | 19.2.8 | MIT | https://github.com/facebook/react |
| react-dom | 19.2.8 | MIT | https://github.com/facebook/react |

## MIT License

위 패키지들은 각 저작권자에게 저작권이 있으며 동일한 MIT 라이선스 조건으로
배포됩니다.

```
MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

- React / React DOM: Copyright © Meta Platforms, Inc. and affiliates —
  https://github.com/facebook/react/blob/main/LICENSE

## 데이터

| 데이터 | 쓰는 앱 | 라이선스 | 출처 |
| --- | --- | --- | --- |
| KanjiVG 획순 데이터 (`r20260714`) | 아이우에오 | CC BY-SA 3.0 | http://kanjivg.tagaini.net |

- 아이우에오의 획 데이터(`apps/aiueo/src/data/strokes/hiragana.json`)는 KanjiVG
  (Copyright (C) 2009/2010/2011 Ulrich Apel)에서 히라가나 청음 46자만 골라 JSON으로 변환한 것입니다.
  획 경로와 획 순서는 바꾸지 않았고, 획 번호 글자·그룹 구조·스타일은 뺐습니다.
- 이 변환 데이터는 동일조건변경허락에 따라 Creative Commons Attribution-Share Alike 3.0
  (https://creativecommons.org/licenses/by-sa/3.0/)으로 배포합니다. 앱 코드는 이 라이선스를 따르지
  않는 별개의 저작물입니다. 자세한 내용은 `apps/aiueo/src/data/strokes/README.md`를 보세요.
- KanjiVG와 그 저작자는 이 앱을 보증하거나 이 앱과 관계가 있지 않습니다.
