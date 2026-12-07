/**
 * 실제 입력 E2E — 화면을 탭/드래그/키보드로 조작해 핵심 루프가 도는지 본다.
 * 상태를 훅으로 만들지 않고, 사람이 하듯 포인터 이벤트로만 진행한다.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { PNG } from 'pngjs';

const OUT = 'artifacts/pass-6/e2e';
mkdirSync(OUT, { recursive: true });

async function boot(page: Page, query = '?seed=42'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`/${query}`);
  await page.waitForFunction(() => Boolean(window.__BTS__) && (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 5);
  await expect(page.locator('#app')).toHaveClass(/ready/);
  return errors;
}

const state = (page: Page) => page.evaluate(() => window.__BTS__!.state());

async function tapCanvas(page: Page, x: number, y: number, hasTouch: boolean): Promise<void> {
  if (hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

/** 캔버스 화면의 색 다양성 — 검은 화면/단색 화면을 잡아낸다. */
async function canvasStats(page: Page): Promise<{ colors: number; bright: number }> {
  const png = PNG.sync.read(await page.locator('#game-canvas').screenshot());
  const seen = new Set<number>();
  let bright = 0;
  let n = 0;
  for (let i = 0; i < png.data.length; i += 4 * 7) {
    const r = png.data[i];
    const g = png.data[i + 1];
    const b = png.data[i + 2];
    seen.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
    if (r + g + b > 180) bright += 1;
    n += 1;
  }
  return { colors: seen.size, bright: bright / n };
}

test('부팅: 3D 화면이 그려지고 오류가 없다', async ({ page }) => {
  const errors = await boot(page);
  const stats = await canvasStats(page);
  expect(stats.colors).toBeGreaterThan(400);
  expect(stats.bright).toBeGreaterThan(0.4);

  const diag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  // 책 60여 권 + 방 전체가 이 예산 안에 들어와야 한다 (책은 InstancedMesh 1 콜).
  expect(diag.renderer.calls).toBeLessThan(90);
  expect(diag.renderer.triangles).toBeLessThan(120_000);
  expect(diag.floorBooks).toBe(36);
  expect(diag.canvas.clientWidth).toBeGreaterThan(300);
  expect(errors).toEqual([]);
});

test('화면이 넘치지 않고 조작 버튼이 엄지 크기를 지킨다', async ({ page }) => {
  await boot(page);
  const layout = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const ids = ['btn-pick', 'btn-turn-left', 'btn-turn-right', 'ctx-primary', 'ctx-secondary', 'nav-floor', 'nav-shelf', 'nav-tools', 'nav-trade', 'nav-catalog', 'btn-mute'];
    return {
      scrollW: document.documentElement.scrollWidth,
      vw,
      boxes: ids.map((id) => {
        const r = document.getElementById(id)!.getBoundingClientRect();
        return { id, w: r.width, h: r.height, inside: r.left >= 0 && r.right <= vw + 0.5 && r.top >= 0 && r.bottom <= vh + 0.5 };
      }),
    };
  });
  expect(layout.scrollW).toBeLessThanOrEqual(layout.vw);
  for (const box of layout.boxes) {
    expect(box.inside, `${box.id} is inside the viewport`).toBe(true);
    expect(box.w, `${box.id} width`).toBeGreaterThanOrEqual(44);
    expect(box.h, `${box.id} height`).toBeGreaterThanOrEqual(44);
  }
});

