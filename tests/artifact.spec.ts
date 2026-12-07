/**
 * 배포본 검증 — 아티팩트용 단일 HTML(three 는 CDN)이 실제로 뜨고 플레이되는지 확인한다.
 * `npm run build:artifact` 로 만든 share/artifact-preview.html 을 그대로 연다.
 */
import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PREVIEW = path.resolve('share/artifact-preview.html');
mkdirSync('artifacts/pass-6/e2e', { recursive: true });

test('아티팩트 단일 HTML 이 뜨고 첫 세트까지 플레이된다', async ({ page }, testInfo) => {
  test.skip(!existsSync(PREVIEW), 'run `npm run build:artifact` first');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto(pathToFileURL(PREVIEW).href);
  await page.waitForFunction(() => Boolean(window.__BTS__) && (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 5, null, { timeout: 20_000 });
  await expect(page.locator('#app')).toHaveClass(/ready/);

  const state = () => page.evaluate(() => window.__BTS__!.state());
  expect((await state()).floorBooks).toBe(36);

  await page.locator('#btn-pick').click();
  await page.locator('#nav-shelf').click();
  await page.locator('#car-enter').click();
  await page.locator('#btn-place').click();
  await expect.poll(async () => (await state()).completed).toEqual(['cafe']);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `artifacts/pass-6/e2e/${testInfo.project.name}-artifact-bloom.png` });

  const layout = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    vw: document.documentElement.clientWidth,
    scrollH: document.documentElement.scrollHeight,
    vh: document.documentElement.clientHeight,
    font: getComputedStyle(document.getElementById('guide-text')!).fontFamily,
  }));
  expect(layout.scrollW).toBeLessThanOrEqual(layout.vw);
  expect(layout.scrollH).toBeLessThanOrEqual(layout.vh);
  expect(layout.font).toContain('Gowun Dodum');
  expect(errors).toEqual([]);
});
