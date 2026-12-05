import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { KanaAudio, PlayResult } from '../audio/player';
import { HIRAGANA_SEION, type KanaChar } from '../data/kana';
import { STROKE_SOURCE, STROKE_VIEW_BOX, strokesOf } from '../data/strokes';
import { buildWordQuiz } from '../features/quiz/questions';
import { resample, strokePoints, type Point } from '../features/writing/geometry';
import { createProgressStore, STORE_KEY } from '../progress/store';
import { App } from './App';

/**
 * 가짜 재생기. `canPlay`는 미리 확인한 결과(기본은 `play` 결과와 같다).
 * 목소리 목록을 늦게 받아 미리 확인은 통과했는데 실제로는 못 내는 기기를 흉내 내려면 따로 준다.
 */
function fakeAudio(result: PlayResult = 'speech', canPlay = result !== 'unavailable') {
  const played: string[] = [];
  const audio: KanaAudio = {
    play(kana: KanaChar) {
      played.push(kana.char);
      return result;
    },
    canPlay: () => canPlay,
    playWord(word) {
      played.push(word.text);
      return result;
    },
  };
  return { audio, played };
}

/** 2026-11-28 오전 10시(기기 시간대). */
const NOW = new Date(2026, 10, 28, 10, 0);

function renderApp(
  path = '/',
  result?: PlayResult,
  { canPlay, now = NOW }: { canPlay?: boolean; now?: Date } = {},
) {
  window.history.replaceState(null, '', path);
  const { audio, played } = fakeAudio(result, canPlay);
  const store = createProgressStore(window.localStorage);
  render(<App audio={audio} store={store} now={() => now} />);
  return { played, store };
}

function kanaByChar(char: string | null | undefined): KanaChar {
  const kana = HIRAGANA_SEION.find((item) => item.char === char);
  if (!kana) {
    throw new Error(`no kana ${char}`);
  }
  return kana;
}

/** 지금 문제(문자 보고 고르기)의 정답 문자. */
function promptKana(): KanaChar {
  return kanaByChar(document.querySelector('.quiz__kana')?.textContent);
}

function choices() {
  return within(screen.getByRole('list', { name: '보기' })).getAllByRole('button');
}

function live() {
  return document.querySelector('[aria-live="polite"]') as HTMLElement;
}

function chartCell(id: string) {
  const cell = document.querySelector(`[data-kana-id="${id}"]`);
  if (!cell) {
    throw new Error(`no cell ${id}`);
  }
  return within(cell as HTMLElement).getByRole('button');
}

function card() {
  return screen.getByRole('button', { description: /카드를 눌러|다시 누르면/ });
}

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('chart tab', () => {
  it('shows the app name, the portal link and the 46-character chart', () => {
    renderApp();
    expect(screen.getByRole('heading', { level: 1, name: '아이우에오' })).toBeVisible();
    expect(screen.getByRole('link', { name: /송이랜드/ })).toHaveAttribute(
      'href',
      'http://localhost:5173/',
    );
    const chart = screen.getByRole('table', { name: '히라가나 청음 오십음도' });
    expect(chart.querySelectorAll('.chart__kana')).toHaveLength(46);
    expect(within(chart).getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      'a', 'i', 'u', 'e', 'o',
    ]);
  });

  it('keeps the empty gojūon slots as empty cells', () => {
    renderApp();
    const yaRow = screen.getByRole('row', { name: /や행/ });
    expect(within(yaRow).getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      'やya야', '', 'ゆyu유', '', 'よyo요',
    ]);
  });

  it('plays a character and opens its card showing the reading', () => {
    const { played } = renderApp();
    fireEvent.click(chartCell('hiragana-tsu'));
    expect(played).toEqual(['つ']);
    expect(window.location.pathname).toBe('/cards/seion');
    expect(window.location.search).toContain('at=hiragana-tsu');
    expect(card()).toHaveTextContent('つtsu츠');
    expect(screen.getByText('18 / 46')).toBeInTheDocument();
  });

  it('tells the learner when the device cannot make the sound', () => {
    renderApp('/', 'unavailable');
    fireEvent.click(chartCell('hiragana-a'));
    expect(screen.getByRole('status')).toHaveTextContent('이 기기에서는 아직 소리를 낼 수 없어요.');
  });
});

describe('cards', () => {
  it('flips a card to reveal and play the reading, then moves on face down', () => {
    const { played } = renderApp('/cards/row-ka');
    expect(card()).toHaveTextContent(/^か$/);
    fireEvent.click(card());
    expect(card()).toHaveTextContent('かka카');
    expect(played).toEqual(['か']);

    fireEvent.click(screen.getByRole('button', { name: '다음 카드' }));
    expect(card()).toHaveTextContent(/^き$/);
    expect(window.location.search).toBe('?at=hiragana-ki');
  });

  it('moves with the arrow keys and wraps from the last card', () => {
    renderApp('/cards/row-ya');
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(card()).toHaveTextContent(/^よ$/);
    fireEvent.click(screen.getByRole('button', { name: '처음 카드로' }));
    expect(card()).toHaveTextContent(/^や$/);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(card()).toHaveTextContent(/^や$/);
  });

  it('swipes left to the next card without flipping', () => {
    renderApp('/cards/row-a');
    const stage = card().parentElement as HTMLElement;
    fireEvent.pointerDown(stage, { clientX: 200, clientY: 100 });
    fireEvent.pointerUp(stage, { clientX: 100, clientY: 110 });
    fireEvent.click(card());
    expect(card()).toHaveTextContent(/^い$/);
  });

  it('lets the learner pick a range from the cards tab', () => {
    renderApp('/cards');
    expect(screen.getByRole('button', { name: /내 문자/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /さ행/ }));
    expect(window.location.pathname).toBe('/cards/row-sa');
    expect(card()).toHaveTextContent(/^さ$/);
  });

  it('opens a shuffled deck with the seed in the address', () => {
    renderApp('/cards');
    fireEvent.click(screen.getByRole('checkbox', { name: '순서 섞기' }));
    fireEvent.click(screen.getByRole('button', { name: /히라가나 청음 전체/ }));
    expect(window.location.search).toMatch(/^\?shuffle=\d+$/);
  });

  it('goes back to the study tab when opened directly', () => {
    renderApp('/cards/row-ka');
    fireEvent.click(screen.getByRole('button', { name: /か행/ }));
    expect(window.location.pathname).toBe('/study');
    expect(screen.getByRole('heading', { name: '학습' })).toBeVisible();
  });
});

