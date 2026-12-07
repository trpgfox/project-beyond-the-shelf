/**
 * 《책장 너머》 규칙 시뮬레이션 — three.js·DOM 의존성 0.
 *
 * v3 Game.ts 에 렌더·입력과 섞여 있던 규칙(경제, 줍기/꽂기, 세트 완성, 기증 천장,
 * 물물교환, 튜토리얼)을 그대로 옮겼다. 같은 시드 + 같은 명령열이면 항상 같은 상태가
 * 나오므로 Node 에서 헤드리스로 검증하고, 세이브·핫리로드에도 그대로 쓴다.
 */
import { World, ZONE_FLOOR, ZONE_HAND, ZONE_SHELF } from '../core/ecs';
import type { EntitySnapshot } from '../core/ecs';
import { Rng, hashString, streamSeed } from '../core/rng';
import {
  BOOKCASES,
  COLOR_CASE,
  COLOR_SLOTS,
  DESIGNS,
  REGIONS,
  SETS,
  SET_ORDER,
  STANDALONE_COUNT,
  STANDALONE_START,
  TOOLS,
  caseIndexFor,
  catalogKey,
  designOf,
  type BookSpec,
  type SetId,
} from '../data/catalog';

export type Mode = 'floor' | 'carousel' | 'shelf' | 'bloom';

export const CASE_COUNT = BOOKCASES.length;
export const FREE_DELIVERY_INTERVAL = 15;
export const DONATION_TARGET = 5;
export const FLOOR_SOFT_CAP = 48;
export const FLOOR_HARD_CAP = 60;
export const COMBO_WINDOW = 8;
export const SAVE_VERSION = 4;

export type SfxName =
  | 'pickup'
  | 'tak'
  | 'reject'
  | 'whoosh'
  | 'step'
  | 'bell'
  | 'tape'
  | 'bloom'
  | 'riffle'
  | 'drop';

export type SimEvent =
  | { type: 'toast'; text: string; seconds: number }
  | { type: 'sfx'; name: SfxName; n: number; flag: boolean }
  | { type: 'placed'; e: number; caseIndex: number; slot: number }
  | { type: 'bloom'; setId: SetId; editionIndex: 0 | 1; unified: boolean }
  | { type: 'reward'; amount: number }
  | { type: 'punch'; strength: number }
  | { type: 'handPulse' }
  | { type: 'ladder'; dir: number };

export type CommandName =
  | 'turn'
  | 'autoPick'
  | 'pick'
  | 'floor'
  | 'carousel'
  | 'carouselStep'
  | 'enter'
  | 'cycle'
  | 'place'
  | 'tapPlace'
  | 'ladder'
  | 'adjacent'
  | 'primary'
  | 'secondary'
  | 'buyTool'
  | 'donate'
  | 'claim'
  | 'discover'
  | 'barter'
  | 'preview';

export interface Resources {
  seed: number;
  time: number;
  tick: number;
  coins: number;
  stamps: number;
  duplicates: number;
  donation: number;
  combo: number;
  comboTimer: number;
  deliveryTimer: number;
  passiveTimer: number;
  catalog: string[];
  completed: SetId[];
  unified: SetId[];
  tools: number[];
  routes: string[];
  /** 0 줍기 → 1 책장목록 → 2 책장 진입 → 3 마지막 권 꽂기 → 4 자유 플레이 */
  tutorial: number;
  spawnSeq: number;
  /** 손에 든 책 (엔티티 id, 마지막이 오른손) */
  hand: number[];
  mode: Mode;
  activeCase: number;
  shelfRow: number;
  yaw: number;
  yawVel: number;
  panX: number;
  carouselPos: number;
  stats: { picked: number; placed: number; sold: number; blooms: number };
}

export interface SaveData {
  v: number;
  res: Resources;
  rng: { loot: number; layout: number; misc: number };
  ents: Array<EntitySnapshot | null>;
}

const HERO_SPOTS: ReadonlyArray<readonly [number, number, number]> = [
  [-0.04, -0.86, 0.22],
  [0.36, -0.96, -0.38],
  [-0.46, -0.94, 0.5],
];

export class Sim {
  readonly world = new World();
  res!: Resources;
  /** 선반 인덱스: [bookcase*16 + slot] → 엔티티 (없으면 -1). slot 컴포넌트에서 재구성 가능 */
  readonly shelf = new Int16Array(CASE_COUNT * 16).fill(-1);
  /** 한 틱 동안 쌓였다가 표현 계층(오디오·카메라·HUD)이 비우는 이벤트 */
  readonly events: SimEvent[] = [];
  /** 재현용 명령 로그 (틱, 이름, 인자) */
  readonly log: Array<[number, CommandName, number]> = [];

