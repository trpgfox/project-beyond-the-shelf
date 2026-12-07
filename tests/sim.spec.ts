/**
 * 규칙 시뮬레이션 헤드리스 검증 — 브라우저 없이 Node 에서 돈다.
 * 결정론(같은 시드 + 같은 명령 = 같은 상태), 불변식, 세이브 왕복, 진행 가능성을 본다.
 */
import { expect, test } from '@playwright/test';
import { MAX_ENTITIES, ZONE_FLOOR, ZONE_HAND, ZONE_NONE, ZONE_SHELF } from '../src/core/ecs';
import { Rng } from '../src/core/rng';
import { BOOKCASES, CATALOG_TOTAL, SETS, SET_ORDER, designOf } from '../src/data/catalog';
import { FLOOR_HARD_CAP, Sim, type CommandName } from '../src/sim/sim';

const STEP = 1 / 60;

// 한 프로젝트에서만 돌면 충분하다 (브라우저를 쓰지 않는다).
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chrome', 'headless sim tests run once');
});

function advance(sim: Sim, ticks: number): void {
  for (let i = 0; i < ticks; i++) sim.update(STEP);
}

function findFloor(sim: Sim, design: number): number {
  const w = sim.world;
  for (let e = 0; e < w.limit; e++) {
    if (w.alive[e] && w.zone[e] === ZONE_FLOOR && w.design[e] === design) return e;
  }
  return -1;
}

const FUZZ_COMMANDS: ReadonlyArray<readonly [CommandName, number[]]> = [
  ['turn', [-1, 1]],
  ['autoPick', [0]],
  ['floor', [0]],
  ['carousel', [0]],
  ['carouselStep', [-1, 1]],
  ['enter', [-1, 0, 1, 2, 3]],
  ['cycle', [0]],
  ['place', [0]],
  ['tapPlace', [0]],
  ['ladder', [-1, 1]],
  ['adjacent', [-1, 1]],
  ['primary', [0]],
  ['secondary', [0]],
  ['buyTool', [2, 3, 4, 5]],
  ['donate', [0]],
  ['claim', [0]],
  ['discover', [0]],
  ['barter', [0]],
  ['preview', [0, 1, 2]],
];

/** 시드가 정해진 무작위 플레이어. 같은 botSeed 면 같은 명령열을 낸다. */
function fuzz(sim: Sim, botSeed: number, ticks: number, onTick?: (tick: number) => void): void {
  const rng = new Rng(botSeed);
  for (let t = 0; t < ticks; t++) {
    if (rng.chance(0.2)) {
      const [name, args] = rng.pick(FUZZ_COMMANDS);
      sim.run(name, rng.pick(args));
    }
    sim.update(STEP);
    onTick?.(t);
  }
}

function must(condition: boolean, message: string): void {
  if (!condition) throw new Error(`invariant broken: ${message}`);
}

/** expect 대신 가벼운 단언을 쓴다 (수만 번 호출된다). */
function checkInvariants(sim: Sim): void {
  const w = sim.world;
  const r = sim.res;
  let alive = 0;
  let floor = 0;
  for (let e = 0; e < w.limit; e++) {
    if (!w.alive[e]) continue;
    alive += 1;
    const zone = w.zone[e];
    must(zone === ZONE_FLOOR || zone === ZONE_HAND || zone === ZONE_SHELF, `entity ${e} zone ${zone}`);
    must(zone !== ZONE_NONE, `entity ${e} has no zone`);
    if (zone === ZONE_FLOOR) {
      floor += 1;
      must(Number.isFinite(w.x[e]) && Number.isFinite(w.z[e]), `entity ${e} position`);
      must(w.y[e] >= 0 && w.y[e] <= 0.61, `entity ${e} pile height ${w.y[e]}`);
    }
    if (zone === ZONE_SHELF) must(sim.shelf[w.slot[e]] === e, `entity ${e} shelf index`);
    if (zone === ZONE_HAND) must(r.hand.includes(e), `entity ${e} missing from hand`);
  }
  must(alive === w.count, `count ${w.count} vs alive ${alive}`);
  must(alive <= MAX_ENTITIES, 'entity cap');
  must(floor <= FLOOR_HARD_CAP, `floor ${floor}`);
  for (let i = 0; i < sim.shelf.length; i++) {
    const e = sim.shelf[i];
    if (e < 0) continue;
    must(w.alive[e] === 1 && w.zone[e] === ZONE_SHELF && w.slot[e] === i, `shelf slot ${i}`);
  }
  for (const e of r.hand) must(w.alive[e] === 1 && w.zone[e] === ZONE_HAND, `hand entity ${e}`);
  must(new Set(r.hand).size === r.hand.length, 'duplicate hand entity');
  must(Number.isFinite(r.coins) && r.coins >= 0, `coins ${r.coins}`);
  must(r.duplicates >= 0 && r.stamps >= 0 && r.donation >= 0, 'negative resource');
  must(r.catalog.length <= CATALOG_TOTAL, 'catalog overflow');
  must(r.activeCase >= 0 && r.activeCase < BOOKCASES.length, `activeCase ${r.activeCase}`);
  must(r.shelfRow >= 0 && r.shelfRow <= 2, `shelfRow ${r.shelfRow}`);
  for (const setId of r.unified) must(r.completed.includes(setId), `${setId} unified but not completed`);
}

