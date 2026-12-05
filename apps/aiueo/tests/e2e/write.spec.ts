import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { samplePath, type Point } from '../../src/features/writing/geometry';

// 테스트 실행기(Node)는 import 속성 없이 JSON을 못 불러오므로 획 데이터는 파일로 읽는다.
const STROKES: Record<string, string[]> = JSON.parse(
  readFileSync(new URL('../../src/data/strokes/hiragana.json', import.meta.url), 'utf8'),
).chars;

function strokesOf({ char }: { char: string }): string[] {
  return STROKES[char] ?? [];
}

/** 획 좌표(109×109)를 쓰기 칸의 화면 좌표로 바꿔 마우스로 긋는다. */
async function draw(page: Page, points: readonly Point[]) {
  const box = await page.locator('.stroke-pad').boundingBox();
  if (!box) {
    throw new Error('쓰기 칸이 보이지 않는다');
  }
  const at = (point: Point) => ({
    x: box.x + (point.x / 109) * box.width,
    y: box.y + (point.y / 109) * box.height,
  });
  const [first, ...rest] = points.map(at);
  if (!first) {
    return;
  }
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const point of rest) {
    await page.mouse.move(point.x, point.y);
  }
  await page.mouse.up();
}

async function writeAll(page: Page, char: string) {
  for (const path of strokesOf({ char })) {
    await draw(page, samplePath(path));
  }
}

test('writes あ by tracing and then without guides, saving writing mastery', async ({ page }) => {
  await page.goto('/study');
  await page.getByText('쓰기', { exact: true }).click();
  await page.getByRole('button', { name: /あ행/ }).click();
  await expect(page).toHaveURL(/\/write\/row-a$/);
  await expect(page.getByRole('img', { name: 'あ 획순, 3획' })).toBeVisible();

  await page.getByRole('button', { name: '따라 쓰기 →' }).click();
  const pad = page.locator('.stroke-pad');
  await expect(pad).toHaveCSS('touch-action', 'none');

  // 거꾸로 그으면 받지 않는다.
  const [first] = strokesOf({ char: 'あ' }).map((path) => samplePath(path));
  await draw(page, [...(first ?? [])].reverse());
  await expect(page.locator('.write__message')).toContainText('방향이 반대예요');
  await expect(page.locator('.stroke-ink path')).toHaveCount(0);

  await writeAll(page, 'あ');
  await expect(page.locator('.stroke-ink path')).toHaveCount(3);
  await expect(page.locator('.write__message')).toContainText('다 썼어요');

  await page.getByRole('button', { name: '혼자 쓰기 →' }).click();
  await expect(page.locator('.stroke-guide')).toHaveCount(0);
  await writeAll(page, 'あ');
  await expect(page.locator('.write__message')).toContainText('실수 없이');

  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('songiland:aiueo:v1') ?? '{}'),
  );
  expect(saved.mastery.writing['hiragana-a']).toMatchObject({ box: 2, recent: [1] });
  expect(saved.mastery.reading).toEqual({});
  expect(saved.settings.studyMode).toBe('write');

  await page.getByRole('button', { name: '다음 글자' }).click();
  await expect(page.getByText('2 / 5')).toBeVisible();
});

test('does not scroll the page while drawing on a phone-sized screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/write/seion');
  await page.getByRole('radio', { name: '② 따라 쓰기' }).check({ force: true });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const box = await page.locator('.stroke-pad').boundingBox();
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(240);
  await expect(page.locator('.stroke-pad')).toBeInViewport();
  for (const button of await page.locator('.write__actions .btn, .write__sound').all()) {
    const size = await button.boundingBox();
    expect(size?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});

test('fits the writing result on a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem(
      'songiland:aiueo:v1',
      JSON.stringify({ version: 1, bookmarks: ['hiragana-n'] }),
    ),
  );
  await page.goto('/write/mine');
  await page.getByRole('radio', { name: '③ 혼자 쓰기' }).check({ force: true });
  await writeAll(page, 'ん');
  await page.getByRole('button', { name: '결과 보기' }).click();
  await expect(page.locator('.quiz__score')).toHaveText('1 / 1 실수 없이 썼어요');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('credits KanjiVG on the 정보·출처 page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '정보·출처' }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByText(/KanjiVG\(© Ulrich Apel\)/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'CC BY-SA 3.0' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/licenses/by-sa/3.0/',
  );
  await page.getByRole('button', { name: '돌아가기' }).click();
  await expect(page).toHaveURL(/\/$/);
});