describe('bookmarks', () => {
  it('collects characters into 내 문자 and saves them', () => {
    const { store } = renderApp('/cards/row-ka');
    const bookmark = screen.getByRole('button', { name: '내 문자에 담기' });
    expect(bookmark).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(bookmark);
    expect(bookmark).toHaveAttribute('aria-pressed', 'true');
    expect(store.bookmarks().has('hiragana-ka')).toBe(true);
    expect(window.localStorage.getItem(STORE_KEY)).toContain('hiragana-ka');
  });

  it('marks bookmarked characters on the chart and lists them in 내 문자', () => {
    window.localStorage.setItem(
      STORE_KEY,
      JSON.stringify({ version: 1, bookmarks: ['hiragana-nu', 'hiragana-me'] }),
    );
    const { played } = renderApp('/mine');
    expect(screen.getByRole('link', { name: '내 문자 2자' })).toHaveAttribute('aria-current', 'page');
    const list = screen.getByRole('list', { name: '담은 문자' });
    expect(within(list).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'ぬnu', 'めme',
    ]);

    fireEvent.click(within(list).getByRole('button', { name: /め/ }));
    expect(played).toEqual(['め']);
    expect(window.location.pathname).toBe('/cards/mine');
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
  });

  it('keeps a card in the 내 문자 deck after un-bookmarking it mid-session', () => {
    window.localStorage.setItem(
      STORE_KEY,
      JSON.stringify({ version: 1, bookmarks: ['hiragana-a', 'hiragana-i'] }),
    );
    renderApp('/cards/mine');
    fireEvent.click(screen.getByRole('button', { name: '내 문자에 담기' }));
    expect(card()).toHaveTextContent(/^あ$/);
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
  });

  it('shows an empty state before anything is bookmarked', () => {
    renderApp('/mine');
    expect(screen.getByText(/누르면 여기에 모여요/)).toBeVisible();
    expect(screen.queryByRole('button', { name: '카드로 보기' })).toBeNull();
  });

  it('switches tabs without stacking history', () => {
    renderApp('/');
    const length = window.history.length;
    fireEvent.click(screen.getByRole('link', { name: /학습/ }));
    expect(window.location.pathname).toBe('/study');
    expect(window.history.length).toBe(length);
  });
});

describe('notice', () => {
  it('hides the sound notice after a few seconds', () => {
    vi.useFakeTimers();
    renderApp('/', 'unavailable');
    fireEvent.click(chartCell('hiragana-a'));
    expect(screen.getByRole('status')).not.toBeEmptyDOMElement();
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});

describe('read quiz (문자 → 발음)', () => {
  function startRowQuiz(row: RegExp) {
    fireEvent.click(screen.getByRole('radio', { name: /보고 고르기/ }));
    fireEvent.click(screen.getByRole('button', { name: row }));
  }

  it('runs a row once with romaji choices and records reading mastery', () => {
    const { store, played } = renderApp('/study');
    startRowQuiz(/か행/);
    expect(window.location.pathname).toBe('/quiz/row-ka');
    expect(window.location.search).toMatch(/^\?shuffle=\d+$/);
    expect(screen.getByText('1 / 5')).toBeInTheDocument();

    const asked: string[] = [];
    for (let step = 0; step < 5; step += 1) {
      const answer = promptKana();
      asked.push(answer.char);
      expect(choices()).toHaveLength(4);
      fireEvent.click(within(screen.getByRole('list', { name: '보기' })).getByRole('button', { name: answer.romaji }));
      expect(live()).toHaveTextContent(`정답! ${answer.char}, ${answer.romaji}`);
      // 답을 낸 그 클릭 안에서 정답 소리를 낸다.
      expect(played.at(-1)).toBe(answer.char);
      fireEvent.click(screen.getByRole('button', { name: step < 4 ? '다음 문제' : '결과 보기' }));
    }
    expect([...asked].sort()).toEqual(['か', 'き', 'く', 'け', 'こ'].sort());
    expect(screen.getByRole('heading', { name: '결과' })).toBeVisible();
    expect(screen.getByText('모두 맞혔어요! 🎉')).toBeVisible();
    expect(store.mastery().reading['hiragana-ka']).toEqual({ box: 2, due: '2026-11-29', recent: [1] });
  });

  it('marks a wrong answer, then offers to bookmark the missed character', () => {
    const { store } = renderApp('/study');
    startRowQuiz(/や행/);
    const answer = promptKana();
    const wrong = choices().find((button) => button.textContent !== answer.romaji) as HTMLElement;
    fireEvent.click(wrong);
    expect(live()).toHaveTextContent(`아쉬워요. 정답은 ${answer.char}, ${answer.romaji}`);
    expect(choices().every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.getByRole('button', { name: `${answer.romaji}, 정답` })).toBeInTheDocument();
    expect(store.mastery().reading[answer.id]).toMatchObject({ box: 1, due: '2026-11-28' });

    for (let step = 1; step < 3; step += 1) {
      fireEvent.click(screen.getByRole('button', { name: /다음 문제|결과 보기/ }));
      fireEvent.click(within(screen.getByRole('list', { name: '보기' })).getByRole('button', { name: promptKana().romaji }));
    }
    fireEvent.click(screen.getByRole('button', { name: '결과 보기' }));
    expect(document.querySelector('.quiz__score')).toHaveTextContent('2 / 3 맞혔어요');
    const missed = within(screen.getByRole('list', { name: '틀린 문자' })).getAllByRole('button');
    expect(missed).toHaveLength(1);
    expect(missed[0]).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: '☆ 틀린 문자 모두 담기' }));
    expect(store.bookmarks().has(answer.id)).toBe(true);
    expect(missed[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '★ 모두 담았어요' })).toBeDisabled();
  });

  it('remembers the chosen mode and choice style for next time', () => {
    const { store } = renderApp('/study');
    fireEvent.click(screen.getByRole('radio', { name: /보고 고르기/ }));
    fireEvent.click(screen.getByRole('radio', { name: /^소리/ }));
    expect(store.settings()).toEqual({ studyMode: 'read', quizChoices: 'sound' });
    fireEvent.click(screen.getByRole('button', { name: /あ행/ }));
    expect(window.location.search).toMatch(/^\?choices=sound&shuffle=\d+$/);

    cleanupAndRender('/study', NOW);
    expect(screen.getByRole('radio', { name: /보고 고르기/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /^소리/ })).toBeChecked();
  });

  it('caps the whole chart at ten questions', () => {
    renderApp('/quiz/seion?shuffle=5');
    expect(screen.getByText('1 / 10')).toBeInTheDocument();
  });

  it('quizzes only the bookmarked characters from 내 문자', () => {
    window.localStorage.setItem(
      STORE_KEY,
      JSON.stringify({ version: 1, bookmarks: ['hiragana-nu', 'hiragana-me'] }),
    );
    renderApp('/mine');
    fireEvent.click(screen.getByRole('button', { name: '퀴즈 풀기' }));
    expect(window.location.pathname).toBe('/quiz/mine');
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
    expect(['ぬ', 'め']).toContain(promptKana().char);
  });
});

