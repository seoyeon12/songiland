import { STROKE_SOURCE } from '../data/strokes';
import './deck.css';
import './write.css';

/**
 * 정보·출처(기획서 6.2 고지 위치 2). 획순 데이터의 저작자·라이선스와 저장 방식을 알린다.
 * 원 저작자가 이 앱을 보증하는 것처럼 읽힐 말은 쓰지 않는다.
 */
export function AboutScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="app aiueo deck about">
      <header className="deck__bar">
        <button type="button" className="btn btn--ghost btn--small deck__back" onClick={onBack}>
          <span aria-hidden>←</span> 돌아가기
        </button>
      </header>

      <main className="deck__main about__main">
        <h1 className="about__title">정보·출처</h1>

        <section className="about__section" aria-labelledby="about-strokes">
          <h2 id="about-strokes">획순 데이터</h2>
          <p>
            획순 쓰기의 획 모양과 순서는 {STROKE_SOURCE.name}(© {STROKE_SOURCE.author})의 데이터를
            써요.
          </p>
          <ul>
            <li>
              출처: <a href={STROKE_SOURCE.url}>{STROKE_SOURCE.url.replace(/^https?:\/\//, '')}</a> (
              {STROKE_SOURCE.release})
            </li>
            <li>
              라이선스: <a href={STROKE_SOURCE.licenseUrl}>{STROKE_SOURCE.license}</a>
            </li>
            <li>
              바꾼 점: 히라가나만 골라 앱에서 쓰기 좋은 형식(JSON)으로 옮겼어요. 획 모양과 순서는 바꾸지
              않았어요.
            </li>
          </ul>
          <p className="about__small">
            옮긴 획 데이터는 같은 {STROKE_SOURCE.license} 조건으로 공개해요. {STROKE_SOURCE.name}와 그
            저작자는 이 앱과 관계가 없고, 이 앱을 보증하지 않아요.
          </p>
        </section>

        <section className="about__section" aria-labelledby="about-sound">
          <h2 id="about-sound">소리</h2>
          <p>
            지금은 기기에 들어 있는 일본어 음성으로 임시로 소리를 내요. 검수한 발음 파일은 나중에
            넣을 예정이에요.
          </p>
        </section>

        <section className="about__section" aria-labelledby="about-data">
          <h2 id="about-data">기록 저장</h2>
          <p>
            내 문자, 숙련도, 설정은 이 브라우저에만 저장하고 어디로도 보내지 않아요. 로그인이나
            계정은 없어요.
          </p>
        </section>

        <section className="about__section" aria-labelledby="about-oss">
          <h2 id="about-oss">오픈소스</h2>
          <p>
            React(MIT 라이선스)로 만들었어요. 자세한 고지는 송이랜드 저장소의
            THIRD_PARTY_NOTICES.md에 있어요.
          </p>
        </section>
      </main>
    </div>
  );
}
