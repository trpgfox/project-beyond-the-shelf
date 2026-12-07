/**
 * HUD — Sim 상태를 읽어 DOM 에 비추기만 한다 (규칙은 전부 Sim 에 있다).
 * 매 프레임 호출되지만, 값이 바뀐 요소만 실제로 다시 쓴다.
 */
import { ZONE_FLOOR } from '../core/ecs';
import {
  BOOKCASES,
  CATALOG_TOTAL,
  COLOR_CASE,
  COLOR_SLOTS,
  DESIGNS,
  SETS,
  SET_ORDER,
  STANDALONE_COUNT,
  STANDALONE_START,
  TOOLS,
  caseIndexFor,
} from '../data/catalog';
import { spineThumb } from '../gen/paint';
import { COMBO_WINDOW, DONATION_TARGET, FREE_DELIVERY_INTERVAL, type CommandName, type Sim } from '../sim/sim';

export type DrawerTab = 'tools' | 'trade' | 'catalog';

export interface HudHost {
  readonly sim: Sim;
  command(name: CommandName, arg?: number): void;
  toggleMute(): boolean;
  resetGame(): void;
}

const DRAWER_TITLES: Record<DrawerTab, string> = {
  tools: '편의성 해금',
  trade: '지역 탐색 · 교환',
  catalog: '책 도감',
};

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`HUD element #${id} is missing`);
  return node as T;
}

