import { useId, useState } from 'react';
import { QUIZ_LENGTH } from '../features/quiz/questions';
import { WRITE_LENGTH } from '../features/writing/session';
import type { ChoiceStyle, StudyMode } from '../progress/store';
import {
  bookmarkedKana,
  FIXED_RANGES,
  MINE_RANGE_ID,
  REVIEW_RANGE_ID,
  reviewKana,
  WEAK_RANGE_ID,
  weakKana,
  type StudyProgress,
  type StudyRange,
} from '../study/ranges';

export type StudyScreenProps = {
  bookmarks: ReadonlySet<string>;
  /** 읽기 숙련도. 카드·퀴즈의 "복습할 문자"와 "약한 문자"를 정한다. */
  progress: StudyProgress;
  /** 쓰기 숙련도. 방식이 쓰기일 때는 두 범위를 이것으로 정한다. */
  writingProgress: StudyProgress;
  /** 마지막으로 고른 방식과 보기 표기(저장소 설정). */
  mode: StudyMode;
  choices: ChoiceStyle;
  /** 이 기기에서 일본어 소리를 낼 수 있는가. 아니면 소리 보기와 듣고 고르기를 끈다. */
  soundSupported: boolean;
  onModeChange: (mode: StudyMode) => void;
  onChoicesChange: (choices: ChoiceStyle) => void;
  /** 범위를 골랐다. 카드면 `shuffle`이 섞기 여부다(퀴즈와 쓰기는 늘 섞는다). */
  onStart: (rangeId: string, mode: StudyMode, shuffle: boolean) => void;
};

const MODES: ReadonlyArray<{ mode: StudyMode; label: string; detail: string }> = [
  { mode: 'cards', label: '카드', detail: '넘기며 보기' },
  { mode: 'read', label: '보고 고르기', detail: '문자 → 발음' },
  { mode: 'listen', label: '듣고 고르기', detail: '소리 → 문자' },
  { mode: 'write', label: '쓰기', detail: '획순대로' },
  { mode: 'word', label: '단어', detail: '빈칸 채우기' },
];

/** 한 판에 내는 문자 수의 한도. 카드는 범위를 모두 본다. */
const ROUND_LENGTH: Partial<Record<StudyMode, number>> = {
  read: QUIZ_LENGTH,
  listen: QUIZ_LENGTH,
  write: WRITE_LENGTH,
  word: QUIZ_LENGTH,
};

const NO_SOUND = '이 기기에서는 일본어 소리를 낼 수 없어서 쓸 수 없어요.';

/**
 * 학습 탭(기획서 8장 "학습"): 위에서 방식을 고르고, 아래 범위를 누르면 바로 시작한다.
 * 방식과 보기 표기는 저장해 두어 퀴즈를 마치고 돌아와도 그대로다.
 */
