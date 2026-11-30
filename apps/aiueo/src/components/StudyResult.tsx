import type { KanaChar } from '../data/kana';

export type StudyResultItem = { kana: KanaChar; correct: boolean };

export type StudyResultText = {
  /** 점수 뒤에 붙는 말. "3 / 5 맞혔어요". */
  score: string;
  perfect: string;
  /** 놓친 문자 목록의 제목이자 목록 이름. */
  missed: string;
  /** 놓친 문자를 한 번에 담는 버튼. */
  saveAll: string;
};

const QUIZ_TEXT: StudyResultText = {
  score: '맞혔어요',
  perfect: '모두 맞혔어요! 🎉',
  missed: '틀린 문자',
  saveAll: '☆ 틀린 문자 모두 담기',
};

export type StudyResultProps = {
  results: readonly StudyResultItem[];
  bookmarks: ReadonlySet<string>;
  /** 방식에 맞는 문구. 없으면 퀴즈 문구. */
  text?: StudyResultText;
  onToggleBookmark: (id: string) => void;
  /** 같은 범위·방식으로 한 판 더. */
  onRestart: () => void;
  onBack: () => void;
};

/**
 * 한 판의 결과(기획서 6.4, 8장 "학습"): 점수, 놓친 문자, 내 문자에 담기 제안.
 * 퀴즈와 쓰기가 같은 화면을 쓴다. 스타일은 quiz.css에 있다.
 */
export function StudyResult({
  results,
  bookmarks,
  text = QUIZ_TEXT,
  onToggleBookmark,
  onRestart,
  onBack,
}: StudyResultProps) {
  const score = results.filter((result) => result.correct).length;
  const missed = [
    ...new Map(
      results.filter((result) => !result.correct).map((result) => [result.kana.id, result.kana]),
    ).values(),
  ];
  const unsaved = missed.filter((kana) => !bookmarks.has(kana.id));

  return (
    <section className="quiz__result" aria-label="결과">
      <p className="quiz__score">
        <strong>{score}</strong> / {results.length} {text.score}
      </p>

      {missed.length === 0 ? (
        <p className="quiz__perfect">{text.perfect}</p>
      ) : (
        <>
          <h2 className="quiz__result-head">{text.missed}</h2>
          <p className="aiueo__lead">내 문자에 담아 두면 따로 모아 다시 익힐 수 있어요.</p>
          <ul className="quiz__wrong" aria-label={text.missed}>
            {missed.map((kana) => {
              const saved = bookmarks.has(kana.id);
              return (
                <li key={kana.id}>
                  <button
                    type="button"
                    className={`quiz__wrong-item${saved ? ' quiz__wrong-item--on' : ''}`}
                    onClick={() => onToggleBookmark(kana.id)}
                    aria-pressed={saved}
                    aria-label={`${kana.char} ${kana.romaji} 내 문자에 담기`}
                  >
                    <span className="quiz__wrong-kana" lang="ja" aria-hidden>
                      {kana.char}
                    </span>
                    <span className="quiz__wrong-romaji" aria-hidden>
                      {kana.romaji}
                    </span>
                    <span className="quiz__wrong-mark" aria-hidden>
                      {saved ? '★' : '☆'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="btn"
            disabled={unsaved.length === 0}
            onClick={() => unsaved.forEach((kana) => onToggleBookmark(kana.id))}
          >
            {unsaved.length === 0 ? '★ 모두 담았어요' : text.saveAll}
          </button>
        </>
      )}

      <div className="quiz__result-actions">
        <button type="button" className="btn btn--primary btn--large" onClick={onRestart}>
          한 판 더
        </button>
        <button type="button" className="btn btn--large" onClick={onBack}>
          돌아가기
        </button>
      </div>
    </section>
  );
}