export function formatCoins(n: number): string {
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(2)}억`;
  if (n >= 10_000) return `${(n / 10_000).toFixed(1)}만`;
  return Math.round(n).toLocaleString('ko-KR');
}

export class Hud {
  private readonly cache = new Map<HTMLElement, string>();
  private readonly thumbs = new Map<number, string>();
  private toastTimer = 0;
  private drawerTab: DrawerTab | null = null;
  private drawerKey = '';
  private confirmReset = false;
  private floaterSeq = 0;

  private readonly coins = el('coins');
  private readonly catalog = el('catalog');
  private readonly mult = el('mult');
  private readonly delivery = el('delivery');
  private readonly deliveryBar = el('delivery-bar');
  private readonly muteBtn = el<HTMLButtonElement>('btn-mute');
  private readonly ledger = el('ledger');
  private readonly guideBox = el('guide');
  private readonly guideBadge = el('guide-badge');
  private readonly guideText = el('guide-text');
  private readonly held = el('held');
  private readonly heldSpine = el<HTMLImageElement>('held-spine');
  private readonly heldTitle = el('held-title');
  private readonly heldHint = el('held-hint');
  private readonly heldCount = el('held-count');
  private readonly cycleBtn = el<HTMLButtonElement>('btn-cycle');
  private readonly floaters = el('floaters');
  private readonly toastEl = el('toast');
  private readonly combo = el('combo');
  private readonly comboText = el('combo-text');
  private readonly comboBar = el('combo-bar');
  private readonly carCard = el('carousel-card');
  private readonly carIndex = el('car-index');
  private readonly carTitle = el('car-title');
  private readonly carSub = el('car-sub');
  private readonly carDots = Array.from(el('car-dots').children) as HTMLElement[];
  private readonly ctxRow = el('ctx-row');
  private readonly ctxPrimary = el<HTMLButtonElement>('ctx-primary');
  private readonly ctxSecondary = el<HTMLButtonElement>('ctx-secondary');
  private readonly rowFloor = el('row-floor');
  private readonly rowShelf = el('row-shelf');
  private readonly rowCarousel = el('row-carousel');
  private readonly pickBtn = el<HTMLButtonElement>('btn-pick');
  private readonly placeBtn = el<HTMLButtonElement>('btn-place');
  private readonly ladderUp = el<HTMLButtonElement>('btn-ladder-up');
  private readonly ladderDown = el<HTMLButtonElement>('btn-ladder-down');
  private readonly casePrev = el<HTMLButtonElement>('btn-case-prev');
  private readonly caseNext = el<HTMLButtonElement>('btn-case-next');
  private readonly carPrev = el<HTMLButtonElement>('car-prev');
  private readonly carNext = el<HTMLButtonElement>('car-next');
  private readonly navFloor = el('nav-floor');
  private readonly navShelf = el('nav-shelf');
  private readonly navTools = el('nav-tools');
  private readonly navTrade = el('nav-trade');
  private readonly navCatalog = el('nav-catalog');
  private readonly drawer = el('drawer');
  private readonly drawerTitle = el('drawer-title');
  private readonly drawerNote = el('drawer-note');
  private readonly drawerBody = el('drawer-body');

  constructor(private readonly host: HudHost) {
    const bind = (id: string, name: CommandName, arg = 0): void => {
      el(id).addEventListener('click', () => this.host.command(name, arg));
    };
    bind('ctx-primary', 'primary');
    bind('ctx-secondary', 'secondary');
    bind('btn-turn-left', 'turn', 1);
    bind('btn-turn-right', 'turn', -1);
    bind('btn-pick', 'autoPick');
    bind('btn-case-prev', 'adjacent', -1);
    bind('btn-case-next', 'adjacent', 1);
    bind('btn-ladder-down', 'ladder', -1);
    bind('btn-ladder-up', 'ladder', 1);
    bind('btn-place', 'place');
    bind('car-prev', 'carouselStep', -1);
    bind('car-next', 'carouselStep', 1);
    bind('car-enter', 'enter', -1);
    bind('btn-cycle', 'cycle');

    this.navFloor.addEventListener('click', () => {
      this.closeDrawer();
      if (this.host.sim.res.mode !== 'floor') this.host.command('floor');
    });
    this.navShelf.addEventListener('click', () => {
      this.closeDrawer();
      const mode = this.host.sim.res.mode;
      if (mode === 'floor' || mode === 'bloom') this.host.command('carousel');
      else if (mode === 'shelf') this.host.command('carousel');
    });
    this.navTools.addEventListener('click', () => this.toggleDrawer('tools'));
    this.navTrade.addEventListener('click', () => this.toggleDrawer('trade'));
    this.navCatalog.addEventListener('click', () => this.toggleDrawer('catalog'));
    el('drawer-close').addEventListener('click', () => this.closeDrawer());
    this.drawer.addEventListener('click', (event) => {
      if (event.target === this.drawer) this.closeDrawer();
    });

    this.muteBtn.addEventListener('click', () => this.setMuted(this.host.toggleMute()));

    // 서랍 안 버튼은 위임으로 처리한다 (내용이 자주 다시 그려진다).
    this.drawerBody.addEventListener('click', (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-cmd]');
      if (!target || (target as HTMLButtonElement).disabled) return;
      const cmd = target.dataset.cmd as string;
      const arg = Number(target.dataset.arg ?? 0);
      if (cmd === 'reset') {
        if (!this.confirmReset) {
          this.confirmReset = true;
          return;
        }
        this.confirmReset = false;
        this.closeDrawer();
        this.host.resetGame();
        return;
      }
      this.host.command(cmd as CommandName, arg);
      if (cmd === 'preview') this.closeDrawer();
    });
  }

  get drawerOpen(): boolean {
    return this.drawerTab !== null;
  }

  setMuted(muted: boolean): void {
    this.muteBtn.setAttribute('aria-pressed', String(muted));
    this.muteBtn.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
    this.muteBtn.classList.toggle('muted', muted);
  }

  toggleDrawer(tab: DrawerTab): void {
    if (this.drawerTab === tab) this.closeDrawer();
    else this.openDrawer(tab);
  }

  openDrawer(tab: DrawerTab): void {
    this.drawerTab = tab;
    this.drawerKey = '';
    this.confirmReset = false;
    this.drawer.hidden = false;
    this.drawerNote.textContent = '';
    this.drawerTitle.textContent = DRAWER_TITLES[tab];
  }

  closeDrawer(): void {
    this.drawerTab = null;
    this.confirmReset = false;
    this.drawer.hidden = true;
  }

  toast(text: string, seconds: number): void {
    this.toastEl.textContent = text;
    this.toastEl.hidden = false;
    this.toastEl.classList.remove('show');
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('show');
    this.toastTimer = seconds;
    if (this.drawerOpen) this.drawerNote.textContent = text;
  }

  /** 수익이 났을 때 장부 위로 떠오르는 숫자 */
  reward(amount: number): void {
    if (amount <= 0) return;
    while (this.floaters.childElementCount >= 5) this.floaters.firstElementChild?.remove();
    const node = document.createElement('span');
    node.className = 'floater';
    node.textContent = `+${formatCoins(amount)}원`;
    node.style.setProperty('--dx', `${((this.floaterSeq++ % 5) - 2) * 14}px`);
    node.addEventListener('animationend', () => node.remove());
    this.floaters.append(node);
    window.setTimeout(() => node.remove(), 1600);
    this.coins.classList.remove('bump');
    void this.coins.offsetWidth;
    this.coins.classList.add('bump');
  }

  /** HUD 가 위·아래에서 가리는 높이(px). 토스트처럼 잠깐 뜨는 것은 세지 않는다. */
  insets(appHeight: number, appTop: number): { top: number; bottom: number } {
    const mode = this.host.sim.res.mode;
    let top = this.guideBox.getBoundingClientRect().bottom - appTop;
    if (!this.held.hidden) top = Math.max(top, this.held.getBoundingClientRect().bottom - appTop);
    if (top <= 0) top = this.ledger.getBoundingClientRect().bottom - appTop;
    const first = mode === 'carousel' ? this.carCard : this.ctxRow;
    const bottom = appHeight - (first.getBoundingClientRect().top - appTop);
    return { top: Math.max(0, top), bottom: Math.max(0, bottom) };
  }

  private text(node: HTMLElement, value: string): void {
    if (this.cache.get(node) === value) return;
    this.cache.set(node, value);
    node.textContent = value;
  }

  private show(node: HTMLElement, visible: boolean): void {
    if (node.hidden === !visible) return;
    node.hidden = !visible;
  }

  private thumb(design: number): string {
    let url = this.thumbs.get(design);
    if (!url) {
      url = spineThumb(design);
      this.thumbs.set(design, url);
    }
    return url;
  }

  /** 웹폰트가 도착해 책등을 다시 구웠을 때 */
  clearThumbs(): void {
    this.thumbs.clear();
    this.cache.delete(this.heldSpine);
    this.drawerKey = '';
  }

  update(dt: number): void {
    const sim = this.host.sim;
    const r = sim.res;
    const mode = r.mode;

    // ---- 장부
    this.text(this.coins, `${formatCoins(r.coins)}원`);
    this.text(this.catalog, String(r.catalog.length));
    this.text(this.mult, `×${sim.multiplier().toFixed(2)}`);
    this.text(this.delivery, `${Math.max(0, Math.ceil(r.deliveryTimer))}초`);
    const fill = (1 - r.deliveryTimer / FREE_DELIVERY_INTERVAL).toFixed(2);
    if (this.cache.get(this.deliveryBar) !== fill) {
      this.cache.set(this.deliveryBar, fill);
      this.deliveryBar.style.transform = `scaleX(${fill})`;
    }

    // ---- 안내
    const [badge, guide] = this.guide();
    this.text(this.guideBadge, badge);
    this.text(this.guideText, guide);

    // ---- 손에 든 책
    const top = sim.topOfHand();
    this.show(this.held, top >= 0 && mode !== 'bloom');
    if (top >= 0) {
      const spec = sim.spec(top);
      const design = sim.world.design[top];
      const key = String(design);
      if (this.cache.get(this.heldSpine) !== key) {
        this.cache.set(this.heldSpine, key);
        this.heldSpine.src = this.thumb(design);
      }
      this.text(this.heldTitle, spec.title);
      const home = BOOKCASES[caseIndexFor(spec)].title;
      this.text(this.heldHint, spec.setId ? `${home} · ${spec.editionLabel}` : `${home} · 낱권`);
      this.text(this.heldCount, `${r.hand.length}/${sim.maxStack()}`);
      this.show(this.cycleBtn, r.hand.length > 1);
    }

    // ---- 토스트 · 콤보
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.hidden = true;
    }
    this.show(this.combo, r.combo >= 2 && mode === 'shelf');
    if (r.combo >= 2) {
      this.text(this.comboText, `콤보 ×${r.combo}`);
      const left = Math.max(0, r.comboTimer / COMBO_WINDOW).toFixed(2);
      if (this.cache.get(this.comboBar) !== left) {
        this.cache.set(this.comboBar, left);
        this.comboBar.style.transform = `scaleX(${left})`;
      }
    }

    // ---- 모드별 조작 줄
    this.show(this.rowFloor, mode === 'floor');
    this.show(this.rowShelf, mode === 'shelf');
    this.show(this.rowCarousel, mode === 'carousel');
    this.show(this.carCard, mode === 'carousel');
    this.show(this.ctxRow, mode !== 'carousel');

    const meta = BOOKCASES[r.activeCase];
    if (mode === 'floor') {
      const floorCount = sim.world.countIn(ZONE_FLOOR);
      this.text(this.ctxPrimary, r.hand.length > 0 ? '책장으로 가서 꽂기' : '책장 둘러보기');
      this.text(this.ctxSecondary, '헌책 매입해 쏟기');
      this.text(this.pickBtn, floorCount === 0 ? '새 책 받기' : sim.hasTool(3) ? '가까운 책 3권 줍기' : '가까운 책 줍기');
    } else if (mode === 'shelf') {
      const done = Boolean(meta.setId && sim.isCompleted(meta.setId));
      this.text(this.ctxPrimary, done ? '책등 풍경 감상' : '바닥으로 돌아가기');
      this.text(this.ctxSecondary, r.activeCase === COLOR_CASE ? '책장 비우고 판매' : '책장 목록');
      this.text(this.placeBtn, r.hand.length === 0 ? '바닥에서 책 줍기' : sim.hasTool(5) ? '한 번에 꽂기' : '책 꽂기');
      this.ladderUp.disabled = r.shelfRow >= 2;
      this.ladderDown.disabled = r.shelfRow <= 0;
      this.casePrev.disabled = r.activeCase <= 0;
      this.caseNext.disabled = r.activeCase >= BOOKCASES.length - 1;
    } else if (mode === 'bloom') {
      this.text(this.ctxPrimary, '책장으로 돌아가기');
      this.text(this.ctxSecondary, '바닥으로');
    } else {
      this.text(this.carIndex, `${r.activeCase + 1} / ${BOOKCASES.length}`);
      this.text(this.carTitle, meta.title);
      this.text(this.carSub, this.caseProgress(r.activeCase));
      this.carDots.forEach((dot, i) => dot.classList.toggle('on', i === r.activeCase));
      this.carPrev.disabled = r.activeCase <= 0;
      this.carNext.disabled = r.activeCase >= BOOKCASES.length - 1;
    }
    this.ctxPrimary.classList.toggle('brass', mode !== 'shelf' || Boolean(meta.setId && sim.isCompleted(meta.setId)));

    // ---- 하단 탭
    this.navFloor.classList.toggle('active', !this.drawerOpen && mode === 'floor');
    this.navShelf.classList.toggle('active', !this.drawerOpen && mode !== 'floor');
    this.navTools.classList.toggle('active', this.drawerTab === 'tools');
    this.navTrade.classList.toggle('active', this.drawerTab === 'trade');
    this.navCatalog.classList.toggle('active', this.drawerTab === 'catalog');
    // 살 수 있는 도구가 생기면 탭에 점을 찍는다.
    const canBuy = TOOLS.some((tool) => !sim.hasTool(tool.tier) && r.coins >= tool.cost);
    this.navTools.classList.toggle('dot', canBuy);
    this.navTrade.classList.toggle('dot', r.donation >= DONATION_TARGET);

    if (this.drawerTab) this.renderDrawer(this.drawerTab);
  }

  private caseProgress(caseIndex: number): string {
    const sim = this.host.sim;
    const meta = BOOKCASES[caseIndex];
    if (!meta.setId) return `낱권 ${sim.shelfCount(caseIndex)}/${COLOR_SLOTS}칸 · 색·키 맞춤 보너스`;
    const set = SETS[meta.setId];
    const have = sim.shelfCount(caseIndex);
    if (sim.isUnified(meta.setId)) return `「${set.title}」 한 판본 완성 · 수익 ×${set.unifiedMultiplier}`;
    if (sim.isCompleted(meta.setId)) return `「${set.title}」 완성 · 수익 ×${set.baseMultiplier}`;
    return `「${set.title}」 ${have}/${set.totalVolumes}권`;
  }

  private guide(): [string, string] {
    const sim = this.host.sim;
    const r = sim.res;
    switch (r.tutorial) {
      case 0:
        return ['첫째', '화면을 좌우로 끌어 둘러보고, 금빛 표식이 뜬 책을 눌러 집어 보세요.'];
      case 1:
        return ['둘째', '아래 [책장] 을 눌러 책장 목록을 열어요.'];
      case 2:
        return ['셋째', '좌우로 넘겨 ① 심야 다방 책장을 고르고 [이 책장 정리하기].'];
      case 3:
        return ['넷째', '[책 꽂기] 로 4권을 꽂으면 책등 그림이 하나로 이어져요.'];
      default:
        break;
    }
    if (r.mode === 'bloom') return ['감상', '책등 너머의 풍경이 살아 움직여요. 천천히 구경하세요.'];
    for (const setId of SET_ORDER) {
      if (sim.isCompleted(setId)) continue;
      const set = SETS[setId];
      const have = sim.shelfCount(SET_ORDER.indexOf(setId));
      return ['다음 목표', `「${set.title}」 ${have}/${set.totalVolumes}권 — 금빛 표식이 뜬 책을 찾아 꽂아요.`];
    }
    for (const setId of SET_ORDER) {
      if (!sim.isUnified(setId)) {
        return ['다음 목표', `「${SETS[setId].title}」을 한 판본으로 통일하면 금박 테두리와 더 큰 배율이 생겨요.`];
      }
    }
    return ['책방 완성', '모든 책등 풍경을 한 판본으로 완성했어요. 방문객 수익이 계속 쌓여요.'];
  }

  // ------------------------------------------------------------------ 서랍

  private renderDrawer(tab: DrawerTab): void {
    const sim = this.host.sim;
    const r = sim.res;
    let key: string;
    if (tab === 'tools') {
      key = `t|${r.tools.join(',')}|${TOOLS.map((tool) => (r.coins >= tool.cost ? 1 : 0)).join('')}`;
    } else if (tab === 'trade') {
      key = `r|${r.duplicates}|${r.stamps}|${r.donation}|${r.routes.length}|${r.hand.length}|${sim.maxStack()}`;
    } else {
      let shelved = '';
      for (const setId of SET_ORDER) {
        const c = SET_ORDER.indexOf(setId);
        for (let v = 1; v <= SETS[setId].totalVolumes; v++) {
          const e = sim.shelfEntity(c, v);
          shelved += e < 0 ? '-' : sim.spec(e).editionIndex;
        }
      }
      key = `c|${r.catalog.length}|${r.completed.join()}|${r.unified.join()}|${shelved}|${this.confirmReset}|${r.stats.placed}`;
    }
    if (key === this.drawerKey) return;
    this.drawerKey = key;
    this.drawerBody.innerHTML = tab === 'tools' ? this.toolsHtml() : tab === 'trade' ? this.tradeHtml() : this.catalogHtml();
  }

  private toolsHtml(): string {
    const sim = this.host.sim;
    const rows = TOOLS.map((tool) => {
      const owned = sim.hasTool(tool.tier);
      const affordable = sim.res.coins >= tool.cost;
      const action = owned
        ? '<span class="owned">보유 중</span>'
        : `<button class="btn brass small" type="button" data-cmd="buyTool" data-arg="${tool.tier}"${affordable ? '' : ' disabled'}>${formatCoins(tool.cost)}원</button>`;
      return `<li class="card${owned ? ' is-owned' : ''}">
        <span class="tier">Lv.${tool.tier}</span>
        <div class="card-body"><strong>${tool.name}</strong><small>${tool.description}</small></div>
        ${action}
      </li>`;
    }).join('');
    return `<p class="lede">책을 꽂아 번 자금으로 정리 도구를 들입니다. 한 번 들이면 계속 쓸 수 있어요.</p><ul class="cards">${rows}</ul>`;
  }

  private tradeHtml(): string {
    const sim = this.host.sim;
    const r = sim.res;
    const full = r.hand.length >= 16;
    const canDonate = r.duplicates > 0;
    const canClaim = r.donation >= DONATION_TARGET;
    const canBarter = r.stamps > 0 && r.duplicates > 0;
    const pips = Array.from({ length: DONATION_TARGET }, (_, i) => `<i class="${i < r.donation ? 'on' : ''}"></i>`).join('');
    const routes = r.routes.length
      ? r.routes.map((name) => `<span class="chip">${name}</span>`).join('')
      : '<span class="chip ghost">아직 다녀온 곳이 없어요</span>';
    return `
      <div class="stock">
        <span><b>${r.duplicates}</b>권<small>중복본</small></span>
        <span><b>${r.stamps}</b>장<small>우표</small></span>
        <span><b>${Math.min(r.donation, 99)}</b>/${DONATION_TARGET}<small>기증</small></span>
      </div>
      <section class="block">
        <h3>기증 천장</h3>
        <p>중복본 ${DONATION_TARGET}권을 마을 제본소에 기증하면, 아직 없는 세트 책 1권을 확정으로 받아요.</p>
        <div class="pips" aria-hidden="true">${pips}</div>
        <div class="row">
          <button class="btn small" type="button" data-cmd="donate"${canDonate ? '' : ' disabled'}>중복본 기증</button>
          <button class="btn brass small" type="button" data-cmd="claim"${canClaim && !full ? '' : ' disabled'}>확정 수령</button>
        </div>
      </section>
      <section class="block">
        <h3>지역 탐색</h3>
        <p>먼 동네 책방에서 그 지역 판본을 한 권 구해 와요. 다녀온 뒤로는 배송에도 지역 판본이 섞여요.</p>
        <div class="chips">${routes}</div>
        <div class="row"><button class="btn brass small" type="button" data-cmd="discover"${full ? ' disabled' : ''}>탐색 나서기</button></div>
      </section>
      <section class="block">
        <h3>물물교환</h3>
        <p>우표 1장과 중복본 1권을 보내면, 아직 없는 권의 지역 판본이 우편으로 도착해요.</p>
        <div class="row"><button class="btn brass small" type="button" data-cmd="barter"${canBarter && !full ? '' : ' disabled'}>우표 1 + 중복본 1 교환</button></div>
      </section>`;
  }

  private catalogHtml(): string {
    const sim = this.host.sim;
    const r = sim.res;
    const sets = SET_ORDER.map((setId, caseIndex) => {
      const set = SETS[setId];
      let have = 0;
      let spines = '';
      for (let v = 1; v <= set.totalVolumes; v++) {
        const e = sim.shelfEntity(caseIndex, v);
        if (e >= 0) {
          have += 1;
          spines += `<img src="${this.thumb(sim.world.design[e])}" alt="${v}권 ${sim.spec(e).editionLabel}" />`;
        } else {
          spines += `<i class="gap" aria-label="${v}권 없음">${v}</i>`;
        }
      }
      const done = sim.isCompleted(setId);
      const state = sim.isUnified(setId)
        ? `한 판본 완성 · 수익 ×${set.unifiedMultiplier}`
        : done
          ? `완성 · 수익 ×${set.baseMultiplier} (통일하면 ×${set.unifiedMultiplier})`
          : `${have}/${set.totalVolumes}권 · 완성하면 수익 ×${set.baseMultiplier}`;
      const view = done ? `<button class="btn small" type="button" data-cmd="preview" data-arg="${caseIndex}">풍경 감상</button>` : '';
      return `<section class="block set${done ? ' done' : ''}">
        <header><h3>${set.title}</h3>${view}</header>
        <div class="spines" style="--h:${Math.round(set.bookHeight * 190)}px">${spines}</div>
        <p>${state}</p>
      </section>`;
    }).join('');

    let singles = '';
    for (let i = 0; i < STANDALONE_COUNT; i++) {
      const design = STANDALONE_START + i;
      const spec = DESIGNS[design];
      singles += r.catalog.includes(spec.id)
        ? `<img src="${this.thumb(design)}" alt="${spec.title}" title="${spec.title} — ${spec.memoryNote}" />`
        : `<i class="gap" aria-label="미발견">?</i>`;
    }
    return `
      <p class="lede">모은 책 <b>${r.catalog.length}</b> / ${CATALOG_TOTAL}종 · 한 종마다 수익 +2%</p>
      ${sets}
      <section class="block">
        <header><h3>낱권 12종</h3></header>
        <div class="spines" style="--h:62px">${singles}</div>
        <p>④ 색·크기 책장에 꽂으면 도감에 올라요.</p>
      </section>
      <section class="block stats">
        <span>주운 책 <b>${r.stats.picked}</b></span><span>꽂은 책 <b>${r.stats.placed}</b></span><span>판매 <b>${r.stats.sold}</b></span><span>풍경 <b>${r.stats.blooms}</b></span>
      </section>
      <div class="row end">
        <button class="btn small${this.confirmReset ? ' danger' : ''}" type="button" data-cmd="reset">${this.confirmReset ? '정말 지울까요? 한 번 더 누르면 처음부터' : '책방 처음부터 다시 열기'}</button>
      </div>`;
  }
}