describe('sound choices', () => {
  it('plays a choice on tap and answers only with 이걸로', () => {
    const { played } = renderApp('/quiz/row-a?choices=sound&shuffle=3');
    const answer = promptKana();
    const buttons = choices();
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      '보기 1 듣기', '보기 2 듣기', '보기 3 듣기', '보기 4 듣기',
    ]);
    // 보기에 로마자가 보이지 않는다.
    expect(buttons.some((button) => button.textContent?.includes(answer.romaji))).toBe(false);
    const confirm = screen.getByRole('button', { name: '이걸로' });
    expect(confirm).toBeDisabled();

    fireEvent.click(buttons[0] as HTMLElement);
    expect(played).toHaveLength(1);
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
    expect(confirm).toBeEnabled();
    expect(live()).toBeEmptyDOMElement();

    fireEvent.click(confirm);
    expect(live()).toHaveTextContent(/정답|아쉬워요/);
    expect(played.at(-1)).toBe(answer.char);
  });

  it('switches to romaji choices when the device turns out to have no voice', () => {
    renderApp('/quiz/row-a?choices=sound&shuffle=3', 'unavailable', { canPlay: true });
    fireEvent.click(choices()[0] as HTMLElement);
    expect(live()).toHaveTextContent('로마자 보기로 바꿨어요');
    expect(choices().map((button) => button.textContent)).toContain(promptKana().romaji);
  });
});

describe('listen quiz (소리 → 문자)', () => {
  it('waits for ▶ 듣기 before playing anything, then plays each next question on tap', () => {
    const { played, store } = renderApp('/study');
    fireEvent.click(screen.getByRole('radio', { name: /듣고 고르기/ }));
    fireEvent.click(screen.getByRole('button', { name: /さ행/ }));
    expect(window.location.search).toMatch(/^\?mode=listen&shuffle=\d+$/);

    // 화면이 뜨기만 해서는 소리가 나지 않는다(iOS는 터치 밖 재생을 막는다).
    expect(played).toEqual([]);
    expect(choices().every((button) => (button as HTMLButtonElement).disabled)).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /듣기/ }));
    expect(played).toHaveLength(1);
    const first = kanaByChar(played[0]);
    expect(screen.getByRole('button', { name: /다시 듣기/ })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('list', { name: '보기' })).getByRole('button', { name: first.char }));
    expect(live()).toHaveTextContent(`정답! ${first.char}`);
    expect(store.mastery().reading[first.id]?.box).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: '다음 문제' }));
    // "다음 문제" 클릭 안에서 바로 다음 소리를 낸다.
    expect(played).toHaveLength(2);
    expect(choices().every((button) => !(button as HTMLButtonElement).disabled)).toBe(true);
  });

  it('offers to switch to the read quiz on a device without a Japanese voice', () => {
    renderApp('/quiz/row-a?mode=listen&shuffle=2', 'unavailable');
    expect(screen.getByText(/듣고 고르기를 할 수 없어요/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '보고 고르기로 바꾸기' }));
    expect(window.location.search).toBe('?shuffle=2');
    expect(choices().map((button) => button.textContent)).toContain(promptKana().romaji);
  });

  it('falls back the same way when ▶ 듣기 finds no voice', () => {
    renderApp('/quiz/row-a?mode=listen&shuffle=2', 'unavailable', { canPlay: true });
    fireEvent.click(screen.getByRole('button', { name: /듣기/ }));
    expect(screen.getByRole('button', { name: '보고 고르기로 바꾸기' })).toBeVisible();
  });

  it('disables sound-only options up front when the device has no voice', () => {
    renderApp('/study', 'unavailable');
    expect(screen.getByRole('radio', { name: /듣고 고르기/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: /보고 고르기/ }));
    expect(screen.getByRole('radio', { name: /^소리/ })).toBeDisabled();
    expect(screen.getByText(/소리 보기: 이 기기에서는/)).toBeVisible();
  });
});

