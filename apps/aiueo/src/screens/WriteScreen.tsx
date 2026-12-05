import { useId, useState, type MouseEvent } from 'react';
import { routeUrl, type WriteRoute } from '../app/router';
import type { PlayResult } from '../audio/player';
import { ResultPanel, type Result } from '../components/ResultPanel';
import type { KanaChar } from '../data/kana';
import { strokesOf } from '../data/strokes';
import type { Point } from '../features/writing/geometry';
import { judgeStroke, prepareStrokes } from '../features/writing/judge';
import {
  isStepDone,
  practiceReducer,
  startPractice,
  type PracticeAction,
  type PracticeStep,
} from '../features/writing/practice';
import { StrokeOrder, StrokePad } from '../features/writing/StrokeViews';
import {
  MINE_RANGE_ID,
  resolveRange,
  REVIEW_RANGE_ID,
  shuffled,
  WEAK_RANGE_ID,
  type StudyProgress,
} from '../study/ranges';
import './deck.css';
import './quiz.css';
import './write.css';

export type WriteScreenProps = {
  route: WriteRoute;
  bookmarks: ReadonlySet<string>;
  /** 쓰기 숙련도와 오늘 날짜. 복습할·약한 문자 범위를 풀 때 시작하면서 한 번만 읽는다. */
  progress: StudyProgress;
  /** 소리 재생. 반드시 터치·클릭 처리 안에서 부른다(iOS). */
  onPlay: (kana: KanaChar) => PlayResult;
  /** 안내선 없이 끝까지 쓴 결과를 쓰기 숙련도에 남긴다. 실수 없이 썼으면 맞음. */
  onAnswer: (kana: KanaChar, correct: boolean) => void;
  onToggleBookmark: (id: string) => void;
  onRestart: () => void;
  onAbout: () => void;
  onBack: () => void;
};

const EMPTY_TEXT: Record<string, string> = {
  [MINE_RANGE_ID]: '담은 문자가 없어요. 문자표나 카드에서 ☆를 눌러 담아 보세요.',
  [REVIEW_RANGE_ID]: '오늘 다시 써 볼 문자가 없어요.',
  [WEAK_RANGE_ID]: '약한 문자가 없어요. 안내선 없이 써 보면 자주 틀린 문자가 여기에 모여요.',
};

const STEPS: ReadonlyArray<{ step: PracticeStep; label: string }> = [
  { step: 'watch', label: '① 보기' },
  { step: 'trace', label: '② 따라 쓰기' },
  { step: 'free', label: '③ 혼자 쓰기' },
];

/**
 * 획순 쓰기(기획서 6.2). 범위의 글자를 하나씩 ① 보기 → ② 따라 쓰기 → ③ 혼자 쓰기로 연습한다.
 * 글자 목록은 시작할 때 고정한다. ③을 끝까지 쓰면 쓰기 숙련도에 한 번 남기고 다음 글자로 넘어갈 수 있다.
 */
export function WriteScreen({
  route,
  bookmarks,
  progress,
  onPlay,
  onAnswer,
  onToggleBookmark,
  onRestart,
  onAbout,
  onBack,
}: WriteScreenProps) {
  const [session] = useState(() => {
    const range = resolveRange(route.range, bookmarks, progress);
    if (!range) {
      return null;
    }
    const kana = range.kana.filter((item) => strokesOf(item).length > 0);
    return { label: range.label, kana: route.shuffle ? shuffled(kana, route.shuffle) : kana };
  });
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Result[]>([]);

  const list = session?.kana ?? [];
  const current = list[index];
  const done = session !== null && list.length > 0 && index >= list.length;

  function complete(kana: KanaChar, clean: boolean) {
    onAnswer(kana, clean);
    setResults((previous) => [...previous, { kana, correct: clean }]);
  }

  return (
    <div className="app aiueo deck write">
      <header className="deck__bar">
        <button type="button" className="btn btn--ghost btn--small deck__back" onClick={onBack}>
          <span aria-hidden>←</span> {session?.label ?? '쓰기'}
        </button>
        {current && (
          <span className="deck__progress" aria-label={`${list.length}자 중 ${index + 1}번째`}>
            {index + 1} / {list.length}
          </span>
        )}
      </header>

      <main className="deck__main write__main">
        <h1 className={done ? 'quiz__result-title' : 'visually-hidden'}>
          {done ? '결과' : `${session?.label ?? ''} 쓰기`}
        </h1>

        {!session && <Message text="없는 학습 범위예요." onBack={onBack} />}
        {session && list.length === 0 && (
          <Message text={EMPTY_TEXT[route.range] ?? '이 범위에는 문자가 없어요.'} onBack={onBack} />
        )}

        {current && (
          <CharacterPractice
            // 글자가 바뀌면 연습 단계를 처음부터.
            key={current.id}
            kana={current}
            isLast={index + 1 >= list.length}
            onPlay={onPlay}
            onComplete={(clean) => complete(current, clean)}
            onNext={() => {
              setIndex(index + 1);
              window.scrollTo(0, 0);
            }}
          />
        )}

        {done &&
          (results.length > 0 ? (
            <ResultPanel
              results={results}
              scoreText="실수 없이 썼어요"
              missedTitle="다시 써 볼 문자"
              perfectText="모두 실수 없이 썼어요!"
              bookmarks={bookmarks}
              onToggleBookmark={onToggleBookmark}
              onRestart={onRestart}
              onBack={onBack}
            />
          ) : (
            <Message text="이번에는 혼자 쓰기까지 마친 글자가 없어요." onBack={onBack} />
          ))}

        <p className="write__credit">
          획순 데이터:{' '}
          <a
            href={routeUrl({ screen: 'about' })}
            onClick={(event: MouseEvent<HTMLAnchorElement>) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
                return;
              }
              event.preventDefault();
              onAbout();
            }}
          >
            KanjiVG (CC BY-SA 3.0)
          </a>
        </p>
      </main>
    </div>
  );
}

