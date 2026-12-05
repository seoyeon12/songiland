import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { resample, strokePoints, toScreenSpace } from '../../src/features/writing/geometry';

/** 획 데이터. 브라우저 밖(테스트 쪽)에서 경로를 따라갈 점을 만들 때 쓴다. */
const STROKES = JSON.parse(
  readFileSync(new URL('../../src/data/strokes/hiragana.json', import.meta.url), 'utf8'),
) as { viewBox: number; chars: Record<string, string[]> };

function strokesOf(char: string): string[] {
  const strokes = STROKES.chars[char];
  if (!strokes) {
    throw new Error(`획 데이터에 없는 문자: ${char}`);
  }
  return strokes;
}

async function save(page: Page, state: Record<string, unknown>) {
  await page.goto('/');
  await page.evaluate(
    (value) => localStorage.setItem('songiland:aiueo:v1', JSON.stringify(value)),
    { version: 2, ...state },
  );
}

function saved(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('songiland:aiueo:v1') ?? '{}'));
}

/** 쓰기 칸에서 마우스로 획 경로를 따라 긋는다. `reverse`면 끝에서 시작해 거꾸로 긋는다. */
async function drawStroke(page: Page, pad: Locator, path: string, reverse = false) {
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  if (!box) {
    throw new Error('쓰기 칸이 화면에 없다');
  }
  const screen = { left: box.x, top: box.y, width: box.width, height: box.height };
  const points = resample(strokePoints(path), 18).map((point) =>
    toScreenSpace(point, screen, STROKES.viewBox),
  );
  if (reverse) {
    points.reverse();
  }
  const [first, ...rest] = points;
  if (!first) {
    throw new Error('그릴 점이 없다');
  }
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const point of rest) {
    await page.mouse.move(point.x, point.y);
  }
  await page.mouse.up();
}

test('writes a character from the stroke order to the unguided stage', async ({ page }) => {
  await save(page, { bookmarks: ['hiragana-a'] });
  await page.goto('/study');
  await page.getByText('쓰기', { exact: true }).click();
  await page.getByRole('button', { name: /내 문자/ }).click();
  await expect(page).toHaveURL(/\/write\/mine\?shuffle=\d+$/);
  await expect(page.getByText('1 / 1')).toBeVisible();

  const pad = page.locator('.pad__svg');
  const status = page.locator('[aria-live="polite"]');
  const strokes = strokesOf('あ');

  // ① 획순 보기: 획은 SVG 경로로 그려진다(글꼴이 없어도 보인다).
  await expect(pad.locator('.pad__model .pad__draw')).toHaveCount(3);
  await expect(pad.locator('.pad__model .pad__number')).toHaveCount(3);
  // 획을 순서대로 그린다: 뒤 획일수록 늦게 시작하고, 다 그리면 획이 끝까지 보인다.
  const drawn = pad.locator('.pad__model .pad__draw');
  await expect(drawn.first()).toHaveCSS('animation-name', 'pad-draw');
  const delays = await drawn.evaluateAll((paths) =>
    paths.map((path) => Number.parseFloat(getComputedStyle(path).animationDelay)),
  );
  expect(delays[0]).toBe(0);
  expect(delays[1]).toBeGreaterThan(delays[0] as number);
  expect(delays[2]).toBeGreaterThan(delays[1] as number);
  await expect(drawn.last()).toHaveCSS('stroke-dashoffset', '0px', { timeout: 10_000 });
  await expect(drawn.last()).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: '따라 쓰기' }).click();

  // ② 흐린 안내선 위에 따라 쓴다.
  await expect(pad.locator('.pad__guide path')).toHaveCount(3);
  for (const [index, path] of strokes.entries()) {
    await drawStroke(page, pad, path);
    await expect(pad.locator('.pad__inks polyline')).toHaveCount(index + 1);
  }
  await expect(status).toContainText('이제 안내선 없이 써 봐요');
  await page.getByRole('button', { name: '안내선 없이 쓰기' }).click();

  // ③ 안내선 없이 쓴다.
  await expect(pad.locator('.pad__guide')).toHaveCount(0);
  await drawStroke(page, pad, strokes[0] as string);
  await expect(status).toContainText('1획째 맞았어요');
  await drawStroke(page, pad, strokes[1] as string);
  await expect(status).toContainText('2획째 맞았어요');
  await drawStroke(page, pad, strokes[2] as string);
  await expect(status).toContainText('잘 썼어요! あ, a');
  await expect(pad.locator('.pad__compare path')).toHaveCount(3);

  const state = await saved(page);
  expect(state.mastery.writing['hiragana-a']).toMatchObject({ box: 2, recent: [1] });
  expect(state.mastery.reading).toEqual({});

  await page.getByRole('button', { name: '결과 보기' }).click();
  await expect(page.locator('.quiz__score')).toHaveText('1 / 1 힌트 없이 썼어요');
  await page.getByRole('button', { name: '돌아가기' }).click();
  await expect(page).toHaveURL(/\/study$/);

  // 문자표에서 쓰기 숙련도로 바꿔 본다.
  await page.getByRole('link', { name: /문자표/ }).click();
  const cell = page.locator('[data-kana-id="hiragana-a"]');
  await expect(cell).not.toHaveAttribute('data-level', /\d/);
  await page.getByText('쓰기', { exact: true }).click();
  await expect(cell).toHaveAttribute('data-level', '2');
});

