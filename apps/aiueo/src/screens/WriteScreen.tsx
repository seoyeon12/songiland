import { useState, type MouseEvent } from 'react';
import { routeUrl, type WriteRoute } from '../app/router';
import type { PlayResult } from '../audio/player';
import { StudyResult, type StudyResultItem, type StudyResultText } from '../components/StudyResult';
import type { KanaChar } from '../data/kana';
import { strokesOf } from '../data/strokes';
import { strokePoints, type Point } from '../features/writing/geometry';
import { judgeStrokeInOrder, type StrokeFault } from '../features/writing/judge';
import {
  afterStroke,
  buildWriteSession,
  MISSES_BEFORE_HINT,
  NO_STROKES,
  withHint,
  type StrokeProgress,
  type WriteStage,
} from '../features/writing/session';
import { useReducedMotion } from '../features/writing/useReducedMotion';
import { WritingPad } from '../features/writing/WritingPad';
import {
  MINE_RANGE_ID,
  resolveRange,
  REVIEW_RANGE_ID,
  WEAK_RANGE_ID,
  type StudyProgress,
} from '../study/ranges';
import './deck.css';
import './quiz.css';

export type WriteScreenProps = {
  route: WriteRoute;
  bookmarks: ReadonlySet<string>;
  /** 쓰기 숙련도와 오늘 날짜. 쓸 문자와 단계를 정할 때 한 번만 읽는다. */
  progress: StudyProgress;
  /** 미리 확인한 결과로 이 기기에서 일본어 소리를 낼 수 있는가. */
  soundSupported: boolean;
  /** 소리 재생. 반드시 터치·클릭 처리 안에서 부른다(iOS). */
  onPlay: (kana: KanaChar) => PlayResult;
  /** ③(안내선 없이 쓰기)을 끝낸 문자를 쓰기 숙련도에 반영한다. */
  onRecord: (kana: KanaChar, correct: boolean) => void;
  onToggleBookmark: (id: string) => void;
  /** 같은 범위로 새로 섞어 한 판 더. */
  onRestart: () => void;
  /** 정보·출처(획 데이터 고지) 열기. */
  onAbout: () => void;
  onBack: () => void;
};

/** 주소에 시드가 없을 때(바로 들어온 경우) 쓰는 고정 시드. */
const FALLBACK_SEED = 1;

const EMPTY_TEXT: Record<string, string> = {
  [MINE_RANGE_ID]: '담은 문자가 없어요. 문자표나 카드에서 ☆를 눌러 담아 보세요.',
  [REVIEW_RANGE_ID]: '오늘 다시 쓸 문자가 없어요.',
  [WEAK_RANGE_ID]: '약한 문자가 없어요. 쓰기 연습을 하면 힌트를 자주 본 문자가 여기에 모여요.',
};

const STAGE_NAME: Record<WriteStage, string> = {
  watch: '획순 보기',
  trace: '따라 쓰기',
  write: '혼자 쓰기',
};

const FAULT_TEXT: Record<StrokeFault, string> = {
  order: '획 순서가 달라요. 뒤에 쓸 획을 먼저 썼어요.',
  short: '획이 너무 짧아요.',
  long: '획이 너무 길어요.',
  direction: '쓰는 방향이 달라요.',
  start: '시작하는 자리가 달라요.',
  end: '끝나는 자리가 달라요.',
  path: '획이 지나는 길이 달라요.',
};

const RESULT_TEXT: StudyResultText = {
  score: '힌트 없이 썼어요',
  perfect: '모두 힌트 없이 썼어요! 🎉',
  missed: '어려웠던 문자',
  saveAll: '☆ 어려웠던 문자 모두 담기',
};

type Status = { id: number; text: string; tone: 'right' | 'miss' };

/**
 * 획순 쓰기(기획서 6.2). 한 문자를 ① 획순 보기 → ② 안내선 따라 쓰기 → ③ 안내선 없이 쓰기로 연습한다.
 * 쓰기 숙련도가 3단계 이상인 문자는 ③부터 한다.
 *
 * - 획마다 느슨하게 판정한다. 틀리면 그 획만 다시 쓰고, 같은 획을 두 번 틀리면 그 획의 힌트가 나온다.
 * - ③을 힌트 없이 끝내면 맞음, 힌트를 봤으면 틀림으로 쓰기 숙련도에 기록한다. ①②는 기록하지 않는다.
 * - 쓸 문자와 문자별 단계는 시작할 때 고정한다. 쓰다가 숙련도가 바뀌어도 이번 판은 그대로다.
 */