test('핵심 루프: 책을 눌러 줍고 → 책장 → 꽂기 → 풍경 완성 → 도구 구매', async ({ page, hasTouch }, testInfo) => {
  const errors = await boot(page);
  const tag = testInfo.project.name;

  // 1) 바닥의 4권(주인공 책)을 실제 좌표로 탭한다.
  const target = await page.evaluate(() => {
    const e = window.__BTS__!.floorBook('cafe-4-record');
    return { e, ...window.__BTS__!.screenOfBook(e) };
  });
  expect(target.e).toBeGreaterThanOrEqual(0);
  expect(target.visible).toBe(true);
  await tapCanvas(page, target.x, target.y, hasTouch);
  await expect.poll(async () => (await state(page)).hand).toEqual(['cafe-4-record']);
  await expect(page.locator('#held-title')).toHaveText('별이 내리는 심야 다방 4권');
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${tag}-1-picked.png` });

  // 2) 책장 목록 → 3) 책장 진입
  await page.locator('#nav-shelf').click();
  await expect.poll(async () => (await state(page)).mode).toBe('carousel');
  await expect(page.locator('#car-title')).toHaveText('① 심야 다방 책장');
  await page.locator('#car-enter').click();
  await expect.poll(async () => (await state(page)).mode).toBe('shelf');
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${OUT}/${tag}-2-shelf.png` });

  // 4) 꽂기 → 풍경 완성
  const coinsBefore = (await state(page)).coins;
  await page.locator('#btn-place').click();
  await expect.poll(async () => (await state(page)).mode).toBe('bloom');
  const after = await state(page);
  expect(after.completed).toEqual(['cafe']);
  expect(after.hand).toEqual([]);
  expect(after.coins).toBeGreaterThan(coinsBefore + 100);
  await page.waitForTimeout(1900);
  await page.screenshot({ path: `${OUT}/${tag}-3-bloom.png` });

  // 5) 번 돈으로 Lv.2 도구를 산다.
  await page.locator('#nav-tools').click();
  await expect(page.locator('#drawer')).toBeVisible();
  await page.screenshot({ path: `${OUT}/${tag}-4-tools.png` });
  await page.locator('#drawer-body [data-cmd="buyTool"][data-arg="2"]').click();
  await expect.poll(async () => (await state(page)).tools).toContain(2);
  await page.locator('#drawer-close').click();
  await expect(page.locator('#drawer')).toBeHidden();

  // 6) 바닥으로 돌아와 [가까운 책 줍기] — 이제 10권까지 든다.
  await page.locator('#nav-floor').click();
  await expect.poll(async () => (await state(page)).mode).toBe('floor');
  for (let i = 0; i < 7; i++) await page.locator('#btn-pick').click();
  expect((await state(page)).hand.length).toBe(7);
  await expect(page.locator('#held-count')).toHaveText('7/10');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${tag}-5-stack.png` });
  expect(errors).toEqual([]);
});

test('드래그로 둘러보고, 책장 목록을 넘긴다', async ({ page }) => {
  await boot(page);
  const box = (await page.locator('#game-canvas').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height * 0.45;

  // 바닥: 오른쪽으로 끌면 시선이 왼쪽으로 돈다 (yaw 증가).
  const yaw0 = (await state(page)).yaw;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + box.width * 0.3, cy, { steps: 8 });
  await page.mouse.up();
  expect((await state(page)).yaw).toBeGreaterThan(yaw0 + 0.3);
  // 끌기는 줍기로 처리되지 않는다.
  expect((await state(page)).hand).toEqual([]);

  // 90도 회전 버튼
  const yaw1 = (await state(page)).yaw;
  await page.locator('#btn-turn-right').click();
  await expect.poll(async () => (await state(page)).yaw).toBeLessThan(yaw1 - 1.2);

  // 책장 목록: 왼쪽으로 쓸면 다음 책장.
  await page.locator('#nav-shelf').click();
  await expect.poll(async () => (await state(page)).mode).toBe('carousel');
  await page.waitForTimeout(300);
  await page.mouse.move(cx + box.width * 0.3, cy);
  await page.mouse.down();
  await page.mouse.move(cx - box.width * 0.2, cy, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).activeCase).toBe(1);
  await expect(page.locator('#car-title')).toHaveText('② 달빛 우체국 책장');
  await page.locator('#car-next').click();
  await expect.poll(async () => (await state(page)).activeCase).toBe(2);
});

test('책장 목록에서 책장을 직접 탭해 들어간다', async ({ page, hasTouch }) => {
  await boot(page);
  await page.locator('#nav-shelf').click();
  await expect.poll(async () => (await state(page)).mode).toBe('carousel');
  await page.waitForTimeout(500);
  const point = await page.evaluate(() => window.__BTS__!.screenOfCase(0));
  expect(point.visible).toBe(true);
  await tapCanvas(page, point.x, point.y, hasTouch);
  await expect.poll(async () => (await state(page)).mode).toBe('shelf');
  expect((await state(page)).activeCase).toBe(0);

  // 사다리와 옆 책장 이동
  await page.locator('#btn-ladder-up').click();
  await expect.poll(async () => (await state(page)).shelfRow).toBe(1);
  await page.locator('#btn-case-next').click();
  await expect.poll(async () => (await state(page)).activeCase).toBe(1);
});

test('지역 탐색·기증·도감 서랍이 규칙과 연결되어 있다', async ({ page }, testInfo) => {
  await boot(page);
  await page.locator('#nav-trade').click();
  await expect(page.locator('#drawer-title')).toHaveText('지역 탐색 · 교환');
  await page.locator('[data-cmd="discover"]').click();
  await expect.poll(async () => (await state(page)).hand.length).toBe(1);
  await expect(page.locator('#drawer-note')).toContainText('발견');
  await page.locator('[data-cmd="donate"]').click();
  await expect.poll(async () => (await state(page)).donation).toBe(1);
  await expect(page.locator('[data-cmd="claim"]')).toBeDisabled();
  // 중복본을 방금 기증해 0권이므로 교환 버튼은 잠긴다.
  await expect(page.locator('[data-cmd="barter"]')).toBeDisabled();
  expect((await state(page)).stamps).toBe(3);

  await page.locator('#nav-catalog').click();
  await expect(page.locator('#drawer-title')).toHaveText('책 도감');
  await expect(page.locator('#drawer-body .spines img')).toHaveCount(7);
  await page.screenshot({ path: `${OUT}/${testInfo.project.name}-6-catalog.png` });
  await page.keyboard.press('Escape');
  await expect(page.locator('#drawer')).toBeHidden();
});

test('진행 상황이 새로고침 뒤에도 남는다', async ({ page }) => {
  await boot(page, '');
  await page.locator('#btn-pick').click();
  await page.locator('#nav-shelf').click();
  await page.locator('#car-enter').click();
  await page.locator('#btn-place').click();
  await expect.poll(async () => (await state(page)).completed).toEqual(['cafe']);
  const before = await state(page);

  await page.reload();
  await page.waitForFunction(() => Boolean(window.__BTS__) && (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 5);
  const restored = await state(page);
  expect(restored.completed).toEqual(['cafe']);
  expect(restored.catalog).toBe(before.catalog);
  expect(restored.coins).toBeGreaterThanOrEqual(before.coins);
  expect(restored.shelved).toEqual(before.shelved);
});

test('키보드만으로도 첫 세트를 완성한다', async ({ page, hasTouch }) => {
  test.skip(hasTouch, 'keyboard path is a desktop affordance');
  await boot(page);
  await page.locator('#game-canvas').focus();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).hand.length).toBe(1);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page)).mode).toBe('carousel');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page)).mode).toBe('shelf');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).mode).toBe('bloom');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await state(page)).mode).toBe('shelf');
});
