/**
 * 프레임 예산 검증 — 책이 가장 많은 바닥(60권), 선반, 풍경 감상에서
 * 실제 rAF 간격과 드로콜·삼각형 수를 재서 artifacts/pass-6/perf-*.json 에 남긴다.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'artifacts/pass-6';
mkdirSync(OUT, { recursive: true });

interface Sample {
  scene: string;
  frames: number;
  avgMs: number;
  p95Ms: number;
  worstMs: number;
  calls: number;
  triangles: number;
  entities: number;
}

async function measure(page: Page, scene: string): Promise<Sample> {
  await page.waitForTimeout(700);
  const deltas = await page.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const out: number[] = [];
        let last = performance.now();
        const tick = (now: number): void => {
          out.push(now - last);
          last = now;
          if (out.length < 150) requestAnimationFrame(tick);
          else resolve(out.slice(5));
        };
        requestAnimationFrame(tick);
      }),
  );
  const sorted = [...deltas].sort((a, b) => a - b);
  const d = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__!);
  const round = (v: number): number => Math.round(v * 10) / 10;
  return {
    scene,
    frames: deltas.length,
    avgMs: round(deltas.reduce((a, b) => a + b, 0) / deltas.length),
    p95Ms: round(sorted[Math.floor(sorted.length * 0.95)]),
    worstMs: round(sorted[sorted.length - 1]),
    calls: d.renderer.calls,
    triangles: d.renderer.triangles,
    entities: d.entities,
  };
}

test('프레임 예산: 책 60권 바닥·선반·풍경 감상', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto('/?seed=42');
  await page.waitForFunction(() => Boolean(window.__BTS__) && (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 5);
  const samples: Sample[] = [];

  // 바닥을 상한(60권)까지 채운다.
  await page.locator('#ctx-secondary').click();
  await page.locator('#ctx-secondary').click();
  expect((await page.evaluate(() => window.__BTS__!.state())).floorBooks).toBe(60);
  samples.push(await measure(page, 'floor-60-books'));

  await page.locator('#btn-pick').click();
  await page.locator('#nav-shelf').click();
  samples.push(await measure(page, 'carousel'));
  await page.locator('#car-enter').click();
  samples.push(await measure(page, 'shelf'));
  await page.locator('#btn-place').click();
  samples.push(await measure(page, 'bloom-living-panorama'));

  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });
  const report = { project: testInfo.project.name, gpu, samples };
  writeFileSync(`${OUT}/perf-${testInfo.project.name}.json`, JSON.stringify(report, null, 2));
  console.log('perf', JSON.stringify(report));

  for (const s of samples) {
    expect(s.calls, `${s.scene} draw calls`).toBeLessThan(90);
    expect(s.triangles, `${s.scene} triangles`).toBeLessThan(120_000);
    // 60fps 목표, 30fps 를 하한으로 본다 (헤드리스 GPU 는 실제 기기보다 들쭉날쭉하다).
    expect(s.avgMs, `${s.scene} average frame`).toBeLessThan(25);
    expect(s.p95Ms, `${s.scene} p95 frame`).toBeLessThan(40);
  }
});