function CharacterPractice({
  kana,
  isLast,
  onPlay,
  onComplete,
  onNext,
}: {
  kana: KanaChar;
  isLast: boolean;
  onPlay: (kana: KanaChar) => PlayResult;
  onComplete: (clean: boolean) => void;
  onNext: () => void;
}) {
  const [paths] = useState(() => strokesOf(kana));
  const [strokes] = useState(() => prepareStrokes(paths));
  const [state, setState] = useState(() => startPractice(paths.length));
  const [playKey, setPlayKey] = useState(0);
  const stepName = useId();

  /** 진행을 바꾸고, ③을 처음 끝냈을 때 그 처리 안에서 결과를 남긴다. */
  function apply(action: PracticeAction) {
    const next = practiceReducer(state, action);
    setState(next);
    if (state.freeResult === null && next.freeResult !== null) {
      onComplete(next.freeResult === 'clean');
    }
  }

  function onStroke(points: Point[]) {
    apply({ type: 'stroke', verdict: judgeStroke(points, strokes, state.stroke) });
  }

  const stepDone = isStepDone(state);
  const writing = state.step !== 'watch';
  const padLabel =
    state.step === 'trace'
      ? `${kana.char} 따라 쓰는 칸. 흐린 글자 위에 손가락으로 획을 그어요.`
      : `${kana.char} 쓰는 칸. 안내선 없이 손가락으로 획을 그어요.`;

  return (
    <>
      <div className="write__head">
        <span className="write__kana" lang="ja">
          {kana.char}
        </span>
        <span className="write__reading">
          {kana.romaji} · {kana.hangul} · {paths.length}획
        </span>
        <button
          type="button"
          className="btn btn--small write__sound"
          onClick={() => onPlay(kana)}
          aria-label={`${kana.char} 소리 듣기`}
        >
          <span aria-hidden>🔊</span>
        </button>
      </div>

      <fieldset className="study__group write__steps">
        <legend className="visually-hidden">연습 단계</legend>
        <div className="segmented">
          {STEPS.map((item) => (
            <label key={item.step} className="segmented__option">
              <input
                type="radio"
                name={stepName}
                value={item.step}
                checked={state.step === item.step}
                onChange={() => {
                  apply({ type: 'step', step: item.step });
                  if (item.step === 'watch') {
                    setPlayKey((key) => key + 1);
                  }
                }}
              />
              <span className="segmented__label">{item.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="write__stage">
        {writing ? (
          <StrokePad
            paths={paths}
            guide={state.step === 'trace'}
            done={state.stroke}
            hint={state.hint}
            hintKey={state.hintKey}
            locked={stepDone}
            label={padLabel}
            onStroke={onStroke}
          />
        ) : (
          <StrokeOrder
            paths={paths}
            playKey={playKey}
            label={`${kana.char} 획순, ${paths.length}획`}
          />
        )}
      </div>

      <p className={`write__message${stepDone ? ' write__message--done' : ''}`} aria-live="polite">
        {state.message}
        {/* 같은 말이 연달아 나와도 화면 읽기 프로그램이 다시 읽도록 내용을 조금 바꾼다. */}
        {state.messageKey % 2 === 1 ? '\u00a0' : ''}
      </p>

      <div className="write__actions">
        {state.step === 'watch' && (
          <>
            <button type="button" className="btn btn--large" onClick={() => setPlayKey((key) => key + 1)}>
              다시 보기
            </button>
            <button
              type="button"
              className="btn btn--primary btn--large"
              onClick={() => apply({ type: 'step', step: 'trace' })}
            >
              따라 쓰기 →
            </button>
          </>
        )}
        {writing && !stepDone && (
          <>
            <button type="button" className="btn btn--large" onClick={() => apply({ type: 'hint' })}>
              힌트
            </button>
            <button type="button" className="btn btn--large" onClick={() => apply({ type: 'again' })}>
              처음부터
            </button>
          </>
        )}
        {state.step === 'trace' && stepDone && (
          <>
            <button type="button" className="btn btn--large" onClick={() => apply({ type: 'again' })}>
              다시 쓰기
            </button>
            <button
              type="button"
              className="btn btn--primary btn--large"
              onClick={() => apply({ type: 'step', step: 'free' })}
              autoFocus
            >
              혼자 쓰기 →
            </button>
          </>
        )}
        {state.step === 'free' && stepDone && (
          <>
            <button type="button" className="btn btn--large" onClick={() => apply({ type: 'again' })}>
              다시 쓰기
            </button>
            <button type="button" className="btn btn--primary btn--large" onClick={onNext} autoFocus>
              {isLast ? '결과 보기' : '다음 글자'}
            </button>
          </>
        )}
      </div>
    </>
  );
}

function Message({ text, onBack }: { text: string; onBack: () => void }) {
  return (
    <div className="deck__message">
      <p>{text}</p>
      <button type="button" className="btn btn--primary" onClick={onBack}>
        돌아가기
      </button>
    </div>
  );
}
