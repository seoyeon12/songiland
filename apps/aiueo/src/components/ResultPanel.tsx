import type { KanaChar } from '../data/kana';

/** 한 판에서 문자 하나의 결과. 퀴즈는 맞혔는가, 쓰기는 실수 없이 썼는가. */
export type Result = { kana: KanaChar; correct: boolean };

export type ResultPanelProps = {
  results: readonly Result[];
  /** 점수 뒤에 붙는 말(예: "맞혔어요"). */
  scoreText: string;
  /** 틀린 문자 목록의 제목(예: "틀린 문자"). */
  missedTitle: string;
  /** 모두 해냈을 때의 말(예: "모두 맞혔어요!"). */
  perfectText: string;
  bookmarks: ReadonlySet<string>;
  onToggleBookmark: (id: string) => void;
  onRestart: () => void;
  onBack: () => void;
};

/** 결과 화면: 점수와 틀린 문자, 틀린 문자를 내 문자에 담자는 제안(기획서 8장 "학습"). */
export function ResultPanel({
  results,
  scoreText,
  missedTitle,
  perfectText,
  bookmarks,
  onToggleBookmark,
  onRestart,
  onBack,
}: ResultPanelProps) {
  const score = results.filter((result) => result.correct).length;
  const wrong = [
    ...new Map(
      results.filter((result) => !result.correct).map((result) => [result.kana.id, result.kana]),
    ).values(),
  ];
  const unsaved = wrong.filter((kana) => !bookmarks.has(kana.id));

  return (
    <section className="quiz__result" aria-label="결과">
      <p className="quiz__score">
        <strong>{score}</strong> / {results.length} {scoreText}
      </p>

      {wrong.length === 0 ? (
        <p className="quiz__perfect">{perfectText} 🎉</p>
      ) : (
        <>
          <h2 className="quiz__result-head">{missedTitle}</h2>
          <p className="aiueo__lead">내 문자에 담아 두면 따로 모아 다시 익힐 수 있어요.</p>
          <ul className="quiz__wrong" aria-label={missedTitle}>
            {wrong.map((kana) => {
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
            {unsaved.length === 0 ? '★ 모두 담았어요' : `☆ ${missedTitle} 모두 담기`}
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