export function WriteScreen({
  route,
  bookmarks,
  progress,
  soundSupported,
  onPlay,
  onRecord,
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
    const items = buildWriteSession(range.kana, {
      seed: route.shuffle ?? FALLBACK_SEED,
      mastery: progress.mastery,
      today: progress.today,
    });
    return { label: range.label, items };
  });
  const still = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const [strokeProgress, setStrokeProgress] = useState<StrokeProgress>(NO_STROKES);
  /** 이 단계에서 통과한 획(쓴 그대로). */
  const [inks, setInks] = useState<Point[][]>([]);
  const [rejected, setRejected] = useState<{ id: number; points: Point[] } | null>(null);
  /** 힌트 애니메이션과 ①의 획순 애니메이션을 다시 틀 때 올린다. */
  const [hintRun, setHintRun] = useState(0);
  const [replay, setReplay] = useState(0);
  const [results, setResults] = useState<StudyResultItem[]>([]);
  const [status, setStatus] = useState<Status | null>(null);

  const items = session?.items ?? [];
  const item = items[index];
  const done = session !== null && items.length > 0 && index >= items.length;
  const stage: WriteStage = item?.stages[stageIndex] ?? 'write';
  const strokes = item ? strokesOf(item.kana) : [];
  const complete = stage !== 'watch' && strokes.length > 0 && strokeProgress.done >= strokes.length;
  const isLastStage = item ? stageIndex >= item.stages.length - 1 : true;

  function say(text: string, tone: Status['tone']) {
    setStatus((previous) => ({ id: (previous?.id ?? 0) + 1, text, tone }));
  }

  function resetStrokes() {
    setStrokeProgress(NO_STROKES);
    setInks([]);
    setRejected(null);
    setStatus(null);
  }

  /** 한 단계의 획을 다 썼다. ③이면 숙련도에 기록한다. */
  function finishStage(kana: KanaChar, hinted: boolean) {
    if (stage !== 'write') {
      say(`${kana.char} 다 썼어요. 이제 안내선 없이 써 봐요.`, 'right');
      return;
    }
    const correct = !hinted;
    onRecord(kana, correct);
    setResults((previous) => [...previous, { kana, correct }]);
    say(
      correct
        ? `잘 썼어요! ${kana.char}, ${kana.romaji}`
        : `${kana.char}, ${kana.romaji}. 끝까지 썼어요. 힌트를 본 문자는 복습할 문자에 넣어 둘게요.`,
      correct ? 'right' : 'miss',
    );
  }

  /** 획 하나가 통과했다. `points`는 칸에 남길 획이다. */
  function accept(kana: KanaChar, points: Point[]) {
    const next = afterStroke(strokeProgress, true);
    setStrokeProgress(next);
    setInks((previous) => [...previous, points]);
    setRejected(null);
    if (next.done >= strokes.length) {
      finishStage(kana, next.hinted);
    } else {
      say(`${next.done}획째 맞았어요.`, 'right');
    }
  }

  function onStroke(points: Point[]) {
    const path = strokes[strokeProgress.done];
    if (!item || !path || stage === 'watch') {
      return;
    }
    const verdict = judgeStrokeInOrder(points, strokes, strokeProgress.done);
    if (verdict.ok) {
      accept(item.kana, points);
      return;
    }
    const next = afterStroke(strokeProgress, false);
    setStrokeProgress(next);
    setRejected((previous) => ({ id: (previous?.id ?? 0) + 1, points }));
    if (next.hint) {
      setHintRun((run) => run + 1);
    }
    say(
      `다시 써 봐요. ${FAULT_TEXT[verdict.fault]}${next.hint ? ' 힌트를 따라 써요.' : ''}`,
      'miss',
    );
  }

  function showHint() {
    setStrokeProgress(withHint(strokeProgress));
    setHintRun((run) => run + 1);
    say(`${strokeProgress.done + 1}획째 힌트예요. 따라 써요.`, 'miss');
  }

  /** 힌트를 보고도 통과하지 못하는 획을 넘어간다. 본보기 획을 대신 남긴다. */
  function skipStroke() {
    const path = strokes[strokeProgress.done];
    if (item && path) {
      accept(item.kana, [...strokePoints(path)]);
    }
  }

  function nextStage() {
    setStageIndex(stageIndex + 1);
    resetStrokes();
  }

  function nextKana() {
    const nextIndex = index + 1;
    setIndex(nextIndex);
    setStageIndex(0);
    resetStrokes();
    const upcoming = items[nextIndex];
    // 다음 문자의 소리를 이 버튼 처리 안에서 바로 낸다. 소리를 낼 수 없는 기기에서는 조용히 넘어간다.
    if (upcoming && soundSupported) {
      onPlay(upcoming.kana);
    }
  }

  const instruction =
    stage === 'watch'
      ? still
        ? '획 번호 순서대로, 번호가 있는 쪽에서 시작해요.'
        : '획이 그려지는 순서와 방향을 봐요.'
      : stage === 'trace'
        ? '흐린 글자 위에 순서대로 따라 써요. 점에서 시작해요.'
        : '안내선 없이 순서대로 써요.';

  function openAbout(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    onAbout();
  }

  const score = results.filter((result) => result.correct).length;
  const canSkip = strokeProgress.hint && strokeProgress.misses >= MISSES_BEFORE_HINT;

  return (
    <div className="app aiueo deck quiz write">
      <header className="deck__bar">
        <button type="button" className="btn btn--ghost btn--small deck__back" onClick={onBack}>
          <span aria-hidden>←</span> {session?.label ?? '쓰기'}
        </button>
        {item && (
          <span className="deck__progress" aria-label={`${items.length}자 중 ${index + 1}번째`}>
            {index + 1} / {items.length}
          </span>
        )}
      </header>

      <main className="deck__main write__main">
        <h1 className={done ? 'quiz__result-title' : 'visually-hidden'}>
          {done ? '결과' : `${session?.label ?? ''} 쓰기`}
        </h1>

        {!session && <WriteMessage text="없는 학습 범위예요." onBack={onBack} />}
        {session && items.length === 0 && (
          <WriteMessage text={EMPTY_TEXT[route.range] ?? '이 범위에는 문자가 없어요.'} onBack={onBack} />
        )}

        {item && (
          <>
            <div className="write__prompt">
              <span className="write__kana" lang="ja">
                {item.kana.char}
              </span>
              <span className="write__reading">
                {item.kana.romaji}
                <span>{item.kana.hangul}</span>
              </span>
              <button
                type="button"
                className="btn write__sound"
                onClick={() => onPlay(item.kana)}
                aria-label={`${item.kana.char} 듣기`}
              >
                <span aria-hidden>🔊</span>
              </button>
            </div>

            <ol className="write__steps" aria-label="연습 단계">
              {item.stages.map((name, position) => (
                <li
                  key={name}
                  className="write__step"
                  aria-current={position === stageIndex ? 'step' : undefined}
                >
                  {item.stages.length > 1 ? `${position + 1}. ` : ''}
                  {STAGE_NAME[name]}
                </li>
              ))}
            </ol>

            <WritingPad
              // 문자나 단계가 바뀌면 쓰던 획을 버린다.
              key={`${item.kana.id}:${stage}`}
              strokes={strokes}
              stage={stage}
              inks={inks}
              rejected={rejected}
              hint={
                strokeProgress.hint && !complete
                  ? { stroke: strokeProgress.done, id: hintRun }
                  : null
              }
              compare={complete && stage === 'write'}
              writable={stage !== 'watch' && !complete}
              replay={replay}
              still={still}
              label={
                stage === 'watch'
                  ? `${item.kana.char} 획순, ${strokes.length}획`
                  : `${item.kana.char} 쓰기 칸. ${strokes.length}획 중 ${Math.min(strokeProgress.done + 1, strokes.length)}획째`
              }
              onStroke={onStroke}
            />

            <p
              className={`write__status${status ? ` write__status--${status.tone}` : ''}`}
              aria-live="polite"
            >
              {/* 같은 말이 이어져도 다시 읽어 주도록 안내마다 새 요소로 바꾼다. */}
              <span key={status?.id ?? `${index}:${stage}`}>{status?.text ?? instruction}</span>
            </p>

            <div className="write__actions">
              {stage === 'watch' && (
                <>
                  {!still && (
                    <button type="button" className="btn" onClick={() => setReplay(replay + 1)}>
                      <span aria-hidden>↺</span> 다시 보기
                    </button>
                  )}
                  <button type="button" className="btn btn--primary" onClick={nextStage}>
                    따라 쓰기
                  </button>
                </>
              )}
              {stage !== 'watch' && !complete && (
                <>
                  <button type="button" className="btn" onClick={showHint}>
                    힌트 보기
                  </button>
                  {canSkip && (
                    <button type="button" className="btn" onClick={skipStroke}>
                      이 획 넘어가기
                    </button>
                  )}
                </>
              )}
              {complete && !isLastStage && (
                <button type="button" className="btn btn--primary" onClick={nextStage} autoFocus>
                  안내선 없이 쓰기
                </button>
              )}
              {complete && isLastStage && (
                <button type="button" className="btn btn--primary" onClick={nextKana} autoFocus>
                  {index + 1 < items.length ? '다음 문자' : '결과 보기'}
                </button>
              )}
            </div>
          </>
        )}

        {done && (
          <>
            <p className="visually-hidden" aria-live="polite">
              {`${items.length}자 중 ${score}자를 힌트 없이 썼어요.`}
            </p>
            <StudyResult
              results={results}
              bookmarks={bookmarks}
              text={RESULT_TEXT}
              onToggleBookmark={onToggleBookmark}
              onRestart={onRestart}
              onBack={onBack}
            />
          </>
        )}

        {/* 획 데이터 출처 고지(기획서 6.2). 쓰는 화면에서 바로 닿게 둔다. */}
        <p className="write__credit">
          획순 데이터:{' '}
          <a href={routeUrl({ screen: 'about' })} onClick={openAbout}>
            KanjiVG (CC BY-SA 3.0)
          </a>
        </p>
      </main>
    </div>
  );
}

function WriteMessage({ text, onBack }: { text: string; onBack: () => void }) {
  return (
    <div className="deck__message">
      <p>{text}</p>
      <button type="button" className="btn btn--primary" onClick={onBack}>
        돌아가기
      </button>
    </div>
  );
}
