/**
 * 자동 검증 훅 — Playwright 가 결정론적 상태를 만들고, 멈춰 찍고, 수치를 읽는 창구.
 * 모든 상태는 실제 Sim 명령으로 만든다 (렌더 전용 가짜 상태 없음).
 */
import { ZONE_FLOOR } from '../core/ecs';
import { BOOKCASES, SETS, SET_ORDER, designOf } from '../data/catalog';
import type { Game } from '../game';
import { DONATION_TARGET, type CommandName } from '../sim/sim';

const STATES = ['floor', 'active-play', 'carousel', 'shelf', 'bloom', 'complete', 'color-shelf'] as const;
type StateName = (typeof STATES)[number];

export function installHooks(game: Game): void {
  let seed = game.sim.res.seed;

  const findFloor = (design: number): number => {
    const w = game.sim.world;
    for (let e = 0; e < w.limit; e++) {
      if (w.alive[e] && w.zone[e] === ZONE_FLOOR && w.design[e] === design) return e;
    }
    return -1;
  };

  /** 기증 천장 규칙으로 빠진 권을 하나씩 받아 꽂아 세트를 전부 완성한다. */
  const completeAll = (): void => {
    const sim = game.sim;
    for (let guard = 0; guard < 40; guard++) {
      let missing = false;
      for (const setId of SET_ORDER) {
        const c = SET_ORDER.indexOf(setId);
        for (let v = 1; v <= SETS[setId].totalVolumes; v++) if (sim.shelfEntity(c, v) < 0) missing = true;
      }
      if (!missing) break;
      sim.res.donation = DONATION_TARGET;
      sim.run('claim');
      const top = sim.topOfHand();
      if (top < 0) break;
      sim.run('enter', SET_ORDER.indexOf(sim.spec(top).setId ?? 'cafe'));
      sim.run('place');
    }
  };

  const build = (name: StateName): void => {
    const sim = game.sim;
    sim.reset(seed);
    const hero = findFloor(designOf('cafe', 4, 0));
    switch (name) {
      case 'floor':
        break;
      case 'active-play':
        sim.run('pick', hero);
        sim.run('autoPick');
        sim.run('autoPick');
        break;
      case 'carousel':
        sim.run('pick', hero);
        sim.run('carousel');
        break;
      case 'shelf':
        sim.run('pick', hero);
        sim.run('carousel');
        sim.run('enter', 0);
        break;
      case 'bloom':
        sim.run('pick', hero);
        sim.run('carousel');
        sim.run('enter', 0);
        sim.run('place');
        break;
      case 'complete':
        completeAll();
        sim.run('carousel');
        sim.run('carouselStep', -1);
        break;
      case 'color-shelf':
        for (let i = 0; i < 5; i++) sim.run('autoPick');
        sim.run('enter', BOOKCASES.length - 1);
        break;
    }
    // 연출이 자리를 잡을 만큼만 규칙 시간을 흘린다.
    for (let i = 0; i < 30; i++) sim.update(1 / 60);
  };

  window.__THREE_GAME_TEST_HOOKS__ = {
    seed(value: number) {
      seed = value >>> 0;
      game.setSaving(false);
      game.sim.reset(seed);
      game.afterStateJump();
      return { seed };
    },
    setState(name: string) {
      if (!(STATES as readonly string[]).includes(name)) throw new Error(`Unknown state: ${name}`);
      game.setSaving(false);
      game.hud.closeDrawer();
      build(name as StateName);
      game.afterStateJump();
      return { state: name, mode: game.sim.res.mode };
    },
    setPausedForScreenshot(paused: boolean) {
      game.paused = paused;
      game.renderFrame(0);
    },
    setReducedMotion(enabled: boolean) {
      game.reducedMotion = enabled;
      game.renderFrame(0);
    },
    hideDebugUi(hidden: boolean) {
      game.setDebugVisible(!hidden);
    },
  };
  window.__THREE_GAME_DIAGNOSTICS__ = game.diagnostics;

  // 봇/E2E 전용: 상태 조회와 화면 좌표. 조작은 실제 포인터·버튼 입력으로 한다.
  window.__BTS__ = {
    states: STATES,
    hash: () => game.sim.hash(),
    state: () => {
      const r = game.sim.res;
      return {
        seed: r.seed,
        tick: r.tick,
        time: r.time,
        yaw: r.yaw,
        carouselPos: r.carouselPos,
        mode: r.mode,
        coins: r.coins,
        hand: r.hand.map((e) => game.sim.spec(e).id),
        activeCase: r.activeCase,
        shelfRow: r.shelfRow,
        tutorial: r.tutorial,
        catalog: r.catalog.length,
        completed: [...r.completed],
        unified: [...r.unified],
        tools: [...r.tools],
        combo: r.combo,
        duplicates: r.duplicates,
        stamps: r.stamps,
        donation: r.donation,
        floorBooks: game.sim.world.countIn(ZONE_FLOOR),
        shelved: BOOKCASES.map((_, i) => game.sim.shelfCount(i)),
        multiplier: game.sim.multiplier(),
        stats: { ...r.stats },
      };
    },
    log: () => game.sim.log.map((entry) => [...entry] as [number, CommandName, number]),
    candidate: () => game.sim.autoPickCandidate(),
    floorBook: (designId: string) => {
      const w = game.sim.world;
      for (let e = 0; e < w.limit; e++) {
        if (w.alive[e] && w.zone[e] === ZONE_FLOOR && game.sim.spec(e).id === designId) return e;
      }
      return -1;
    },
    wantedFloorBooks: () => {
      const w = game.sim.world;
      const out: number[] = [];
      for (let e = 0; e < w.limit; e++) {
        if (!w.alive[e] || w.zone[e] !== ZONE_FLOOR) continue;
        const spec = game.sim.spec(e);
        if (spec.setId && game.sim.shelfEntity(SET_ORDER.indexOf(spec.setId), spec.volume) < 0) out.push(e);
      }
      return out;
    },
    screenOfBook: (e: number) => game.screenOfBook(e),
    screenOfCase: (index: number) => game.screenOfCase(index),
    save: () => game.sim.serialize(),
  };
}