describe('mastery', () => {
  const saved = (reading: Record<string, unknown>) =>
    window.localStorage.setItem(
      STORE_KEY,
      JSON.stringify({ version: 2, bookmarks: [], mastery: { reading, writing: {} } }),
    );

  it('colours the chart by reading level', () => {
    saved({ 'hiragana-ka': { box: 3, due: '2026-12-01', recent: [1] } });
    renderApp('/');
    const cell = document.querySelector('[data-kana-id="hiragana-ka"]') as HTMLElement;
    expect(cell).toHaveAttribute('data-level', '3');
    expect(cell).toHaveTextContent('숙련도 3단계');
    expect(document.querySelector('[data-kana-id="hiragana-ki"]')).not.toHaveAttribute('data-level');
    expect(screen.getByRole('list', { name: '숙련도 색' })).toBeVisible();
  });

  it('lists 복습할 문자 by the injected date and 약한 문자 by recent misses', () => {
    saved({
      'hiragana-ka': { box: 3, due: '2026-12-01', recent: [1, 1] },
      'hiragana-ro': { box: 1, due: '2026-11-28', recent: [0] },
    });
    renderApp('/study', undefined, { now: new Date(2026, 11, 1, 8, 0) });
    expect(screen.getByRole('button', { name: /복습할 문자/ })).toHaveTextContent('2자');
    expect(screen.getByRole('button', { name: /약한 문자/ })).toHaveTextContent('1자');
    cleanupAndRender('/study', new Date(2026, 10, 28, 8, 0));
    expect(screen.getByRole('button', { name: /복습할 문자/ })).toHaveTextContent('1자');
  });

  it('starts a quiz from 복습할 문자', () => {
    saved({ 'hiragana-ro': { box: 1, due: '2026-11-28', recent: [0] } });
    renderApp('/study');
    fireEvent.click(screen.getByRole('radio', { name: /보고 고르기/ }));
    fireEvent.click(screen.getByRole('button', { name: /복습할 문자/ }));
    expect(window.location.pathname).toBe('/quiz/review');
    expect(promptKana().char).toBe('ろ');
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
  });
});

