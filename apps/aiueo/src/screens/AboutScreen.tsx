import { STROKE_SOURCE } from '../data/strokes';
import './deck.css';

export type AboutScreenProps = {
  onBack: () => void;
};

/**
 * 정보·출처(기획서 6.2 고지 위치 2번). 획 데이터의 출처·저작자·라이선스를 앱 안에서 밝힌다.
 * 이름·저작자·주소·라이선스는 데이터 파일에 든 값(`STROKE_SOURCE`)을 그대로 쓴다.
 * 원 저작자가 이 앱을 보증하는 것처럼 읽힐 문구는 쓰지 않는다.
 */
export function AboutScreen({ onBack }: AboutScreenProps) {
  return (
    <div className="app aiueo deck about">
      <header className="deck__bar">
        <button type="button" className="btn btn--ghost btn--small deck__back" onClick={onBack}>
          <span aria-hidden>←</span> 돌아가기
        </button>
      </header>

      <main className="deck__main about__main">
        <h1 className="about__title">정보·출처</h1>

        <section className="about__section" aria-labelledby="about-app">
          <h2 id="about-app" className="about__head">
            아이우에오
          </h2>
          <p>
            일본어 첫 글자를 보고, 듣고, 쓰며 익히는 학습 앱이에요. 내 문자와 숙련도는 이 브라우저에만
            저장하고 서버로 보내지 않아요.
          </p>
          <p>
            소리는 아직 기기에 든 일본어 음성으로 임시로 들려줘요. 기기에 따라 발음이 다르거나 소리가
            나지 않을 수 있어요.
          </p>
        </section>

        <section className="about__section" aria-labelledby="about-strokes">
          <h2 id="about-strokes" className="about__head">
            획순 데이터
          </h2>
          <p className="about__credit">
            획순 데이터: {STROKE_SOURCE.name} © {STROKE_SOURCE.author}
          </p>
          <ul className="about__links">
            <li>
              <a href={STROKE_SOURCE.url} target="_blank" rel="noreferrer">
                {STROKE_SOURCE.name} 누리집
              </a>
              <span className="about__detail">기준 배포본 {STROKE_SOURCE.release}</span>
            </li>
            <li>
              <a href={STROKE_SOURCE.licenseUrl} target="_blank" rel="noreferrer">
                {STROKE_SOURCE.license}
              </a>
              <span className="about__detail">크리에이티브 커먼즈 저작자표시-동일조건변경허락 3.0</span>
            </li>
          </ul>
          <p>
            바꾼 점: 히라가나 청음 46자만 골라, 획의 모양과 순서는 그대로 두고 앱에서 읽는 형식(JSON)으로
            옮겼어요. 획 번호 글자와 스타일은 뺐어요. 이렇게 옮긴 획 데이터도 같은{' '}
            {STROKE_SOURCE.license}로 배포해요.
          </p>
          <p>
            {STROKE_SOURCE.name}와 그 저작자는 이 앱과 관계가 없고, 이 앱을 보증하지 않아요.
          </p>
        </section>
      </main>
    </div>
  );
}