test('asks for a backwards stroke again and hints after two misses', async ({ page }) => {
  // 쓰기 숙련도 3단계 이상이면 안내선 없이 바로 쓴다.
  await save(page, {
    bookmarks: ['hiragana-ko'],
    mastery: {
      reading: {},
      writing: { 'hiragana-ko': { box: 3, due: '2026-11-01', recent: [1, 1] } },
    },
  });
  await page.goto('/write/mine?shuffle=1');
  const pad = page.locator('.pad__svg');
  const status = page.locator('[aria-live="polite"]');
  const [first, second] = strokesOf('こ') as [string, string];
  await expect(page.getByRole('list', { name: '연습 단계' }).getByRole('listitem')).toHaveText([
    '혼자 쓰기',
  ]);

  await drawStroke(page, pad, first, true);
  await expect(status).toContainText('다시 써 봐요. 쓰는 방향이 달라요.');
  await expect(pad.locator('.pad__hint')).toHaveCount(0);
  await expect(pad.locator('.pad__inks polyline')).toHaveCount(0);

  await drawStroke(page, pad, first, true);
  await expect(status).toContainText('힌트를 따라 써요');
  await expect(pad.locator('.pad__hint')).toHaveAttribute('data-hint-stroke', '1');

  await drawStroke(page, pad, first);
  await expect(pad.locator('.pad__hint')).toHaveCount(0);
  await drawStroke(page, pad, second);
  await expect(status).toContainText('힌트를 본 문자는');

  const state = await saved(page);
  expect(state.mastery.writing['hiragana-ko']).toMatchObject({ box: 1, recent: [1, 1, 0] });
  await page.getByRole('button', { name: '결과 보기' }).click();
  await expect(page.getByRole('list', { name: '어려웠던 문자' }).getByRole('button')).toHaveCount(1);
});

test('fits the writing screen on a phone without scrolling sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/write/row-a?shuffle=3');
  await expect(page.getByText('1 / 5')).toBeVisible();
  const pad = page.locator('.pad__svg');

  for (const next of ['따라 쓰기', null]) {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await pad.boundingBox();
    // 좌우 여백을 뺀 폭을 거의 다 쓰고, 정사각형이다.
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(260);
    expect(Math.abs((box?.width ?? 0) - (box?.height ?? 1))).toBeLessThan(1);
    for (const button of await page.getByRole('button').all()) {
      const size = await button.boundingBox();
      expect(size?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(size?.width ?? 0).toBeGreaterThanOrEqual(44);
    }
    if (next) {
      await page.getByRole('button', { name: next }).click();
    }
  }
  // 쓰는 동안 화면이 밀리지 않게 브라우저의 터치 동작을 끈다.
  await expect(pad).toHaveCSS('touch-action', 'none');
  await expect(page.locator('.pad')).toHaveCSS('touch-action', 'none');
});

test('shows stroke numbers without animation when motion is reduced', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/write/row-ka?shuffle=2');
  await expect(page.locator('.pad')).toHaveClass(/pad--still/);
  const first = page.locator('.pad__model .pad__draw').first();
  await expect(first).toHaveCSS('animation-name', 'none');
  await expect(first).toHaveCSS('opacity', '1');
  await expect(page.locator('.pad__model .pad__number').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /다시 보기/ })).toHaveCount(0);
  await expect(page.locator('[aria-live="polite"]')).toContainText('획 번호 순서대로');
});

test('credits the stroke data on the 정보·출처 screen', async ({ page }) => {
  await page.goto('/study');
  await page.getByRole('link', { name: '정보·출처' }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByText('획순 데이터: KanjiVG © Ulrich Apel')).toBeVisible();
  await expect(page.getByRole('link', { name: 'KanjiVG 누리집' })).toHaveAttribute(
    'href',
    'http://kanjivg.tagaini.net',
  );
  await expect(page.getByRole('link', { name: 'CC BY-SA 3.0' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/licenses/by-sa/3.0/',
  );
  await page.getByRole('button', { name: /돌아가기/ }).click();
  await expect(page).toHaveURL(/\/study$/);
});

test('says the order is wrong when a later stroke comes first', async ({ page }) => {
  await save(page, { bookmarks: ['hiragana-ko'] });
  await page.goto('/write/mine?shuffle=1');
  await page.getByRole('button', { name: '따라 쓰기' }).click();
  const pad = page.locator('.pad__svg');
  await drawStroke(page, pad, strokesOf('こ')[1] as string);
  await expect(page.locator('[aria-live="polite"]').first()).toContainText('획 순서가 달라요');
  await expect(pad.locator('.pad__inks polyline')).toHaveCount(0);
});

test('fits the writing result on a phone screen and links the stroke credit', async ({ page }) => {
  await save(page, { bookmarks: ['hiragana-n'] });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/write/mine?shuffle=1');
  await page.getByRole('button', { name: '따라 쓰기' }).click();
  const pad = page.locator('.pad__svg');
  await drawStroke(page, pad, strokesOf('ん')[0] as string);
  await page.getByRole('button', { name: '안내선 없이 쓰기' }).click();
  await drawStroke(page, pad, strokesOf('ん')[0] as string);
  await page.getByRole('button', { name: '결과 보기' }).click();
  await expect(page.locator('.quiz__score')).toHaveText('1 / 1 힌트 없이 썼어요');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole('link', { name: /KanjiVG/ }).click();
  await expect(page).toHaveURL(/\/about$/);
});