describe('writing (획순 쓰기)', () => {
  /** 쓰기 칸이 화면에서 109×109px을 차지한다고 치면 화면 좌표가 곧 획 좌표다. */
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: STROKE_VIEW_BOX,
      bottom: STROKE_VIEW_BOX,
      width: STROKE_VIEW_BOX,
      height: STROKE_VIEW_BOX,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
  });

  const savedWriting = (writing: Record<string, unknown>, bookmarks: string[] = []) =>
    window.localStorage.setItem(
      STORE_KEY,
      JSON.stringify({ version: 2, bookmarks, mastery: { reading: {}, writing } }),
    );

  function pad() {
    return document.querySelector('.pad__svg') as SVGSVGElement;
  }

  function writingKana(): KanaChar {
    return kanaByChar(document.querySelector('.write__kana')?.textContent);
  }

  /** 손가락으로 점들을 따라 긋는다. */
  function draw(points: readonly Point[]) {
    const [first, ...rest] = points as [Point, ...Point[]];
    const last = rest.at(-1) ?? first;
    fireEvent.pointerDown(pad(), { pointerId: 1, pointerType: 'touch', clientX: first.x, clientY: first.y });
    for (const point of rest) {
      fireEvent.pointerMove(pad(), { pointerId: 1, pointerType: 'touch', clientX: point.x, clientY: point.y });
    }
    fireEvent.pointerUp(pad(), { pointerId: 1, pointerType: 'touch', clientX: last.x, clientY: last.y });
  }

  function strokeOf(kana: KanaChar, index: number): Point[] {
    return resample(strokePoints(strokesOf(kana)[index] as string), 20);
  }

  /** 지금 단계의 획을 모두 순서대로 맞게 쓴다. */
  function writeAll(kana: KanaChar) {
    strokesOf(kana).forEach((_, index) => draw(strokeOf(kana, index)));
  }

  function steps() {
    return within(screen.getByRole('list', { name: '연습 단계' })).getAllByRole('listitem');
  }

  it('takes each new character through 보기 → 따라 쓰기 → 혼자 쓰기 and records writing mastery', () => {
    const { store, played } = renderApp('/study');
    fireEvent.click(screen.getByRole('radio', { name: /쓰기/ }));
    expect(store.settings().studyMode).toBe('write');
    fireEvent.click(screen.getByRole('button', { name: /か행/ }));
    expect(window.location.pathname).toBe('/write/row-ka');
    expect(window.location.search).toMatch(/^\?shuffle=\d+$/);
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
    // 화면이 뜰 때는 조용하다.
    expect(played).toEqual([]);

    const written: string[] = [];
    for (let step = 0; step < 5; step += 1) {
      const kana = writingKana();
      const count = strokesOf(kana).length;
      written.push(kana.char);

      // ① 획순 보기: 획마다 번호가 붙고, 아직 쓸 수 없다.
      expect(steps().map((item) => item.textContent)).toEqual(['1. 획순 보기', '2. 따라 쓰기', '3. 혼자 쓰기']);
      expect(steps()[0]).toHaveAttribute('aria-current', 'step');
      expect(pad()).toHaveAttribute('data-writable', 'false');
      expect(pad().querySelectorAll('.pad__model .pad__draw')).toHaveLength(count);
      expect(pad().querySelectorAll('.pad__model .pad__number')).toHaveLength(count);
      fireEvent.click(screen.getByRole('button', { name: '따라 쓰기' }));

      // ② 흐린 안내선 위에 따라 쓴다.
      expect(steps()[1]).toHaveAttribute('aria-current', 'step');
      expect(pad().querySelectorAll('.pad__guide path')).toHaveLength(count);
      writeAll(kana);
      expect(pad().querySelectorAll('.pad__inks polyline')).toHaveLength(count);
      expect(live()).toHaveTextContent(`${kana.char} 다 썼어요. 이제 안내선 없이 써 봐요.`);
      // 따라 쓰기는 숙련도에 넣지 않는다.
      expect(store.mastery().writing[kana.id]).toBeUndefined();
      fireEvent.click(screen.getByRole('button', { name: '안내선 없이 쓰기' }));

      // ③ 안내선 없이 쓴다.
      expect(steps()[2]).toHaveAttribute('aria-current', 'step');
      expect(pad().querySelector('.pad__guide')).toBeNull();
      expect(pad().querySelectorAll('.pad__inks polyline')).toHaveLength(0);
      for (let index = 0; index < count; index += 1) {
        draw(strokeOf(kana, index));
        if (index < count - 1) {
          expect(live()).toHaveTextContent(`${index + 1}획째 맞았어요.`);
        }
      }
      expect(live()).toHaveTextContent(`잘 썼어요! ${kana.char}, ${kana.romaji}`);
      // 다 쓰면 본보기를 겹쳐 보여 주고 더 쓸 수 없다.
      expect(pad().querySelectorAll('.pad__compare path')).toHaveLength(count);
      expect(pad()).toHaveAttribute('data-writable', 'false');
      expect(store.mastery().writing[kana.id]).toEqual({ box: 2, due: '2026-11-29', recent: [1] });

      fireEvent.click(screen.getByRole('button', { name: step < 4 ? '다음 문자' : '결과 보기' }));
      if (step < 4) {
        // 다음 문자의 소리는 그 버튼을 누른 처리 안에서 낸다.
        expect(played.at(-1)).toBe(writingKana().char);
      }
    }
    expect(played).toHaveLength(4);
    expect([...written].sort()).toEqual(['か', 'き', 'く', 'け', 'こ'].sort());
    expect(screen.getByRole('heading', { name: '결과' })).toBeVisible();
    expect(document.querySelector('.quiz__score')).toHaveTextContent('5 / 5 힌트 없이 썼어요');
    expect(screen.getByText('모두 힌트 없이 썼어요! 🎉')).toBeVisible();
    // 쓰기는 읽기 숙련도를 건드리지 않는다.
    expect(store.mastery().reading).toEqual({});

    fireEvent.click(screen.getByRole('button', { name: '한 판 더' }));
    expect(window.location.pathname).toBe('/write/row-ka');
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
  });

  it('redoes only the missed stroke, hints after two misses and records the character as missed', () => {
    savedWriting({}, ['hiragana-ko']);
    const { store } = renderApp('/write/mine?shuffle=1');
    const kana = kanaByChar('こ');
    fireEvent.click(screen.getByRole('button', { name: '따라 쓰기' }));
    writeAll(kana);
    fireEvent.click(screen.getByRole('button', { name: '안내선 없이 쓰기' }));

    draw(strokeOf(kana, 0));
    expect(live()).toHaveTextContent('1획째 맞았어요.');

    // 둘째 획을 거꾸로 쓴다. 한 번 틀리면 힌트 없이 그 획만 다시.
    draw(strokeOf(kana, 1).reverse());
    expect(live()).toHaveTextContent('다시 써 봐요. 쓰는 방향이 달라요.');
    expect(pad().querySelectorAll('.pad__inks polyline')).toHaveLength(1);
    expect(pad().querySelector('.pad__rejected')).not.toBeNull();
    expect(pad().querySelector('.pad__hint')).toBeNull();
    expect(screen.queryByRole('button', { name: '이 획 넘어가기' })).toBeNull();

    // 같은 획을 두 번 틀리면 그 획의 힌트가 나온다.
    draw(strokeOf(kana, 1).map((point) => ({ x: point.x, y: point.y - 50 })));
    expect(live()).toHaveTextContent('다시 써 봐요. 시작하는 자리가 달라요. 힌트를 따라 써요.');
    expect(pad().querySelector('.pad__hint')).toHaveAttribute('data-hint-stroke', '2');
    expect(pad().querySelector('.pad__hint path')).toHaveAttribute('d', strokesOf(kana)[1]);
    expect(store.mastery().writing[kana.id]).toBeUndefined();

    draw(strokeOf(kana, 1));
    expect(live()).toHaveTextContent('힌트를 본 문자는 복습할 문자에 넣어 둘게요.');
    expect(pad().querySelector('.pad__hint')).toBeNull();
    expect(store.mastery().writing[kana.id]).toEqual({ box: 1, due: '2026-11-28', recent: [0] });

    fireEvent.click(screen.getByRole('button', { name: '결과 보기' }));
    expect(document.querySelector('.quiz__score')).toHaveTextContent('0 / 1 힌트 없이 썼어요');
    const hard = within(screen.getByRole('list', { name: '어려웠던 문자' })).getAllByRole('button');
    expect(hard).toHaveLength(1);
    // 이미 담아 둔 문자라 더 담을 것이 없다.
    expect(hard[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '★ 모두 담았어요' })).toBeDisabled();
  });

  it('says the order is wrong when a later stroke comes first', () => {
    savedWriting({}, ['hiragana-ko']);
    renderApp('/write/mine?shuffle=1');
    const kana = kanaByChar('こ');
    fireEvent.click(screen.getByRole('button', { name: '따라 쓰기' }));
    draw(strokeOf(kana, 1));
    expect(live()).toHaveTextContent('다시 써 봐요. 획 순서가 달라요. 뒤에 쓸 획을 먼저 썼어요.');
    expect(pad().querySelectorAll('.pad__inks polyline')).toHaveLength(0);
  });

  it('links the stroke data credit under the writing pad to 정보·출처', () => {
    renderApp('/write/row-a?shuffle=1');
    fireEvent.click(screen.getByRole('link', { name: /KanjiVG/ }));
    expect(window.location.pathname).toBe('/about');
    expect(screen.getByRole('heading', { name: '정보·출처' })).toBeVisible();
  });

  it('forgives one miss on a stroke', () => {
    savedWriting({ 'hiragana-ko': { box: 3, due: '2026-11-28', recent: [1, 1] } }, ['hiragana-ko']);
    const { store } = renderApp('/write/mine?shuffle=1');
    const kana = kanaByChar('こ');
    draw(strokeOf(kana, 0).reverse());
    draw(strokeOf(kana, 0));
    draw(strokeOf(kana, 1).reverse());
    draw(strokeOf(kana, 1));
    expect(live()).toHaveTextContent('잘 썼어요! こ, ko');
    expect(store.mastery().writing[kana.id]).toMatchObject({ box: 4, recent: [1, 1, 1] });
  });

  it('starts without the guide once a character reaches writing level 3', () => {
    savedWriting({ 'hiragana-shi': { box: 3, due: '2026-11-28', recent: [1, 1] } }, ['hiragana-shi']);
    renderApp('/write/mine?shuffle=1');
    expect(steps().map((item) => item.textContent)).toEqual(['혼자 쓰기']);
    expect(screen.queryByRole('button', { name: '따라 쓰기' })).toBeNull();
    expect(pad()).toHaveAttribute('data-writable', 'true');
    expect(pad().querySelector('.pad__guide')).toBeNull();
    expect(pad().querySelector('.pad__model')).toBeNull();
  });

  it('counts a hint the learner asks for, and lets a stuck learner skip the stroke', () => {
    savedWriting({ 'hiragana-shi': { box: 4, due: '2026-11-28', recent: [1] } }, ['hiragana-shi']);
    const { store } = renderApp('/write/mine?shuffle=1');
    const kana = kanaByChar('し');
    fireEvent.click(screen.getByRole('button', { name: '힌트 보기' }));
    expect(pad().querySelector('.pad__hint')).toHaveAttribute('data-hint-stroke', '1');
    expect(live()).toHaveTextContent('1획째 힌트예요. 따라 써요.');
    expect(screen.queryByRole('button', { name: '이 획 넘어가기' })).toBeNull();

    draw(strokeOf(kana, 0).reverse());
    draw(strokeOf(kana, 0).reverse());
    fireEvent.click(screen.getByRole('button', { name: '이 획 넘어가기' }));
    expect(pad().querySelectorAll('.pad__inks polyline')).toHaveLength(1);
    expect(store.mastery().writing[kana.id]).toMatchObject({ box: 1, recent: [1, 0] });
    expect(screen.getByRole('button', { name: '결과 보기' })).toBeVisible();
  });

  it('does not count a tap as a stroke, and ignores a second finger', () => {
    savedWriting({ 'hiragana-shi': { box: 3, due: '2026-11-28', recent: [1] } }, ['hiragana-shi']);
    renderApp('/write/mine?shuffle=1');
    const kana = kanaByChar('し');
    const before = live().textContent;
    draw([{ x: 50, y: 50 }, { x: 50.5, y: 50.5 }]);
    expect(live()).toHaveTextContent(before ?? '');
    expect(pad().querySelector('.pad__rejected')).toBeNull();

    const [first, ...rest] = strokeOf(kana, 0) as [Point, ...Point[]];
    fireEvent.pointerDown(pad(), { pointerId: 1, pointerType: 'touch', clientX: first.x, clientY: first.y });
    // 쓰는 도중에 닿은 다른 손가락은 획에 섞이지 않는다.
    fireEvent.pointerDown(pad(), { pointerId: 2, pointerType: 'touch', clientX: 5, clientY: 5 });
    fireEvent.pointerMove(pad(), { pointerId: 2, pointerType: 'touch', clientX: 100, clientY: 5 });
    for (const point of rest) {
      fireEvent.pointerMove(pad(), { pointerId: 1, pointerType: 'touch', clientX: point.x, clientY: point.y });
    }
    expect(pad().querySelector('.pad__live')).not.toBeNull();
    fireEvent.pointerUp(pad(), { pointerId: 2, pointerType: 'touch', clientX: 100, clientY: 5 });
    fireEvent.pointerUp(pad(), { pointerId: 1, pointerType: 'touch' });
    expect(live()).toHaveTextContent('잘 썼어요! し, shi');
    expect(pad().querySelector('.pad__live')).toBeNull();
  });

  it('drops a stroke the browser cancels', () => {
    savedWriting({ 'hiragana-shi': { box: 3, due: '2026-11-28', recent: [1] } }, ['hiragana-shi']);
    const { store } = renderApp('/write/mine?shuffle=1');
    const points = strokeOf(kanaByChar('し'), 0).reverse();
    fireEvent.pointerDown(pad(), { pointerId: 1, pointerType: 'touch', clientX: points[0]?.x, clientY: points[0]?.y });
    fireEvent.pointerMove(pad(), { pointerId: 1, pointerType: 'touch', clientX: points[9]?.x, clientY: points[9]?.y });
    fireEvent.pointerCancel(pad(), { pointerId: 1, pointerType: 'touch' });
    expect(pad().querySelector('.pad__live')).toBeNull();
    expect(pad().querySelector('.pad__rejected')).toBeNull();
    expect(store.mastery().writing['hiragana-shi']).toMatchObject({ box: 3 });
  });

  it('plays the character from the 🔊 button', () => {
    savedWriting({}, ['hiragana-shi']);
    const { played } = renderApp('/write/mine?shuffle=1');
    fireEvent.click(screen.getByRole('button', { name: 'し 듣기' }));
    expect(played).toEqual(['し']);
  });

  it('shows stroke numbers instead of the animation when motion is reduced', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    savedWriting({}, ['hiragana-ko']);
    renderApp('/write/mine?shuffle=1');
    expect(document.querySelector('.pad')).toHaveClass('pad--still');
    expect(pad().querySelectorAll('.pad__number')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /다시 보기/ })).toBeNull();
    expect(live()).toHaveTextContent('획 번호 순서대로');
    vi.unstubAllGlobals();
  });

  it('replays the stroke order animation on 다시 보기', () => {
    savedWriting({}, ['hiragana-ko']);
    renderApp('/write/mine?shuffle=1');
    expect(document.querySelector('.pad')).not.toHaveClass('pad--still');
    const first = pad().querySelector('.pad__model');
    fireEvent.click(screen.getByRole('button', { name: /다시 보기/ }));
    expect(pad().querySelector('.pad__model')).not.toBe(first);
  });

  it('caps the whole chart at ten characters', () => {
    renderApp('/write/seion?shuffle=5');
    expect(screen.getByText('1 / 10')).toBeInTheDocument();
  });

  it('picks 복습할 문자 and 약한 문자 from writing mastery in 쓰기', () => {
    window.localStorage.setItem(
      STORE_KEY,
      JSON.stringify({
        version: 2,
        bookmarks: [],
        mastery: {
          reading: { 'hiragana-ro': { box: 1, due: '2026-11-28', recent: [0] } },
          writing: {
            'hiragana-ka': { box: 2, due: '2026-11-28', recent: [1] },
            'hiragana-ki': { box: 1, due: '2026-11-28', recent: [0] },
          },
        },
      }),
    );
    renderApp('/study');
    // 카드·퀴즈는 읽기 숙련도를 본다.
    expect(screen.getByRole('button', { name: /복습할 문자/ })).toHaveTextContent('1자');
    fireEvent.click(screen.getByRole('radio', { name: /쓰기/ }));
    expect(screen.getByRole('button', { name: /복습할 문자/ })).toHaveTextContent('2자');
    expect(screen.getByRole('button', { name: /약한 문자/ })).toHaveTextContent('1자');
    expect(screen.getByRole('button', { name: /청음 전체/ })).toHaveTextContent('46자 중 10자');

    fireEvent.click(screen.getByRole('button', { name: /약한 문자/ }));
    expect(window.location.pathname).toBe('/write/weak');
    expect(writingKana().char).toBe('き');
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
  });

  it('writes the bookmarked characters from 내 문자', () => {
    savedWriting({}, ['hiragana-nu']);
    renderApp('/mine');
    fireEvent.click(screen.getByRole('button', { name: '써 보기' }));
    expect(window.location.pathname).toBe('/write/mine');
    expect(writingKana().char).toBe('ぬ');
  });

  it('explains an empty or unknown range and goes back to the study tab', () => {
    renderApp('/write/review');
    expect(screen.getByText('오늘 다시 쓸 문자가 없어요.')).toBeVisible();
    cleanup();
    renderApp('/write/nowhere');
    expect(screen.getByText('없는 학습 범위예요.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '돌아가기' }));
    expect(window.location.pathname).toBe('/study');
  });
});