  private loot = new Rng(1);
  private layout = new Rng(2);
  private misc = new Rng(3);

  constructor(seed = 42) {
    this.reset(seed);
  }

  // ------------------------------------------------------------------ setup

  reset(seed: number): void {
    this.world.clear();
    this.shelf.fill(-1);
    this.events.length = 0;
    this.log.length = 0;
    this.loot = new Rng(streamSeed(seed, 'loot'));
    this.layout = new Rng(streamSeed(seed, 'layout'));
    this.misc = new Rng(streamSeed(seed, 'misc'));
    this.res = {
      seed: seed >>> 0,
      time: 0,
      tick: 0,
      coins: 30,
      stamps: 3,
      duplicates: 1,
      donation: 0,
      combo: 0,
      comboTimer: 0,
      deliveryTimer: FREE_DELIVERY_INTERVAL,
      passiveTimer: 0,
      catalog: [],
      completed: [],
      unified: [],
      tools: [1],
      routes: [],
      tutorial: 0,
      spawnSeq: HERO_SPOTS.length,
      hand: [],
      mode: 'floor',
      activeCase: 0,
      shelfRow: BOOKCASES[0].row,
      yaw: 0,
      yawVel: 0,
      panX: 0,
      carouselPos: 0,
      stats: { picked: 0, placed: 0, sold: 0, blooms: 0 },
    };

    // 심야 다방 1~3권을 미리 꽂아 두어, 4권 한 권으로 바로 그림이 이어지게 한다.
    for (let v = 1; v <= 3; v++) this.seedShelf(0, designOf('cafe', v, v === 2 ? 1 : 0));
    this.seedShelf(1, designOf('post', 1, 0));
    this.seedShelf(1, designOf('post', 2, 0));
    this.seedShelf(COLOR_CASE, STANDALONE_START + 0);
    this.seedShelf(COLOR_CASE, STANDALONE_START + 3);

    this.spawnFloor(36, true);
    this.events.length = 0;
  }

  serialize(): SaveData {
    return {
      v: SAVE_VERSION,
      res: JSON.parse(JSON.stringify(this.res)) as Resources,
      rng: { loot: this.loot.state, layout: this.layout.state, misc: this.misc.state },
      ents: this.world.snapshot(),
    };
  }

  restore(data: SaveData): boolean {
    if (!data || data.v !== SAVE_VERSION || !data.res || !Array.isArray(data.ents)) return false;
    this.world.restore(data.ents);
    this.res = JSON.parse(JSON.stringify(data.res)) as Resources;
    this.loot.state = data.rng.loot >>> 0;
    this.layout.state = data.rng.layout >>> 0;
    this.misc.state = data.rng.misc >>> 0;
    this.shelf.fill(-1);
    for (let e = 0; e < this.world.limit; e++) {
      if (this.world.alive[e] && this.world.zone[e] === ZONE_SHELF && this.world.slot[e] >= 0) {
        this.shelf[this.world.slot[e]] = e;
      }
    }
    this.res.hand = this.res.hand.filter((e) => this.world.alive[e] && this.world.zone[e] === ZONE_HAND);
    this.events.length = 0;
    return true;
  }

  /** 상태 지문 — 결정론 테스트에서 비교한다. */
  hash(): string {
    const data = this.serialize();
    data.res.time = Math.round(data.res.time * 1000) / 1000;
    data.res.yaw = Math.round(data.res.yaw * 1000) / 1000;
    data.res.yawVel = Math.round(data.res.yawVel * 1000) / 1000;
    data.res.comboTimer = Math.round(data.res.comboTimer * 1000) / 1000;
    data.res.deliveryTimer = Math.round(data.res.deliveryTimer * 1000) / 1000;
    data.res.passiveTimer = Math.round(data.res.passiveTimer * 1000) / 1000;
    return hashString(JSON.stringify(data)).toString(16).padStart(8, '0');
  }

  // ---------------------------------------------------------------- queries

  spec(e: number): BookSpec {
    return DESIGNS[this.world.design[e]];
  }

  topOfHand(): number {
    const h = this.res.hand;
    return h.length > 0 ? h[h.length - 1] : -1;
  }

  hasTool(tier: number): boolean {
    return this.res.tools.includes(tier);
  }

  maxStack(): number {
    return this.hasTool(2) ? 10 : 5;
  }

  shelfEntity(caseIndex: number, slot: number): number {
    return this.shelf[caseIndex * 16 + slot];
  }

  isNew(e: number): boolean {
    const spec = this.spec(e);
    return Boolean(spec.setId) && !this.res.catalog.includes(catalogKey(spec));
  }

  isCompleted(setId: SetId): boolean {
    return this.res.completed.includes(setId);
  }

  isUnified(setId: SetId): boolean {
    return this.res.unified.includes(setId);
  }