export function StudyScreen({
  bookmarks,
  progress: readingProgress,
  writingProgress,
  mode: savedMode,
  choices: savedChoices,
  soundSupported,
  onModeChange,
  onChoicesChange,
  onStart,
}: StudyScreenProps) {
  const [shuffle, setShuffle] = useState(false);
  const shuffleId = useId();
  const modeName = useId();
  const choicesName = useId();

  // 소리를 낼 수 없는 기기에서는 저장된 설정이 소리 쪽이어도 쓸 수 있는 쪽으로 보여 준다.
  const mode: StudyMode = savedMode === 'listen' && !soundSupported ? 'read' : savedMode;
  const choices: ChoiceStyle = soundSupported ? savedChoices : 'romaji';
  const roundLength = ROUND_LENGTH[mode];
  // 쓰기에서는 쓰기 숙련도로 복습할·약한 문자를 정한다(2026-11-30 개발자 결정).
  const progress = mode === 'write' ? writingProgress : readingProgress;

  const special: Array<{ id: string; label: string; icon: string; kana: number; empty: string }> =
    [
      {
        id: MINE_RANGE_ID,
        label: '내 문자',
        icon: '★',
        kana: bookmarkedKana(bookmarks).length,
        empty: '아직 없어요',
      },
      {
        id: REVIEW_RANGE_ID,
        label: '복습할 문자',
        icon: '↻',
        kana: reviewKana(progress).length,
        empty: '오늘은 없어요',
      },
      {
        id: WEAK_RANGE_ID,
        label: '약한 문자',
        icon: '!',
        kana: weakKana(progress).length,
        empty: '아직 없어요',
      },
    ];

  function detail(count: number): string {
    if (roundLength === undefined || count <= roundLength) {
      return `${count}자`;
    }
    return mode === 'write' ? `${count}자 중 ${roundLength}자` : `${count}자 중 ${roundLength}문제`;
  }

  return (
    <>
      <header className="aiueo__screen-head">
        <h1 className="aiueo__screen-title">학습</h1>
        <p className="aiueo__lead">방식을 고르고, 익힐 글자 묶음을 눌러 시작해요.</p>
      </header>

      <fieldset className="study__group">
        <legend className="study__legend">방식</legend>
        <div className="segmented segmented--modes">
          {MODES.map((item) => {
            const disabled = item.mode === 'listen' && !soundSupported;
            return (
              <label
                key={item.mode}
                className={`segmented__option${disabled ? ' segmented__option--disabled' : ''}`}
              >
                <input
                  type="radio"
                  name={modeName}
                  value={item.mode}
                  checked={mode === item.mode}
                  disabled={disabled}
                  onChange={() => onModeChange(item.mode)}
                />
                <span className="segmented__label">{item.label}</span>
                <span className="segmented__detail">{item.detail}</span>
              </label>
            );
          })}
        </div>
        {!soundSupported && <p className="study__note">듣고 고르기: {NO_SOUND}</p>}
      </fieldset>

      {mode === 'cards' && (
        <label className="aiueo__switch" htmlFor={shuffleId}>
          <input
            id={shuffleId}
            type="checkbox"
            checked={shuffle}
            onChange={(event) => setShuffle(event.target.checked)}
          />
          <span>순서 섞기</span>
        </label>
      )}

      {mode === 'read' && (
        <fieldset className="study__group">
          <legend className="study__legend">보기</legend>
          <div className="segmented segmented--two">
            <label className="segmented__option">
              <input
                type="radio"
                name={choicesName}
                value="romaji"
                checked={choices === 'romaji'}
                onChange={() => onChoicesChange('romaji')}
              />
              <span className="segmented__label">로마자</span>
              <span className="segmented__detail">ka · ki · ku</span>
            </label>
            <label
              className={`segmented__option${soundSupported ? '' : ' segmented__option--disabled'}`}
            >
              <input
                type="radio"
                name={choicesName}
                value="sound"
                checked={choices === 'sound'}
                disabled={!soundSupported}
                onChange={() => onChoicesChange('sound')}
              />
              <span className="segmented__label">소리</span>
              <span className="segmented__detail">표기 없이 귀로</span>
            </label>
          </div>
          {!soundSupported && <p className="study__note">소리 보기: {NO_SOUND}</p>}
        </fieldset>
      )}

      {mode === 'listen' && (
        <p className="aiueo__lead">소리를 듣고 알맞은 글자를 골라요. 문제마다 ▶ 듣기를 눌러요.</p>
      )}

      {mode === 'word' && (
        <p className="aiueo__lead">
          뜻을 보고 단어 속 빈칸에 들어갈 글자를 골라요. ▶ 단어 듣기로 소리도 들을 수 있어요.
        </p>
      )}

      {mode === 'write' && (
        <p className="aiueo__lead">
          획순을 보고, 따라 쓰고, 안내선 없이 써요. 복습할·약한 문자는 쓰기 기록으로 골라요.
        </p>
      )}

      <ul className="ranges" aria-label="학습 범위">
        {special.map((item) => (
          <li key={item.id}>
            <RangeButton
              label={item.label}
              detail={item.kana > 0 ? detail(item.kana) : item.empty}
              preview={item.icon}
              disabled={item.kana === 0}
              onClick={() => onStart(item.id, mode, shuffle)}
            />
          </li>
        ))}
        {FIXED_RANGES.map((range) => (
          <li key={range.id}>
            <RangeButton
              label={range.label}
              detail={detail(range.kana.length)}
              preview={previewOf(range)}
              previewLang="ja"
              onClick={() => onStart(range.id, mode, shuffle)}
            />
          </li>
        ))}
      </ul>
    </>
  );
}

function previewOf(range: StudyRange): string {
  return range.kana
    .slice(0, 5)
    .map((kana) => kana.char)
    .join('');
}

function RangeButton({
  label,
  detail,
  preview,
  previewLang,
  disabled = false,
  onClick,
}: {
  label: string;
  detail: string;
  preview: string;
  previewLang?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="ranges__item" onClick={onClick} disabled={disabled}>
      <span className="ranges__preview" lang={previewLang} aria-hidden>
        {preview}
      </span>
      <span className="ranges__label">{label}</span>
      <span className="ranges__detail">{detail}</span>
    </button>
  );
}