describe('chart mastery toggle', () => {
  it('switches the chart colours between reading and writing levels', () => {
    window.localStorage.setItem(
      STORE_KEY,
      JSON.stringify({
        version: 2,
        bookmarks: [],
        mastery: {
          reading: { 'hiragana-ka': { box: 3, due: '2026-12-01', recent: [1] } },
          writing: { 'hiragana-ki': { box: 2, due: '2026-11-29', recent: [1] } },
        },
      }),
    );
    renderApp('/');
    const cell = (id: string) => document.querySelector(`[data-kana-id="${id}"]`) as HTMLElement;
    expect(screen.getByRole('radio', { name: '읽기' })).toBeChecked();
    expect(cell('hiragana-ka')).toHaveAttribute('data-level', '3');
    expect(cell('hiragana-ki')).not.toHaveAttribute('data-level');

    fireEvent.click(screen.getByRole('radio', { name: '쓰기' }));
    expect(cell('hiragana-ka')).not.toHaveAttribute('data-level');
    expect(cell('hiragana-ki')).toHaveAttribute('data-level', '2');

    // 다른 탭에 다녀와도 고른 쪽이 그대로다.
    fireEvent.click(screen.getByRole('link', { name: '학습' }));
    fireEvent.click(screen.getByRole('link', { name: '문자표' }));
    expect(screen.getByRole('radio', { name: '쓰기' })).toBeChecked();
  });
});

