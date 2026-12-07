/**
 * 봇 플레이테스트 — 화면 버튼만 눌러 세 세트를 끝까지 완성하고,
 * 그 동안의 프레임 시간·드로콜·진행 수치를 기록한다 (artifacts/pass-6/bot-*.json).
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'artifacts/pass-6';
mkdirSync(OUT, { recursive: true });

test('봇이 버튼만으로 세 세트를 모두 완성한다', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/?seed=42');
  await page.waitForFunction(() => Boolean(window.__BTS__) && (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 5);

  const state = () => page.evaluate(() => window.__BTS__!.state());
  const frameSamples: number[] = [];
  const callSamples: number[] = [];
  let clicks = 0;
  const click = async (selector: string): Promise<void> => {
    await page.locator(selector).click();
    clicks += 1;
  };
  const sample = async (): Promise<void> => {
    const d = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
    frameSamples.push(d.frameMs);
    callSamples.push(d.renderer.calls);
  };

  const started = Date.now();
  let rounds = 0;
  const shots: string[] = [];
  while (rounds < 60) {
    let s = await state();
    if (s.completed.length === 3) break;
    rounds += 1;

    if (s.mode !== 'floor') await click('#nav-floor');
    const wanted = await page.evaluate(() => window.__BTS__!.wantedFloorBooks().length);
    if (wanted === 0) await click('#ctx-secondary');

    // 손이 찰 때까지 줍는다.
    const cap = s.tools.includes(2) ? 10 : 5;
    for (let i = 0; i < cap; i++) {
      await click('#btn-pick');
      if ((await state()).hand.length >= cap) break;
    }
    await sample();

    // 손이 빌 때까지: 책장 목록(맨 위 책의 책장이 자동 선택됨) → 진입 → 꽂기
    for (let guard = 0; guard < 24; guard++) {
      s = await state();
      if (s.hand.length === 0) break;
      await click('#nav-shelf');
      await click('#car-enter');
      await click('#btn-place');
      const now = await state();
      if (now.mode === 'bloom') {
        await page.waitForTimeout(1700);
        const path = `${OUT}/bot-${testInfo.project.name}-bloom-${now.completed.length}.png`;
        await page.screenshot({ path });
        shots.push(path);
        await sample();
      }
    }
    expect((await state()).hand.length).toBe(0);

    // 첫 수익으로 10권 스택을 산다.
    s = await state();
    if (!s.tools.includes(2) && s.coins >= 60) {
      await click('#nav-tools');
      await click('#drawer-body [data-cmd="buyTool"][data-arg="2"]');
      await click('#drawer-close');
    }
  }

  const final = await state();
  await click('#nav-shelf');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/bot-${testInfo.project.name}-final.png` });
  await sample();

  const sorted = [...frameSamples].sort((a, b) => a - b);
  const report = {
    project: testInfo.project.name,
    seed: final.seed,
    completed: final.completed,
    unified: final.unified,
    rounds,
    clicks,
    wallSeconds: Math.round((Date.now() - started) / 100) / 10,
    simSeconds: Math.round(final.time * 10) / 10,
    coins: final.coins,
    catalog: final.catalog,
    multiplier: Math.round(final.multiplier * 100) / 100,
    stats: final.stats,
    frameMs: { median: sorted[Math.floor(sorted.length / 2)], worst: sorted[sorted.length - 1], samples: sorted.length },
    drawCalls: { max: Math.max(...callSamples) },
    hash: await page.evaluate(() => window.__BTS__!.hash()),
    errors,
    shots,
  };
  writeFileSync(`${OUT}/bot-${testInfo.project.name}.json`, JSON.stringify(report, null, 2));
  console.log('bot report', JSON.stringify(report));

  expect(final.completed.sort()).toEqual(['cafe', 'post', 'seorak']);
  expect(final.shelved.slice(0, 3)).toEqual([4, 6, 8]);
  expect(report.drawCalls.max).toBeLessThan(90);
  // 프레임 방어: 플레이 내내 평균 프레임 시간이 30fps 선을 넘지 않아야 한다.
  expect(report.frameMs.median).toBeLessThan(34);
  expect(errors).toEqual([]);
});