test('같은 시드와 같은 명령열은 같은 상태를 만든다', () => {
  const a = new Sim(42);
  const b = new Sim(42);
  fuzz(a, 7, 6000);
  fuzz(b, 7, 6000);
  expect(a.hash()).toBe(b.hash());
  expect(a.res.stats.picked).toBeGreaterThan(0);

  const other = new Sim(43);
  fuzz(other, 7, 6000);
  expect(other.hash()).not.toBe(a.hash());
});

test('초기 배치도 시드로 결정된다', () => {
  expect(new Sim(1).hash()).toBe(new Sim(1).hash());
  expect(new Sim(1).hash()).not.toBe(new Sim(2).hash());
  const sim = new Sim(42);
  expect(sim.world.countIn(ZONE_FLOOR)).toBe(36);
  expect(sim.shelfCount(0)).toBe(3);
  expect(findFloor(sim, designOf('cafe', 4, 0))).toBeGreaterThanOrEqual(0);
});

test('명령 로그를 재생하면 같은 상태가 나온다', () => {
  const a = new Sim(2026);
  fuzz(a, 99, 3000);
  expect(a.log.length).toBeLessThan(4096);

  const b = new Sim(2026);
  let cursor = 0;
  for (let t = 0; t < 3000; t++) {
    while (cursor < a.log.length && a.log[cursor][0] === b.res.tick) {
      b.run(a.log[cursor][1], a.log[cursor][2]);
      cursor += 1;
    }
    b.update(STEP);
  }
  expect(cursor).toBe(a.log.length);
  expect(b.hash()).toBe(a.hash());
});

test('튜토리얼 경로: 마지막 4권을 꽂으면 풍경이 이어진다', () => {
  const sim = new Sim(42);
  const hero = findFloor(sim, designOf('cafe', 4, 0));
  expect(sim.autoPickCandidate()).toBe(hero);
  const coins = sim.res.coins;

  sim.run('pick', hero);
  expect(sim.res.hand).toEqual([hero]);
  expect(sim.res.tutorial).toBe(1);

  sim.run('carousel');
  expect(sim.res.mode).toBe('carousel');
  expect(sim.res.activeCase).toBe(0);

  sim.run('enter', -1);
  expect(sim.res.mode).toBe('shelf');
  expect(sim.ghostSlot()).toEqual({ caseIndex: 0, slot: 4, design: designOf('cafe', 4, 0) });

  sim.run('place');
  expect(sim.res.mode).toBe('bloom');
  expect(sim.res.completed).toEqual(['cafe']);
  // 2권이 빗방울 판본이라 아직 한 판본 통일은 아니다.
  expect(sim.res.unified).toEqual([]);
  expect(sim.res.coins).toBeGreaterThan(coins + 100);
  expect(sim.res.tutorial).toBe(4);
  expect(sim.events.some((ev) => ev.type === 'bloom')).toBe(true);
  expect(sim.multiplier()).toBeGreaterThan(1.35);

  // 완성 세트는 방문객 수익을 낸다.
  const before = sim.res.coins;
  advance(sim, 60 * 5);
  expect(sim.res.coins).toBeGreaterThan(before);
});