describe('정보·출처', () => {
  it('credits the stroke data with links to KanjiVG and its licence', () => {
    renderApp('/');
    fireEvent.click(screen.getByRole('link', { name: '정보·출처' }));
    expect(window.location.pathname).toBe('/about');
    expect(screen.getByRole('heading', { level: 1, name: '정보·출처' })).toBeVisible();
    expect(
      screen.getByText(`획순 데이터: ${STROKE_SOURCE.name} © ${STROKE_SOURCE.author}`),
    ).toBeVisible();
    expect(screen.getByText('획순 데이터: KanjiVG © Ulrich Apel')).toBeVisible();
    expect(screen.getByRole('link', { name: 'KanjiVG 누리집' })).toHaveAttribute(
      'href',
      'http://kanjivg.tagaini.net',
    );
    expect(screen.getByRole('link', { name: 'CC BY-SA 3.0' })).toHaveAttribute(
      'href',
      'https://creativecommons.org/licenses/by-sa/3.0/',
    );
    expect(screen.getByText(/기준 배포본 r20260714/)).toBeVisible();
    // 원 저작자가 이 앱을 보증하는 것처럼 읽히지 않게, 관계가 없음을 밝힌다.
    expect(screen.getByText(/이 앱과 관계가 없고, 이 앱을 보증하지 않아요/)).toBeVisible();
  });

  it('is reachable from every tab and goes back to the chart when opened directly', () => {
    renderApp('/mine');
    expect(screen.getByRole('link', { name: '정보·출처' })).toHaveAttribute('href', '/about');
    cleanup();
    renderApp('/about');
    fireEvent.click(screen.getByRole('button', { name: /돌아가기/ }));
    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('heading', { level: 1, name: '아이우에오' })).toBeVisible();
  });
});

