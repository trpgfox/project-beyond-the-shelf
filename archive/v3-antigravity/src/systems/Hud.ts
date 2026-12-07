import {
  BASE_CATALOG_COUNT,
  PANORAMA_SETS,
  PANORAMA_SET_ORDER,
  type BookSpec,
  type PanoramaSetId,
} from '../data/bookCatalog';
import { COZY_TOOLS, type CozyToolTier } from './ViewmodelRig';
import type { CameraMode } from './CameraRig';

export type DrawerTab = 'tools' | 'mail' | 'catalog';

export interface BookcaseSummary {
  index: number;
  title: string;
  subtitle: string;
  progressText: string;
  matchesHeld: boolean;
}

export interface HudSnapshot {
  coins: number;
  catalogCount: number;
  deliverySecondsLeft: number;
  globalMultiplier: number;
  mode: CameraMode;
  activeBookcase: number;
  bookcaseSummaries: BookcaseSummary[];
  handStack: BookSpec[];
  maxStack: number;
  activeTool: CozyToolTier;
  unlockedTools: Set<CozyToolTier>;
  donationCount: number;
  donationTarget: number;
  stamps: number;
  duplicateCount: number;
  regionalRoutes: string[];
  completedSets: Set<PanoramaSetId>;
  unifiedSets: Set<PanoramaSetId>;
  shelfCounts: Record<PanoramaSetId, number>;
  guideBadge: string;
  guideText: string;
  muted: boolean;
}

export interface HudCallbacks {
  onToggleMute: () => void;
  onGoFloor: () => void;
  onOpenCarousel: () => void;
  onCarouselStep: (delta: number) => void;
  onCarouselEnter: () => void;
  onFloorTurn90: (dir: -1 | 1) => void;
  onClickerAutoPick: () => void;
  onClickerQuickPlace: () => void;
  onShelfLadderStep: (delta: number) => void;
  onShelfAdjacentBookcase: (delta: number) => void;
  onCycleHandStack: () => void;
  onPrimaryContext: () => void;
  onSecondaryContext: () => void;
  onBuyTool: (tier: CozyToolTier) => void;
  onDonateDuplicates: () => void;
  onClaimCeilingBook: () => void;
  onDiscoverLocalBooks: () => void;
  onSendBarterTrade: () => void;
  onToggleBloomScan: (setId: PanoramaSetId) => void;
}

/**
 * Clean Cozy Bookshop HUD focused on Dotori's vision:
 * - No Doom HUD portrait/jargon
 * - Clicker-friendly 90° spin buttons + 1-tap pickup + 1-tap place + ladder X/Y buttons
 * - Phone App Switcher 3D Bookcase Carousel controls
 * - Free periodic book delivery countdown
 */
export class Hud {
  private readonly coinsEl = this.el('#coins-value');
  private readonly catalogEl = this.el('#catalog-value');
  private readonly deliveryEl = this.el('#delivery-value');
  private readonly muteBtn = this.el<HTMLButtonElement>('#mute-btn');
  private readonly guideBadgeEl = this.el('#guide-step-badge');
  private readonly guideTextEl = this.el('#guide-text');

  private readonly heldPill = this.el('#held-book-pill');
  private readonly heldCountEl = this.el('#held-stack-count');
  private readonly heldTitleEl = this.el('#held-book-title');
  private readonly heldHintEl = this.el('#held-book-hint');
  private readonly cycleHandBtn = this.el<HTMLButtonElement>('#cycle-hand-btn');

  private readonly carouselHud = this.el('#carousel-hud');
  private readonly carouselTag = this.el('#carousel-index-tag');
  private readonly carouselTitle = this.el('#carousel-bookcase-title');
  private readonly carouselSub = this.el('#carousel-bookcase-sub');
  private readonly carouselPrevBtn = this.el<HTMLButtonElement>('#carousel-prev-btn');
  private readonly carouselNextBtn = this.el<HTMLButtonElement>('#carousel-next-btn');
  private readonly carouselEnterBtn = this.el<HTMLButtonElement>('#carousel-enter-btn');
  private readonly carouselDots = this.el('#carousel-dots');

  private readonly clickerDock = this.el('#clicker-dock');
  private readonly ctxPrimaryBtn = this.el<HTMLButtonElement>('#ctx-primary-btn');
  private readonly ctxSecondaryBtn = this.el<HTMLButtonElement>('#ctx-secondary-btn');
  private readonly floorClickerRow = this.el('#floor-clicker-row');
  private readonly shelfClickerRow = this.el('#shelf-clicker-row');
  private readonly turnLeftBtn = this.el<HTMLButtonElement>('#turn-left-btn');
  private readonly turnRightBtn = this.el<HTMLButtonElement>('#turn-right-btn');
  private readonly autoPickBtn = this.el<HTMLButtonElement>('#auto-pick-btn');
  private readonly shelfPrevBtn = this.el<HTMLButtonElement>('#shelf-prev-btn');
  private readonly shelfNextBtn = this.el<HTMLButtonElement>('#shelf-next-btn');
  private readonly ladderDownBtn = this.el<HTMLButtonElement>('#ladder-down-btn');
  private readonly ladderUpBtn = this.el<HTMLButtonElement>('#ladder-up-btn');
  private readonly quickPlaceBtn = this.el<HTMLButtonElement>('#quick-place-btn');