test('잘못된 책장에는 꽂히지 않고 손에 남는다', () => {
  const sim = new Sim(42);
  const hero = findFloor(sim, designOf('cafe', 4, 0));
  sim.run('pick', hero);
  sim.run('enter', 1);
  sim.run('place');
  expect(sim.res.hand).toEqual([hero]);
  expect(sim.res.mode).toBe('shelf');
  expect(sim.res.completed).toEqual([]);
});

test('무작위 플레이 2만 틱 동안 불변식이 깨지지 않는다', () => {
  for (const seed of [1, 42, 777]) {
    const sim = new Sim(seed);
    fuzz(sim, seed * 31 + 5, 20000, (t) => {
      if (t % 20 === 0) checkInvariants(sim);
    });
    checkInvariants(sim);
  }
});

test('세이브 왕복 후에도 같은 미래가 이어진다', () => {
  const a = new Sim(42);
  fuzz(a, 11, 4000);
  const saved = JSON.parse(JSON.stringify(a.serialize()));

  const b = new Sim(999);
  expect(b.restore(saved)).toBe(true);
  expect(b.hash()).toBe(a.hash());
  checkInvariants(b);

  fuzz(a, 12, 3000);
  fuzz(b, 12, 3000);
  expect(b.hash()).toBe(a.hash());

  expect(new Sim(1).restore({ ...saved, v: 3 })).toBe(false);
});

test('목표 지향 봇이 세 세트를 모두 완성할 수 있다 (진행 막힘 없음)', () => {
  const results: Array<{ seed: number; minutes: number; commands: number; picked: number; coins: number }> = [];
  for (const seed of [42, 7, 20260]) {
    const sim = new Sim(seed);
    let guard = 0;
    const wanted = (): boolean => {
      const w = sim.world;
      for (let e = 0; e < w.limit; e++) {
        if (!w.alive[e] || w.zone[e] !== ZONE_FLOOR) continue;
        const spec = sim.spec(e);
        if (spec.setId && sim.shelfEntity(SET_ORDER.indexOf(spec.setId), spec.volume) < 0) return true;
      }
      return false;
    };
    while (sim.res.completed.length < SET_ORDER.length && guard++ < 4000) {
      if (sim.res.mode !== 'floor') sim.run('floor');
      if (!wanted()) sim.run('secondary');
      for (let i = 0; i < sim.maxStack(); i++) {
        sim.run('autoPick');
        advance(sim, 12);
      }
      while (sim.res.hand.length > 0) {
        sim.run('carousel');
        sim.run('enter', -1);
        advance(sim, 20);
        const before = sim.res.hand.length;
        sim.run('place');
        advance(sim, 15);
        if (sim.res.hand.length === before) break;
      }
      expect(sim.res.hand.length).toBe(0);
    }
    expect(sim.res.completed.length).toBe(SET_ORDER.length);
    for (const setId of SET_ORDER) {
      expect(sim.shelfCount(SET_ORDER.indexOf(setId))).toBe(SETS[setId].totalVolumes);
    }
    checkInvariants(sim);
    results.push({
      seed,
      minutes: Math.round((sim.res.time / 60) * 10) / 10,
      commands: sim.log.length,
      picked: sim.res.stats.picked,
      coins: sim.res.coins,
    });
  }
  console.log('bot completion', JSON.stringify(results));
  // 5분 안팎의 프로토타입 분량: 봇 기준 20분을 넘기면 경제가 망가진 것이다.
  for (const r of results) expect(r.minutes).toBeLessThan(20);
  // 시드가 다르면 전개도 달라야 한다.
  expect(new Set(results.map((r) => `${r.picked}:${r.coins}`)).size).toBeGreaterThan(1);
});

test('편의성 도구는 규칙을 실제로 바꾼다', () => {
  const sim = new Sim(42);
  sim.res.coins = 5000;
  expect(sim.maxStack()).toBe(5);
  sim.run('buyTool', 2);
  expect(sim.maxStack()).toBe(10);
  sim.run('buyTool', 3);
  sim.run('autoPick');
  expect(sim.res.hand.length).toBe(3);
  expect(sim.res.coins).toBe(5000 - 60 - 140);

  // 자금이 모자라면 사지 못한다.
  sim.res.coins = 10;
  sim.run('buyTool', 5);
  expect(sim.hasTool(5)).toBe(false);
  expect(sim.res.coins).toBe(10);
});
