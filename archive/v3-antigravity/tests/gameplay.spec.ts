import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('Dotori-focused Clicker Spin + 1-Tap Pickup + Phone Carousel + Instant Spine Connect + Ladder', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('http://127.0.0.1:5188');
  await page.waitForFunction(() => Boolean(window.__THREE_GAME_DIAGNOSTICS__));

  // STEP 1: Clicker 90° spin & 1-tap nearest book pickup (zero drag required!)
  await expect(page.locator('#guide-step-badge')).toHaveText('STEP 1');
  await page.locator('#turn-right-btn').click();
  await page.locator('#turn-left-btn').click();
  await page.locator('#auto-pick-btn').click();
  await expect(page.locator('#held-book-pill')).toBeVisible();
  await expect(page.locator('#held-book-title')).toContainText('심야 다방 4권');

  // STEP 2: Open Phone App Switcher 3D Bookcase Carousel
  await page.locator('#carousel-btn').click();
  await expect(page.locator('#carousel-hud')).toBeVisible();
  await page.locator('#carousel-next-btn').click();
  await expect(page.locator('#carousel-bookcase-title')).toContainText('달빛 우체국');
  await page.locator('#carousel-prev-btn').click();
  await expect(page.locator('#carousel-bookcase-title')).toContainText('심야 다방');

  // STEP 3: Enter Bookcase #1 & test Ladder Up/Down + 1-tap place -> INSTANT Panorama Bloom!
  await page.locator('#carousel-enter-btn').click();
  await expect(page.locator('#shelf-clicker-row')).toBeVisible();
  await page.locator('#ladder-up-btn').click();
  await page.locator('#ladder-down-btn').click();

  await page.locator('#quick-place-btn').click();
  await expect(page.locator('#ctx-primary-btn')).toContainText('감상 마치기');

  const coinsText = await page.locator('#coins-value').textContent();
  const coins = Number((coinsText ?? '0').replace(/[^0-9]/g, ''));
  expect(coins).toBeGreaterThan(100);

  // Unlock Lv.2 Convenience (10-book stack)
  await page.locator('#shop-btn').click();
  await page.locator('.card-row', { hasText: 'Lv.2' }).locator('button').click();
  await page.locator('#drawer-close-btn').click();

  expect(errors).toEqual([]);
});