  private readonly toastEl = this.el('#toast');

  private readonly floorBtn = this.el<HTMLButtonElement>('#floor-btn');
  private readonly carouselBtn = this.el<HTMLButtonElement>('#carousel-btn');
  private readonly shopBtn = this.el<HTMLButtonElement>('#shop-btn');
  private readonly tradeBtn = this.el<HTMLButtonElement>('#trade-btn');
  private readonly switcherHandle = this.el<HTMLButtonElement>('#switcher-handle');

  private readonly drawerOverlay = this.el('#drawer-overlay');
  private readonly drawerCloseBtn = this.el<HTMLButtonElement>('#drawer-close-btn');
  private readonly drawerBody = this.el('#drawer-body');

  private drawerOpen = false;
  private activeTab: DrawerTab = 'tools';
  private toastTimer = 0;
  private lastSnapshot: HudSnapshot | null = null;

  constructor(private readonly cb: HudCallbacks) {
    this.muteBtn.addEventListener('click', () => this.cb.onToggleMute());
    this.floorBtn.addEventListener('click', () => this.cb.onGoFloor());
    this.carouselBtn.addEventListener('click', () => this.cb.onOpenCarousel());
    this.switcherHandle.addEventListener('click', () => this.cb.onOpenCarousel());
    this.carouselPrevBtn.addEventListener('click', () => this.cb.onCarouselStep(-1));
    this.carouselNextBtn.addEventListener('click', () => this.cb.onCarouselStep(1));
    this.carouselEnterBtn.addEventListener('click', () => this.cb.onCarouselEnter());

    this.turnLeftBtn.addEventListener('click', () => this.cb.onFloorTurn90(1));
    this.turnRightBtn.addEventListener('click', () => this.cb.onFloorTurn90(-1));
    this.autoPickBtn.addEventListener('click', () => this.cb.onClickerAutoPick());

    this.shelfPrevBtn.addEventListener('click', () => this.cb.onShelfAdjacentBookcase(-1));
    this.shelfNextBtn.addEventListener('click', () => this.cb.onShelfAdjacentBookcase(1));
    this.ladderDownBtn.addEventListener('click', () => this.cb.onShelfLadderStep(-1));
    this.ladderUpBtn.addEventListener('click', () => this.cb.onShelfLadderStep(1));
    this.quickPlaceBtn.addEventListener('click', () => this.cb.onClickerQuickPlace());

    this.cycleHandBtn.addEventListener('click', () => this.cb.onCycleHandStack());
    this.ctxPrimaryBtn.addEventListener('click', () => this.cb.onPrimaryContext());
    this.ctxSecondaryBtn.addEventListener('click', () => this.cb.onSecondaryContext());

    this.shopBtn.addEventListener('click', () => this.openDrawerTab('tools'));
    this.tradeBtn.addEventListener('click', () => this.openDrawerTab('mail'));
    this.drawerCloseBtn.addEventListener('click', () => this.setDrawerOpen(false));
    this.drawerOverlay.addEventListener('click', (e) => {
      if (e.target === this.drawerOverlay) this.setDrawerOpen(false);
    });
    this.drawerOverlay.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openDrawerTab((btn.dataset.tab as DrawerTab) || 'tools');
      });
    });
  }

  public openDrawerTab(tab: DrawerTab): void {
    this.activeTab = tab;
    this.drawerOverlay.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    this.setDrawerOpen(true);
  }

  public setDrawerOpen(open: boolean): void {
    this.drawerOpen = open;
    this.drawerOverlay.classList.toggle('hidden', !open);
    if (open && this.lastSnapshot) this.renderDrawer(this.lastSnapshot);
  }

  public isModalOpen(): boolean {
    return this.drawerOpen;
  }

  public showToast(msg: string, duration = 2.4): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    this.toastTimer = duration;
  }

  public update(snap: HudSnapshot, delta: number): void {
    this.lastSnapshot = snap;

    this.coinsEl.textContent = `${Math.floor(snap.coins)}원`;
    this.catalogEl.textContent = `${snap.catalogCount}`;
    const sec = Math.max(0, Math.ceil(snap.deliverySecondsLeft));
    this.deliveryEl.textContent = `00:${String(sec).padStart(2, '0')}`;
    this.muteBtn.textContent = snap.muted ? '🔇' : '🔊';

    this.guideBadgeEl.textContent = snap.guideBadge;
    this.guideTextEl.textContent = snap.guideText;

    // Active bottom nav highlight
    this.floorBtn.classList.toggle('active', snap.mode === 'floor');
    this.carouselBtn.classList.toggle('active', snap.mode === 'carousel' || snap.mode === 'shelf');

    // Held book pill
    const heldTop = snap.handStack[snap.handStack.length - 1];
    if (heldTop && snap.mode !== 'bloom') {
      this.heldPill.classList.remove('hidden');
      this.heldCountEl.textContent = `${snap.handStack.length}/${snap.maxStack}권`;
      this.heldTitleEl.textContent = heldTop.title;
      const targetName =
        heldTop.setId === 'cafe'
          ? '① 심야 다방 책장'
          : heldTop.setId === 'post'
            ? '② 달빛 우체국 책장'
            : heldTop.setId === 'seorak'
              ? '③ 설악산 사계 책장'
              : '④ 색·크기 정리 책장';
      const heightCm = Math.round(heldTop.height * 100);
      this.heldHintEl.textContent = `${targetName} · 키 ${heightCm}cm · ${heldTop.editionLabel}`;
      this.cycleHandBtn.classList.toggle('hidden', snap.handStack.length <= 1);
    } else {
      this.heldPill.classList.add('hidden');
    }

    // Carousel HUD vs Clicker Dock
    const isCarousel = snap.mode === 'carousel';
    this.carouselHud.classList.toggle('hidden', !isCarousel);
    this.clickerDock.classList.toggle('hidden', isCarousel);

    if (isCarousel) {
      const sum = snap.bookcaseSummaries[snap.activeBookcase] ?? snap.bookcaseSummaries[0];
      this.carouselTag.textContent = `${snap.activeBookcase + 1} / ${snap.bookcaseSummaries.length}`;
      this.carouselTitle.textContent = sum.title;
      this.carouselSub.textContent = sum.matchesHeld
        ? `✨ ${sum.progressText} · 지금 손에 든 책 자리예요!`
        : `${sum.progressText} · ${sum.subtitle}`;
      this.carouselDots.querySelectorAll('.dot').forEach((d, idx) => {
        d.classList.toggle('active', idx === snap.activeBookcase);
      });
    } else {
      const isFloor = snap.mode === 'floor';
      const isShelf = snap.mode === 'shelf';
      this.floorClickerRow.classList.toggle('hidden', !isFloor);
      this.shelfClickerRow.classList.toggle('hidden', !isShelf);

      if (isFloor) {
        this.ctxPrimaryBtn.textContent =
          snap.handStack.length > 0 ? `🗂️ 책장 넘겨 정리 (${snap.handStack.length}권)` : '🗂️ 책장 목록 보기';
        this.ctxSecondaryBtn.textContent = '📦 책 매입해서 쏟기';
        this.autoPickBtn.textContent = snap.unlockedTools.has(3) ? '✨ 3권 연속 줍기' : '✨ 가까운 책 줍기';
      } else if (isShelf) {
        const setId = snap.activeBookcase < 3 ? PANORAMA_SET_ORDER[snap.activeBookcase] : null;
        const done = setId ? snap.completedSets.has(setId) : false;
        this.ctxPrimaryBtn.textContent = done ? '🎬 완성 그림 감상' : '🧦 바닥 책 더 줍기';
        this.ctxSecondaryBtn.textContent =
          snap.activeBookcase === 3 ? '💰 정리한 책 판매' : '🗂️ 전체 책장 목록';
        this.quickPlaceBtn.textContent = snap.unlockedTools.has(5) ? '⚡ 일괄 꽂기' : '📖 오른손 책 꽂기';
      } else {
        // bloom
        this.ctxPrimaryBtn.textContent = '✨ 감상 마치기';
        this.ctxSecondaryBtn.textContent = '🧦 바닥으로 돌아가기';
      }
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= delta;
      if (this.toastTimer <= 0) this.toastEl.classList.add('hidden');
    }
  }

  private renderDrawer(snap: HudSnapshot): void {
    this.drawerBody.innerHTML = '';

    if (this.activeTab === 'tools') {
      const pct = Math.min(100, Math.round((snap.donationCount / snap.donationTarget) * 100));
      const canClaim = snap.donationCount >= snap.donationTarget;
      const ceilingCard = document.createElement('div');
      ceilingCard.className = 'card-row';
      ceilingCard.innerHTML = `
        <div style="flex:1">
          <h4>🏛️ 중복 책 기증 천장 (${snap.donationCount}/${snap.donationTarget})</h4>
          <p>중복본 ${snap.duplicateCount}권 보유 · 100% 시 미보유 책 1권 확정!</p>
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
        <button class="buy-btn" id="donate-action-btn">${canClaim ? '확정 책 받기!' : '중복 기증'}</button>
      `;
      const dBtn = ceilingCard.querySelector<HTMLButtonElement>('#donate-action-btn')!;
      dBtn.disabled = !canClaim && snap.duplicateCount <= 0;
      dBtn.addEventListener('click', () => {
        if (canClaim) this.cb.onClaimCeilingBook();
        else this.cb.onDonateDuplicates();
        if (this.lastSnapshot) this.renderDrawer(this.lastSnapshot);
      });
      this.drawerBody.appendChild(ceilingCard);

      for (const tool of COZY_TOOLS) {
        const owned = snap.unlockedTools.has(tool.tier);
        const row = document.createElement('div');
        row.className = 'card-row';
        row.innerHTML = `
          <div>
            <h4>Lv.${tool.tier} · ${tool.name}</h4>
            <p>${tool.description}</p>
          </div>
          <button class="buy-btn">${owned ? '해금됨' : `${tool.cost}원`}</button>
        `;
        const btn = row.querySelector<HTMLButtonElement>('.buy-btn')!;
        btn.disabled = owned || snap.coins < tool.cost;
        btn.addEventListener('click', () => {
          this.cb.onBuyTool(tool.tier);
          if (this.lastSnapshot) this.renderDrawer(this.lastSnapshot);
        });
        this.drawerBody.appendChild(row);
      }
    } else if (this.activeTab === 'mail') {
      const gpsCard = document.createElement('div');
      gpsCard.className = 'card-row';
      gpsCard.innerHTML = `
        <div>
          <h4>🏔️ 이 동네 지역 책 찾기 (설악산·항구·숲)</h4>
          <p>버튼 1회로 지역 한정 판본을 발견해 손에 담습니다.<br/>방문 기록: ${snap.regionalRoutes.length ? snap.regionalRoutes.join(', ') : '없음'}</p>
        </div>
        <button class="buy-btn">동네 탐색</button>
      `;
      gpsCard.querySelector<HTMLButtonElement>('.buy-btn')!.addEventListener('click', () => {
        this.cb.onDiscoverLocalBooks();
        this.setDrawerOpen(false);
      });
      this.drawerBody.appendChild(gpsCard);

      const barterCard = document.createElement('div');
      barterCard.className = 'card-row';
      barterCard.innerHTML = `
        <div>
          <h4>🥕 당근식 물물교환 (우표 ${snap.stamps}장)</h4>
          <p>내가 못 가는 지역 책을 중복본 1권과 물물거래!<br/>보유 중복본: ${snap.duplicateCount}권</p>
        </div>
        <button class="buy-btn">물물교환</button>
      `;
      const mBtn = barterCard.querySelector<HTMLButtonElement>('.buy-btn')!;
      mBtn.disabled = snap.stamps <= 0 || snap.duplicateCount <= 0;
      mBtn.addEventListener('click', () => {
        this.cb.onSendBarterTrade();
        this.setDrawerOpen(false);
      });
      this.drawerBody.appendChild(barterCard);
    } else {
      const header = document.createElement('div');
      header.className = 'card-row';
      header.innerHTML = `
        <div>
          <h4>📖 내 책방 컬렉션 (${snap.catalogCount}/${BASE_CATALOG_COUNT}권)</h4>
          <p>전권 책등 그림을 완성할수록 책방 수익 배율(×${snap.globalMultiplier.toFixed(2)}) 상승!</p>
        </div>
      `;
      this.drawerBody.appendChild(header);

      for (const setId of PANORAMA_SET_ORDER) {
        const set = PANORAMA_SETS[setId];
        const count = snap.shelfCounts[setId];
        const done = snap.completedSets.has(setId);
        const unified = snap.unifiedSets.has(setId);
        const row = document.createElement('div');
        row.className = 'card-row';
        row.innerHTML = `
          <div>
            <h4>${set.title} (${count}/${set.totalVolumes}권)</h4>
            <p>${unified ? '🌟 단일 판본 통일 완성!' : done ? '✨ 전권 책등 그림 연결 완성!' : set.subtitle}</p>
          </div>
          <button class="buy-btn">${done ? '그림 감상' : '수집중'}</button>
        `;
        const b = row.querySelector<HTMLButtonElement>('.buy-btn')!;
        b.disabled = !done;
        b.addEventListener('click', () => {
          this.setDrawerOpen(false);
          this.cb.onToggleBloomScan(setId);
        });
        this.drawerBody.appendChild(row);
      }
    }
  }

  private el<T extends HTMLElement = HTMLElement>(selector: string): T {
    const found = document.querySelector<T>(selector);
    if (!found) throw new Error(`Missing HUD element: ${selector}`);
    return found;
  }
}