function cleanupAndRender(path: string, now: Date) {
  cleanup();
  renderApp(path, undefined, { now });
}

describe('words (단어 속 문자 고르기)', () => {
  const ROW_KA = HIRAGANA_SEION.filter((kana) => kana.row === 'ka');

  /** 같은 시드로 화면과 같은 문제 목록을 만든다(숙련도가 비어 있을 때). */
  function expected(seed: number) {
    return buildWordQuiz(ROW_KA, { seed, mastery: {}, today: '2026-11-28' });
  }

  function choiceByChar(char: string) {
    return within(screen.getByRole('list', { name: '보기' })).getByRole('button', {
      name: new RegExp(`^${char}`),
    });
  }

  it('starts from the study tab and fills the blank, playing the word and saving reading', () => {
    const { store, played } = renderApp('/study');
    fireEvent.click(screen.getByRole('radio', { name: /단어/ }));
    expect(store.settings().studyMode).toBe('word');
    fireEvent.click(screen.getByRole('button', { name: /か행/ }));
    expect(window.location.pathname).toBe('/quiz/row-ka');
    expect(window.location.search).toMatch(/^\?mode=word&shuffle=\d+$/);
    expect(played).toEqual([]);
  });

  it('shows the word with a blank and its meaning, then reveals the reading', () => {
    const { store, played } = renderApp('/quiz/row-ka?mode=word&shuffle=5');
    const [first] = expected(5);
    if (!first?.word) {
      throw new Error('no word question');
    }
    const word = screen.getByRole('img', { name: /빈칸/ });
    expect(word).toHaveAccessibleName(expect.stringContaining(`뜻: ${first.word.word.meaning}`));
    expect(document.querySelectorAll('.word__cell--blank')).toHaveLength(first.word.blanks.length);
    expect(screen.getByText(first.word.word.meaning)).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /단어 듣기/ }));
    expect(played).toEqual([first.word.word.text]);

    fireEvent.click(choiceByChar(first.answer.char));
    expect(live()).toHaveTextContent(`정답! ${first.answer.char}`);
    expect(live()).toHaveTextContent(first.word.word.meaning);
    expect(played).toEqual([first.word.word.text, first.word.word.text]);
    expect(document.querySelector('.word__cell--filled')).toHaveTextContent(first.answer.char);
    expect(store.mastery().reading[first.answer.id]).toMatchObject({ box: 2 });
    expect(store.mastery().writing).toEqual({});
  });

  it('counts a wrong blank and offers the character on the result screen', () => {
    renderApp('/quiz/row-ka?mode=word&shuffle=5');
    const questions = expected(5);
    questions.forEach((question, index) => {
      const wrong = question.choices.find((choice) => choice.id !== question.answer.id);
      fireEvent.click(choiceByChar(index === 0 && wrong ? wrong.char : question.answer.char));
      fireEvent.click(
        screen.getByRole('button', { name: index + 1 < questions.length ? '다음 문제' : '결과 보기' }),
      );
    });
    expect(document.querySelector('.quiz__score')).toHaveTextContent(
      `${questions.length - 1} / ${questions.length} 맞혔어요`,
    );
    expect(screen.getByRole('list', { name: '틀린 문자' })).toHaveTextContent(
      questions[0]?.answer.char ?? '',
    );
  });

  it('hides the word sound on a device without a Japanese voice but still asks', () => {
    renderApp('/quiz/row-ka?mode=word&shuffle=5', 'unavailable');
    expect(screen.queryByRole('button', { name: /단어 듣기/ })).toBeNull();
    expect(screen.getByRole('img', { name: /빈칸/ })).toBeVisible();
  });

  it('runs on the bookmarks from 내 문자', () => {
    const { store } = renderApp('/mine');
    cleanup();
    store.toggleBookmark('hiragana-wo');
    renderApp('/mine');
    fireEvent.click(screen.getByRole('button', { name: '단어 풀기' }));
    expect(window.location.pathname).toBe('/quiz/mine');
    expect(screen.getByText('1 / 1')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /빈칸/ })).toHaveAccessibleName(/뜻: (책을 읽다|꽃을 보다)/);
  });

  it('shows example words on the back of a card', () => {
    renderApp('/cards/seion?at=hiragana-ne&reveal=1');
    expect(card()).toHaveTextContent('ねこ');
    expect(card()).toHaveTextContent('고양이');
  });
});
