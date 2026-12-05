import { expect, test, type Page } from '@playwright/test';

/** 헤드리스 Chromium에는 일본어 목소리가 없을 수 있어 가짜 음성으로 바꾸고 읽은 말을 남긴다. */
async function stubSpeech(page: Page) {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { __spoken: spoken });
    const voice = { lang: 'ja-JP', name: 'stub', default: true, localService: true, voiceURI: 'stub' };
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: unknown = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, 'speechSynthesis', {
      value: { getVoices: () => [voice], cancel: () => {}, speak: (u: { text: string }) => void spoken.push(u.text) },
      configurable: true,
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: FakeUtterance, configurable: true });
  });
}

function spoken(page: Page) {
  return page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken);
}

test('fills the blank in a word from the bookmarked を and hears the phrase', async ({ page }) => {
  await stubSpeech(page);
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem('songiland:aiueo:v1', JSON.stringify({ version: 1, bookmarks: ['hiragana-wo'] })),
  );
  await page.goto('/mine');
  await page.getByRole('button', { name: '단어 풀기' }).click();
  await expect(page).toHaveURL(/\/quiz\/mine\?mode=word&shuffle=\d+$/);
  await expect(page.locator('.word__cell--blank')).toHaveCount(1);
  expect(await spoken(page)).toEqual([]);

  await page.getByRole('button', { name: /단어 듣기/ }).click();
  const [phrase] = await spoken(page);
  expect(['ほんをよむ', 'はなをみる']).toContain(phrase);

  await page.getByRole('list', { name: '보기' }).getByRole('button', { name: 'を', exact: true }).click();
  await expect(page.locator('[aria-live="polite"]').first()).toContainText('정답! を');
  await expect(page.locator('.word__cell--filled')).toHaveText('を');
  await expect(page.locator('.word__romaji')).toHaveText(/ o /);
  expect(await spoken(page)).toHaveLength(2);
});

test('fits the word quiz and the five study modes on a phone screen', async ({ page }) => {
  await stubSpeech(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/quiz/seion?mode=word&shuffle=4');
  await expect(page.getByText('1 / 10')).toBeVisible();
  let overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  for (const button of await page.getByRole('list', { name: '보기' }).getByRole('button').all()) {
    const box = await button.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  await expect(page.getByRole('list', { name: '보기' })).toBeInViewport();

  await page.goto('/study');
  overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByRole('radio', { name: /단어/ })).toBeAttached();
});