  multiplier(): number {
    let mult = 1 + this.res.catalog.length * 0.02;
    for (const setId of this.res.completed) {
      const set = SETS[setId];
      mult *= this.isUnified(setId) ? set.unifiedMultiplier : set.baseMultiplier;
    }
    return mult;
  }

  shelfCount(caseIndex: number): number {
    let n = 0;
    for (let s = 0; s < 16; s++) if (this.shelf[caseIndex * 16 + s] >= 0) n += 1;
    return n;
  }

  /** 지금 손의 책이 들어갈 자리 (선반 모드에서 고스트로 보여 준다) */
  ghostSlot(): { caseIndex: number; slot: number; design: number } | null {
    const top = this.topOfHand();
    if (top < 0 || this.res.mode !== 'shelf') return null;
    const spec = this.spec(top);
    const caseIndex = this.res.activeCase;
    const meta = BOOKCASES[caseIndex];
    if (meta.setId) {
      if (spec.setId !== meta.setId) return null;
      return { caseIndex, slot: spec.volume, design: this.world.design[top] };
    }
    return { caseIndex, slot: this.firstFreeColorSlot(), design: this.world.design[top] };
  }

  /** [가까운 책 줍기]가 고를 책. 시선 방향·거리·미보유 세트 여부로 점수를 매긴다. */
  autoPickCandidate(): number {
    const w = this.world;
    const fwdX = -Math.sin(this.res.yaw);
    const fwdZ = -Math.cos(this.res.yaw);
    let best = -1;
    let bestScore = -Infinity;
    for (let e = 0; e < w.limit; e++) {
      if (!w.alive[e] || w.zone[e] !== ZONE_FLOOR) continue;
      const dx = w.x[e];
      const dz = w.z[e];
      const dist = Math.hypot(dx, dz) + 0.01;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      const spec = this.spec(e);
      const isHero = spec.setId === 'cafe' && spec.volume === 4 && this.res.tutorial === 0;
      const score = (isHero ? 10 : 0) + (this.isNew(e) ? 1.8 : 0) + dot * 2.2 - dist * 0.45;
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  // --------------------------------------------------------------- commands

  /** 모든 이산 입력은 여기로 들어온다 (버튼·키보드·봇·리플레이가 같은 경로). */
  run(name: CommandName, arg = 0): void {
    if (this.log.length < 4096) this.log.push([this.res.tick, name, arg]);
    switch (name) {
      case 'turn':
        this.res.yawVel = 0;
        this.res.yaw += Math.sign(arg) * (Math.PI / 2);
        this.sfx('step');
        break;
      case 'autoPick':
        this.autoPick();
        break;
      case 'pick':
        if (this.world.alive[arg] && this.world.zone[arg] === ZONE_FLOOR) this.pickUp(arg);
        break;
      case 'floor':
        this.goFloor();
        break;
      case 'carousel':
        this.openCarousel();
        break;
      case 'carouselStep':
        this.stepCase(arg, false);
        break;
      case 'enter':
        this.enterCase(arg >= 0 ? arg : Math.round(this.res.carouselPos));
        break;
      case 'cycle':
        this.cycleHand();
        break;
      case 'place':
        this.quickPlace();
        break;
      case 'tapPlace':
        if (this.res.mode === 'shelf' && this.res.hand.length > 0) this.placeHeld();
        break;
      case 'ladder':
        this.ladder(arg);
        break;
      case 'adjacent':
        this.stepCase(arg, true);
        break;
      case 'primary':
        this.primary();
        break;
      case 'secondary':
        this.secondary();
        break;
      case 'buyTool':
        this.buyTool(arg);
        break;
      case 'donate':
        this.donate();
        break;
      case 'claim':
        this.claimCeiling();
        break;
      case 'discover':
        this.discover();
        break;
      case 'barter':
        this.barter();
        break;
      case 'preview':
        this.preview(arg);
        break;
    }
  }

  // 연속 입력 (드래그). 로그에는 남기지 않는다.
  dragYaw(deltaRad: number): void {
    if (this.res.mode !== 'floor') return;
    this.res.yaw += deltaRad;
    this.res.yawVel = deltaRad * 28;
  }

  nudgeCarousel(deltaIndex: number): void {
    if (this.res.mode !== 'carousel') return;
    this.res.carouselPos = clamp(this.res.carouselPos + deltaIndex, -0.25, CASE_COUNT - 0.75);
  }

  snapCarousel(): void {
    if (this.res.mode !== 'carousel') return;
    const snapped = clamp(Math.round(this.res.carouselPos), 0, CASE_COUNT - 1);
    this.res.carouselPos = snapped;
    if (snapped !== this.res.activeCase) {
      this.res.activeCase = snapped;
      this.sfx('step');
    }
  }

  panShelf(delta: number): void {
    if (this.res.mode !== 'shelf') return;
    this.res.panX = clamp(this.res.panX + delta, -0.45, 0.45);
  }

  // ------------------------------------------------------------------- tick

  update(dt: number): void {
    const r = this.res;
    r.time += dt;
    r.tick += 1;

    if (r.mode === 'floor' && Math.abs(r.yawVel) > 0.01) {
      r.yaw += r.yawVel * dt;
      r.yawVel *= Math.exp(-dt * 6.5);
    } else {
      r.yawVel = 0;
    }

    // 무료 정기 배송
    r.deliveryTimer -= dt;
    if (r.deliveryTimer <= 0) {
      r.deliveryTimer = FREE_DELIVERY_INTERVAL;
      if (this.world.countIn(ZONE_FLOOR) < FLOOR_SOFT_CAP) {
        this.spawnFloor(1, false);
        this.sfx('drop');
        this.toast('무료 정기 배송 · 책 1권이 바닥에 도착했어요');
      }
    }

    // 완성 세트의 방문객 수익
    if (r.completed.length > 0) {
      r.passiveTimer += dt;
      if (r.passiveTimer >= 1) {
        r.passiveTimer -= 1;
        r.coins += Math.round(r.completed.length * 3 * this.multiplier());
      }
    }

    if (r.combo > 0) {
      r.comboTimer -= dt;
      if (r.comboTimer <= 0) r.combo = 0;
    }
  }

  // ------------------------------------------------------------- floor play

  private autoPick(): void {
    if (this.world.countIn(ZONE_FLOOR) === 0) {
      this.spawnFloor(14, false);
      this.sfx('drop');
      this.toast('새 책 14권이 바닥에 도착했어요');
      return;
    }
    const perTap = this.hasTool(3) ? 3 : 1;
    let picked = 0;
    for (let i = 0; i < perTap; i++) {
      const cap = this.maxStack();
      if (this.res.hand.length >= cap) {
        if (picked === 0) {
          this.sfx('reject');
          this.toast(`손이 가득 찼어요 (${cap}권). 책장으로 가서 꽂아 주세요`);
        }
        break;
      }
      const best = this.autoPickCandidate();
      if (best < 0 || !this.pickUp(best)) break;
      picked += 1;
    }
  }

  private pickUp(e: number): boolean {
    const cap = this.maxStack();
    if (this.res.hand.length >= cap) {
      this.sfx('reject');
      this.toast(`손이 가득 찼어요 (${cap}권). 책장으로 가서 꽂아 주세요`);
      return false;
    }
    this.world.zone[e] = ZONE_HAND;
    this.res.hand.push(e);
    this.res.stats.picked += 1;
    this.settleFloor();
    this.events.push({ type: 'handPulse' });
    this.sfx('pickup');
    const spec = this.spec(e);
    if (this.res.tutorial === 0) {
      this.res.tutorial = 1;
      this.toast(`「${spec.title}」을 집었어요. [책장]을 눌러 책장으로 가요`);
    } else {
      this.toast(`「${spec.title}」 (${this.res.hand.length}/${cap}권)`);
    }
    return true;
  }

  private goFloor(): void {
    this.setMode('floor');
    if (this.world.countIn(ZONE_FLOOR) < 8) this.spawnFloor(14, false);
  }

  private openCarousel(): void {
    const top = this.topOfHand();
    if (top >= 0) this.selectCase(caseIndexFor(this.spec(top)));
    this.res.carouselPos = this.res.activeCase;
    this.setMode('carousel');
    if (this.res.tutorial === 1) this.res.tutorial = 2;
  }

  private stepCase(delta: number, inShelf: boolean): void {
    const next = clamp(this.res.activeCase + Math.sign(delta), 0, CASE_COUNT - 1);
    if (next === this.res.activeCase) return;
    this.selectCase(next);
    if (inShelf) {
      this.res.shelfRow = BOOKCASES[next].row;
      this.sfx('whoosh');
      this.toast(BOOKCASES[next].title);
    } else {
      this.sfx('step');
    }
  }

  private selectCase(index: number): void {
    this.res.activeCase = clamp(index, 0, CASE_COUNT - 1);
    this.res.carouselPos = this.res.activeCase;
    this.res.panX = 0;
  }

  private enterCase(index: number): void {
    this.selectCase(index);
    this.res.shelfRow = BOOKCASES[this.res.activeCase].row;
    this.setMode('shelf');
    if (this.res.tutorial === 2) this.res.tutorial = 3;
  }

  private ladder(delta: number): void {
    const next = clamp(this.res.shelfRow + Math.sign(delta), 0, 2);
    if (next === this.res.shelfRow) return;
    const dir = next - this.res.shelfRow;
    this.res.shelfRow = next;
    this.sfx('step');
    this.events.push({ type: 'ladder', dir });
    this.toast(`사다리 이동 · ${['하단 선반', '중앙 선반', '상단 선반'][next]}`);
  }

  private cycleHand(): void {
    const hand = this.res.hand;
    if (hand.length <= 1) return;
    hand.unshift(hand.pop() as number);
    this.events.push({ type: 'handPulse' });
    this.sfx('riffle', hand.length);
    this.toast(`오른손 교체 · 「${this.spec(this.topOfHand()).title}」`);
  }

  // ------------------------------------------------------------- shelf play

  private quickPlace(): void {
    if (this.res.hand.length === 0) {
      this.goFloor();
      return;
    }
    // Lv.5: 이 책장에 맞는 책을 한 번에 전부 꽂는다.
    if (this.hasTool(5)) {
      const caseIndex = this.res.activeCase;
      const meta = BOOKCASES[caseIndex];
      let placed = 0;
      for (let i = this.res.hand.length - 1; i >= 0; i--) {
        const e = this.res.hand[i];
        const spec = this.spec(e);
        const matches = meta.setId ? spec.setId === meta.setId : !spec.setId;
        if (!matches) continue;
        this.res.hand.splice(this.res.hand.indexOf(e), 1);
        if (meta.setId) this.placeOnSetShelf(e, caseIndex, false);
        else this.placeOnColorShelf(e);
        placed += 1;
      }
      if (placed > 0) {
        this.toast(`일괄 정리 · ${placed}권을 한 번에 꽂았어요`);
        return;
      }
    }
    this.placeHeld();
  }

  private placeHeld(): boolean {
    const e = this.topOfHand();
    if (e < 0) {
      this.toast('손에 든 책이 없어요. 바닥에서 책을 주워 오세요');
      return false;
    }
    const spec = this.spec(e);
    const caseIndex = this.res.activeCase;
    const meta = BOOKCASES[caseIndex];

    if (meta.setId) {
      if (spec.setId !== meta.setId) {
        this.sfx('reject');
        this.toast(`이 책은 ${BOOKCASES[caseIndexFor(spec)].title} 책이에요. ◀ ▶ 로 넘겨 보세요`);
        return false;
      }
      this.res.hand.pop();
      this.placeOnSetShelf(e, caseIndex, false);
      return true;
    }

    this.res.hand.pop();
    this.placeOnColorShelf(e);
    return true;
  }

  private firstFreeColorSlot(): number {
    for (let s = 0; s < COLOR_SLOTS; s++) {
      if (this.shelf[COLOR_CASE * 16 + s] < 0) return s;
    }
    return -1;
  }

  /** ④ 색·크기 책장: 왼쪽 이웃과 색이 같거나 키가 비슷하면 정리 보너스. */
  private placeOnColorShelf(e: number): void {
    let slot = this.firstFreeColorSlot();
    if (slot < 0) {
      this.sellColorShelf();
      slot = 0;
    }
    const spec = this.spec(e);
    const prevEntity = slot > 0 ? this.shelf[COLOR_CASE * 16 + slot - 1] : -1;
    let bonus = 1;
    const tags: string[] = [];
    if (prevEntity >= 0) {
      const prev = this.spec(prevEntity);
      if (prev.colorGroup === spec.colorGroup) {
        bonus += 0.5;
        tags.push('색 맞춤');
      }
      if (Math.abs(prev.height - spec.height) <= 0.03) {
        bonus += 0.4;
        tags.push('키 맞춤');
      }
    }
    this.putOnShelf(e, COLOR_CASE, slot);
    this.addCatalog(spec);

    this.bumpCombo();
    const reward = Math.round(
      (16 + this.res.combo * 2) * bonus * this.multiplier() * (this.hasTool(2) ? 1.4 : 1),
    );
    this.earn(reward);
    this.res.stats.placed += 1;
    this.sfx('tak', this.res.combo, tags.length > 0);
    this.events.push({ type: 'punch', strength: 0.26 });
    this.events.push({ type: 'placed', e, caseIndex: COLOR_CASE, slot });
    this.toast(`「${spec.title}」 정리${tags.length ? ` · ${tags.join(' · ')}` : ''} +${reward}원`);
  }

  private sellColorShelf(): void {
    let count = 0;
    for (let s = 0; s < COLOR_SLOTS; s++) {
      const e = this.shelf[COLOR_CASE * 16 + s];
      if (e >= 0) {
        this.shelf[COLOR_CASE * 16 + s] = -1;
        this.world.destroy(e);
        count += 1;
      }
    }
    if (count === 0) {
      this.toast('④ 색·크기 책장에 판매할 책이 없어요');
      return;
    }
    const reward = Math.round(count * 20 * this.multiplier());
    this.earn(reward);
    this.res.duplicates += count;
    this.res.stats.sold += count;
    this.sfx('bell');
    this.toast(`책방 판매 ${count}권 +${reward}원 · 중복본 +${count}`);
  }

  private placeOnSetShelf(e: number, caseIndex: number, silent: boolean): boolean {
    const spec = this.spec(e);
    if (!spec.setId) return false;
    const key = caseIndex * 16 + spec.volume;
    const existing = this.shelf[key];
    let swapped = false;
    if (existing >= 0) {
      if (this.spec(existing).editionId === spec.editionId) {
        this.world.destroy(e);
        this.res.duplicates += 1;
        if (!silent) {
          this.sfx('riffle', 2);
          this.toast('이미 꽂힌 판본이에요. 중복본 보관함으로 옮겼어요 (+1)');
        }
        return false;
      }
      this.world.destroy(existing);
      this.shelf[key] = -1;
      this.res.duplicates += 1;
      swapped = true;
    }

    this.putOnShelf(e, caseIndex, spec.volume);
    this.addCatalog(spec);
    if (silent) return true;

    this.bumpCombo();
    this.res.stats.placed += 1;
    this.sfx('tak', this.res.combo, true);
    this.events.push({ type: 'punch', strength: 0.32 });
    this.events.push({ type: 'placed', e, caseIndex, slot: spec.volume });
    let bonus = Math.round(35 * this.multiplier());
    // Lv.4: 판본을 바꿔 꽂을 때마다 추가 수익
    if (swapped && this.hasTool(4)) bonus += Math.round(45 * this.multiplier());
    this.earn(bonus);
    this.checkSetCompletion(caseIndex, spec.setId, swapped);
    return true;
  }

  /** 마지막 권이 꽂히면 즉시 책등 그림이 이어진다. */
  private checkSetCompletion(caseIndex: number, setId: SetId, wasSwap: boolean): void {
    const set = SETS[setId];
    const editions = new Set<number>();
    for (let v = 1; v <= set.totalVolumes; v++) {
      const e = this.shelf[caseIndex * 16 + v];
      if (e < 0) return;
      editions.add(this.spec(e).editionIndex);
    }
    const unified = editions.size === 1;
    const editionIndex = [...editions][0] as 0 | 1;
    if (!this.isCompleted(setId)) {
      this.bloom(setId, editionIndex, unified);
    } else if (unified && !this.isUnified(setId)) {
      this.bloom(setId, editionIndex, true);
    } else if (wasSwap) {
      this.toast(`「${set.title}」 판본 교체 완료`);
    }
  }

  private bloom(setId: SetId, editionIndex: 0 | 1, unified: boolean): void {
    const set = SETS[setId];
    const r = this.res;
    if (!r.completed.includes(setId)) r.completed.push(setId);
    if (unified && !r.unified.includes(setId)) r.unified.push(setId);
    if (r.tutorial < 4) r.tutorial = 4;

    const reward = Math.round((unified ? 220 : 120) * this.multiplier());
    this.earn(reward);
    r.stamps += 1;
    r.stats.blooms += 1;
    this.selectCase(SET_ORDER.indexOf(setId));
    r.shelfRow = set.shelfRow;
    r.mode = 'bloom';
    this.sfx('bloom', 0, unified);
    this.events.push({ type: 'bloom', setId, editionIndex, unified });
    this.toast(
      unified
        ? `「${set.title}」 한 판본으로 그림 완성 +${reward}원`
        : `「${set.title}」 책등 그림이 이어졌어요 +${reward}원`,
      4,
    );
  }

  // ---------------------------------------------------------------- economy

  private buyTool(tier: number): void {
    if (this.hasTool(tier)) return;
    const info = TOOLS[tier - 1];
    if (!info) return;
    if (this.res.coins < info.cost) {
      this.sfx('reject');
      this.toast('책방 자금이 부족해요');
      return;
    }
    this.res.coins -= info.cost;
    this.res.tools.push(tier);
    this.sfx('bell');
    this.toast(`편의성 해금 · ${info.name}`);
  }

  private donate(): void {
    const r = this.res;
    if (r.duplicates <= 0) return;
    const needed = Math.max(0, DONATION_TARGET - r.donation);
    const give = Math.min(r.duplicates, Math.max(1, needed));
    r.duplicates -= give;
    r.donation += give;
    this.sfx('tak', r.donation, false);
    this.toast(`중복 책 ${give}권을 마을 제본소에 기증했어요`);
  }

  private firstMissing(): { setId: SetId; volume: number } | null {
    for (const setId of SET_ORDER) {
      const caseIndex = SET_ORDER.indexOf(setId);
      for (let v = 1; v <= SETS[setId].totalVolumes; v++) {
        if (this.shelf[caseIndex * 16 + v] < 0) return { setId, volume: v };
      }
    }
    return null;
  }

  private claimCeiling(): void {
    const r = this.res;
    if (r.donation < DONATION_TARGET) return;
    const missing = this.firstMissing();
    if (!missing) {
      this.toast('모든 세트를 이미 모았어요. 기증 게이지는 그대로 둘게요');
      return;
    }
    r.donation -= DONATION_TARGET;
    const e = this.giveToHand(designOf(missing.setId, missing.volume, 0));
    this.sfx('bloom', 0, false);
    if (e >= 0) this.toast(`기증 천장 · 「${this.spec(e).title}」 확정 수령`);
  }

  private discover(): void {
    const region = this.misc.pick(REGIONS);
    if (!this.res.routes.includes(region.name)) this.res.routes.push(region.name);
    const set = SETS[region.setId];
    const caseIndex = SET_ORDER.indexOf(region.setId);
    let volume = 1 + this.misc.int(set.totalVolumes);
    for (let v = 1; v <= set.totalVolumes; v++) {
      const existing = this.shelf[caseIndex * 16 + v];
      if (existing < 0 || this.spec(existing).editionIndex !== region.editionIndex) {
        volume = v;
        break;
      }
    }
    const e = this.giveToHand(designOf(region.setId, volume, region.editionIndex));
    this.sfx('bell');
    if (e >= 0) this.toast(`${region.name}에서 「${this.spec(e).title}」 발견`);
  }

  private barter(): void {
    const r = this.res;
    if (r.stamps <= 0 || r.duplicates <= 0) {
      this.sfx('reject');
      return;
    }
    r.stamps -= 1;
    r.duplicates -= 1;
    const missing = this.firstMissing();
    const design = missing ? designOf(missing.setId, missing.volume, 1) : designOf('seorak', 1, 1);
    const e = this.giveToHand(design);
    this.sfx('bloom', 0, false);
    if (e >= 0) this.toast(`물물교환 성사 · 「${this.spec(e).title}」 도착`, 3.2);
  }

  private preview(caseIndex: number): void {
    const setId = SET_ORDER[caseIndex];
    if (!setId || !this.isCompleted(setId)) return;
    this.selectCase(caseIndex);
    this.res.shelfRow = SETS[setId].shelfRow;
    this.res.mode = 'bloom';
    this.sfx('bloom', 0, this.isUnified(setId));
  }

  private primary(): void {
    const r = this.res;
    if (r.mode === 'floor') {
      this.openCarousel();
    } else if (r.mode === 'bloom') {
      this.setMode('shelf');
    } else if (r.mode === 'shelf') {
      const setId = BOOKCASES[r.activeCase].setId;
      if (setId && this.isCompleted(setId)) this.preview(r.activeCase);
      else this.goFloor();
    }
  }

  private secondary(): void {
    const r = this.res;
    if (r.mode === 'floor') {
      if (this.world.countIn(ZONE_FLOOR) >= FLOOR_HARD_CAP) {
        this.sfx('reject');
        this.toast('바닥이 가득해요. 먼저 책을 정리해 주세요');
        return;
      }
      this.sfx('tape');
      const made = this.spawnFloor(12, false);
      this.toast(`중고책 ${made}권을 매입해 바닥에 쏟았어요`);
    } else if (r.mode === 'bloom') {
      this.goFloor();
    } else if (r.mode === 'shelf') {
      if (r.activeCase === COLOR_CASE) this.sellColorShelf();
      else this.openCarousel();
    }
  }

  // ---------------------------------------------------------------- helpers

  private setMode(mode: Mode): void {
    this.res.mode = mode;
    this.res.yawVel = 0;
    this.res.panX = 0;
    this.sfx('whoosh');
  }

  private toast(text: string, seconds = 2.4): void {
    this.events.push({ type: 'toast', text, seconds });
  }

  private sfx(name: SfxName, n = 0, flag = false): void {
    this.events.push({ type: 'sfx', name, n, flag });
  }

  private earn(amount: number): void {
    this.res.coins += amount;
    this.events.push({ type: 'reward', amount });
  }

  private bumpCombo(): void {
    this.res.combo += 1;
    this.res.comboTimer = COMBO_WINDOW;
  }

  private addCatalog(spec: BookSpec): void {
    const key = catalogKey(spec);
    if (!this.res.catalog.includes(key)) this.res.catalog.push(key);
  }

  private putOnShelf(e: number, caseIndex: number, slot: number): void {
    this.world.zone[e] = ZONE_SHELF;
    this.world.slot[e] = caseIndex * 16 + slot;
    this.shelf[caseIndex * 16 + slot] = e;
  }

  private seedShelf(caseIndex: number, design: number): void {
    const e = this.world.create();
    if (e < 0) return;
    this.world.design[e] = design;
    const spec = DESIGNS[design];
    const slot = caseIndex === COLOR_CASE ? this.firstFreeColorSlot() : spec.volume;
    if (slot < 0) {
      this.world.destroy(e);
      return;
    }
    this.putOnShelf(e, caseIndex, slot);
    this.addCatalog(spec);
  }

  private giveToHand(design: number): number {
    const e = this.world.create();
    if (e < 0) return -1;
    this.world.design[e] = design;
    this.world.zone[e] = ZONE_HAND;
    this.res.hand.push(e);
    this.events.push({ type: 'handPulse' });
    return e;
  }

  /**
   * 다음에 나올 책. 미보유 세트 권이 48% 확률로 나오고,
   * 세트 완성까지 1권 남으면 그 권의 가중치를 3배로 올린다 (마지막 1권 가뭄 방지).
   */
  private rollNext(): number {
    const missing: number[] = [];
    for (const setId of SET_ORDER) {
      const set = SETS[setId];
      const caseIndex = SET_ORDER.indexOf(setId);
      const vols: number[] = [];
      for (let v = 1; v <= set.totalVolumes; v++) {
        if (this.shelf[caseIndex * 16 + v] < 0) vols.push(v);
      }
      if (vols.length === 0) continue;
      const weight = vols.length === 1 ? 3 : 1;
      for (let w = 0; w < weight; w++) {
        const vol = this.loot.pick(vols);
        const ed: 0 | 1 = this.res.routes.length > 0 && this.loot.chance(0.45) ? 1 : 0;
        missing.push(designOf(setId, vol, ed));
      }
    }
    if (missing.length > 0 && this.loot.chance(0.48)) return this.loot.pick(missing);
    return STANDALONE_START + this.loot.int(STANDALONE_COUNT);
  }

  /** 발밑을 중심으로 황금각 나선으로 흩뿌린다. 겹치면 아래 책 위에 쌓인다. */
  private spawnFloor(count: number, withHeroes: boolean): number {
    const designs: number[] = [];
    if (withHeroes) {
      designs.push(designOf('cafe', 4, 0), designOf('seorak', 1, 0), designOf('post', 3, 0));
    }
    while (designs.length < count) designs.push(this.rollNext());

    const w = this.world;
    let made = 0;
    designs.forEach((design, idx) => {
      if (w.countIn(ZONE_FLOOR) >= FLOOR_HARD_CAP) return;
      const e = w.create();
      if (e < 0) return;
      let x: number;
      let z: number;
      let yaw: number;
      if (withHeroes && idx < HERO_SPOTS.length) {
        [x, z, yaw] = HERO_SPOTS[idx];
      } else {
        const seq = this.res.spawnSeq++;
        const angle = (seq * 2.39996 + this.layout.next() * 0.35) % (Math.PI * 2);
        const radius = 0.68 + ((seq % 5) / 4) * 1.05 + this.layout.next() * 0.22;
        x = Math.sin(angle) * radius;
        z = -Math.cos(angle) * radius;
        yaw = (this.layout.next() - 0.5) * Math.PI * 2;
      }
      w.design[e] = design;
      w.zone[e] = ZONE_FLOOR;
      w.x[e] = x;
      w.z[e] = z;
      w.yaw[e] = yaw;
      w.y[e] = this.pileHeight(x, z, e);
      made += 1;
    });
    return made;
  }

  private pileHeight(x: number, z: number, self: number): number {
    const w = this.world;
    let top = 0;
    for (let e = 0; e < w.limit; e++) {
      if (e === self || !w.alive[e] || w.zone[e] !== ZONE_FLOOR) continue;
      if (Math.hypot(w.x[e] - x, w.z[e] - z) < 0.2) {
        top = Math.max(top, w.y[e] + DESIGNS[w.design[e]].width);
      }
    }
    return Math.min(top, 0.6);
  }

  /** 아래 책이 빠지면 위에 얹힌 책이 내려앉는다. */
  private settleFloor(): void {
    const w = this.world;
    const ids: number[] = [];
    for (let e = 0; e < w.limit; e++) {
      if (w.alive[e] && w.zone[e] === ZONE_FLOOR) ids.push(e);
    }
    ids.sort((a, b) => w.y[a] - w.y[b] || a - b);
    const settled: number[] = [];
    for (const e of ids) {
      let top = 0;
      for (const other of settled) {
        if (Math.hypot(w.x[other] - w.x[e], w.z[other] - w.z[e]) < 0.2) {
          top = Math.max(top, w.y[other] + DESIGNS[w.design[other]].width);
        }
      }
      w.y[e] = Math.min(top, 0.6);
      settled.push(e);
    }
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
