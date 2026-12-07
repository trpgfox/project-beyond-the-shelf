import * as THREE from 'three';
import { Loop } from '../core/Loop';
import { createRenderer, resizeRenderer } from '../core/Renderer';
import {
  BASE_CATALOG,
  PANORAMA_SETS,
  PANORAMA_SET_ORDER,
  createBookSpecForSet,
  getBookCatalogKey,
  type BookSpec,
  type PanoramaSetId,
} from '../data/bookCatalog';
import { BookMesh } from '../entities/BookMesh';
import { SpineArtGenerator } from '../procedural/SpineArtGenerator';
import { AudioSystem } from '../systems/AudioSystem';
import { BOOKCASE_COUNT, CameraRig } from '../systems/CameraRig';
import { Hud, type BookcaseSummary, type HudSnapshot } from '../systems/Hud';
import { StudyRoomBuilder } from '../systems/StudyRoomBuilder';
import { COZY_TOOLS, ViewmodelRig, type CozyToolTier } from '../systems/ViewmodelRig';
import { createSeededRandom } from '../utils/random';

interface PlacedShelfBook {
  mesh: BookMesh;
  bookcaseIndex: number;
  setId: PanoramaSetId | null;
  volume: number;
}

const REGIONS = [
  { name: '설악산 중단 계곡', setId: 'seorak' as PanoramaSetId, editionIndex: 0 as const },
  { name: '설악산 겨울 능선', setId: 'seorak' as PanoramaSetId, editionIndex: 1 as const },
  { name: '부산 영도 항구', setId: 'post' as PanoramaSetId, editionIndex: 0 as const },
  { name: '평창 침엽수 숲', setId: 'post' as PanoramaSetId, editionIndex: 1 as const },
  { name: '비 오는 골목 서점', setId: 'cafe' as PanoramaSetId, editionIndex: 1 as const },
];

const FREE_DELIVERY_INTERVAL = 15; // seconds per free delivered book

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(70, 9 / 16, 0.05, 45);
  private readonly art = new SpineArtGenerator();
  private readonly audio = new AudioSystem();
  private readonly room: StudyRoomBuilder;
  private readonly cameraRig: CameraRig;
  private readonly viewmodel = new ViewmodelRig();
  private readonly hud: Hud;
  private readonly loop: Loop;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private rng = createSeededRandom(42);
  private uidCounter = 1;
  private frame = 0;
  private elapsed = 0;
  private pausedForScreenshot = false;
  private reducedMotion = false;
  private maxDpr = 2;

  // Bookshop Tycoon & Collection Economy
  private coins = 30;
  private stamps = 3;
  private duplicateCount = 1;
  private donationCount = 0;
  private readonly donationTarget = 5;
  private combo = 0;
  private passiveTimer = 0;
  private deliveryTimer = FREE_DELIVERY_INTERVAL;

  private readonly catalogKeys = new Set<string>();
  private readonly completedSets = new Set<PanoramaSetId>();
  private readonly unifiedSets = new Set<PanoramaSetId>();
  private readonly unlockedTools = new Set<CozyToolTier>([1]);
  private readonly regionalRoutes: string[] = [];
  private activeTool: CozyToolTier = 1;

  // Entities
  private readonly floorBooks: BookMesh[] = [];
  private readonly handStack: BookSpec[] = [];
  private readonly shelfBooks = new Map<string, PlacedShelfBook>(); // `${bookcaseIndex}:${volume}`

  // Pointer State
  private pointerDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private lastPointerX = 0;

  // Tutorial: 0=pick floor book, 1=open carousel, 2=enter cafe shelf, 3=place cafe4 -> instant bloom!, 4=free loop
  private tutorialStep = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = createRenderer(canvas);
    this.renderer.toneMappingExposure = 1.08;

    this.room = new StudyRoomBuilder(this.art);
    this.cameraRig = new CameraRig(this.camera);

    this.hud = new Hud({
      onToggleMute: () => {
        this.audio.unlock();
        this.audio.setMuted(!this.audio.isMuted());
      },
      onGoFloor: () => this.goToFloor(),
      onOpenCarousel: () => this.openCarousel(),
      onCarouselStep: (delta) => this.stepCarousel(delta),
      onCarouselEnter: () => this.enterFocusedBookcase(),
      onFloorTurn90: (dir) => this.turnFloor90(dir),
      onClickerAutoPick: () => this.clickerAutoPick(),
      onClickerQuickPlace: () => this.clickerQuickPlace(),
      onShelfLadderStep: (delta) => this.stepShelfLadder(delta),
      onShelfAdjacentBookcase: (delta) => this.stepShelfAdjacentBookcase(delta),
      onCycleHandStack: () => this.cycleHandStackOrder(),
      onPrimaryContext: () => this.handlePrimaryContext(),
      onSecondaryContext: () => this.handleSecondaryContext(),
      onBuyTool: (tier) => this.buyConvenienceUnlock(tier),
      onDonateDuplicates: () => this.donateDuplicates(),
      onClaimCeilingBook: () => this.claimDonationCeiling(),
      onDiscoverLocalBooks: () => this.discoverLocalBooks(),
      onSendBarterTrade: () => this.sendBarterTrade(),
      onToggleBloomScan: (setId) => this.startPanoramaPreview(setId),
    });

    this.setupLightingAndScene();
    this.resetToInitialState();
    resizeRenderer(this.renderer, this.camera, this.maxDpr);
    this.bindInputs();
    this.installTestHooks();

    this.loop = new Loop(
      (delta, elapsed) => this.update(delta, elapsed),
      () => this.render(),
    );
    this.publishDiagnostics();
  }

  public start(): void {
    this.loop.start();
  }

  public dispose(): void {
    this.loop.stop();
    this.unbindInputs();
    this.art.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    window.__THREE_GAME_DIAGNOSTICS__ = undefined;
    window.__THREE_GAME_TEST_HOOKS__ = undefined;
  }

  private setupLightingAndScene(): void {
    this.scene.background = new THREE.Color('#302318');
    this.scene.fog = new THREE.Fog('#302318', 8.5, 20);

    const hemi = new THREE.HemisphereLight('#fff6e3', '#6d5038', 1.55);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#ffecbf', 2.0);
    sun.position.set(2.5, 4.5, 2.0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    this.scene.add(sun);

    const floorLamp = new THREE.PointLight('#ffe0a6', 1.8, 9, 1.3);
    floorLamp.position.set(0, 2.8, 5.2);
    this.scene.add(floorLamp);

    const galleryLamp1 = new THREE.PointLight('#ffe2ac', 1.6, 9, 1.3);
    galleryLamp1.position.set(1.5, 2.4, -0.4);
    this.scene.add(galleryLamp1);

    const galleryLamp2 = new THREE.PointLight('#ffe2ac', 1.6, 9, 1.3);
    galleryLamp2.position.set(6.5, 2.4, -0.4);
    this.scene.add(galleryLamp2);

    this.scene.add(this.room.root);
    this.camera.add(this.viewmodel.group);
    this.scene.add(this.camera);
  }

  private clearAllDynamicBooks(): void {
    for (const b of this.floorBooks) this.scene.remove(b.group);
    this.floorBooks.length = 0;
    this.handStack.length = 0;

    for (const placed of this.shelfBooks.values()) {
      this.scene.remove(placed.mesh.group);
    }
    this.shelfBooks.clear();

    for (const setId of PANORAMA_SET_ORDER) {
      this.room.deactivateLivingOverlay(setId);
    }
  }

  private resetToInitialState(): void {
    this.clearAllDynamicBooks();
    this.coins = 30;
    this.stamps = 3;
    this.duplicateCount = 1;
    this.donationCount = 0;
    this.combo = 0;
    this.deliveryTimer = FREE_DELIVERY_INTERVAL;
    this.catalogKeys.clear();
    this.completedSets.clear();
    this.unifiedSets.clear();
    this.unlockedTools.clear();
    this.unlockedTools.add(1);
    this.activeTool = 1;
    this.viewmodel.setTier(1);
    this.regionalRoutes.length = 0;
    this.tutorialStep = 0;

    // Pre-populate Bookcase #0 (심야 다방) with 1~3 volumes so volume 4 connects the spine art right away!
    for (let v = 1; v <= 3; v++) {
      this.placeBookOnShelfDirect(0, createBookSpecForSet('cafe', v, v === 2 ? 1 : 0), true);
    }
    this.placeBookOnShelfDirect(1, createBookSpecForSet('post', 1, 0), true);
    this.placeBookOnShelfDirect(1, createBookSpecForSet('post', 2, 0), true);
    this.placeBookOnShelfDirect(3, BASE_CATALOG[18], true);
    this.placeBookOnShelfDirect(3, BASE_CATALOG[21], true);

    // Scatter 36 colorful books 360° around slippers
    this.spawnFloorBooks(36, true);

    this.viewmodel.syncHandStack(this.handStack, this.art);
    this.cameraRig.targetFloorYaw = 0;
    this.cameraRig.selectBookcase(0, false);
    this.cameraRig.setMode('floor', true);
    this.viewmodel.setMode('floor');
    this.hud.setDrawerOpen(false);
  }

  private nextUid(): string {
    this.uidCounter += 1;
    return `book-${this.uidCounter}`;
  }

  private getGlobalMultiplier(): number {
    let mult = 1 + this.catalogKeys.size * 0.02;
    for (const setId of this.completedSets) {
      const set = PANORAMA_SETS[setId];
      mult *= this.unifiedSets.has(setId) ? set.unifiedMultiplier : set.baseMultiplier;
    }
    return mult;
  }

  private spawnFloorBooks(count: number, includeTutorialHero = false): void {
    const centerZ = 5.2;
    const specs: BookSpec[] = [];

    if (includeTutorialHero) {
      specs.push(createBookSpecForSet('cafe', 4, 0));
      specs.push(createBookSpecForSet('seorak', 1, 0));
      specs.push(createBookSpecForSet('post', 3, 0));
    }
    while (specs.length < count) {
      specs.push(this.rollNextBookSpec());
    }

    specs.forEach((spec, idx) => {
      const isNew = Boolean(spec.setId) && !this.catalogKeys.has(getBookCatalogKey(spec));
      const mesh = new BookMesh(this.nextUid(), spec, this.art, isNew, true);

      let x = 0;
      let z = centerZ;
      let y = 0.006;
      if (includeTutorialHero && idx === 0) {
        x = -0.04;
        z = centerZ - 0.86;
      } else if (includeTutorialHero && idx === 1) {
        x = 0.34;
        z = centerZ - 0.94;
      } else if (includeTutorialHero && idx === 2) {
        x = -0.44;
        z = centerZ - 0.92;
      } else {
        const angle = ((idx * 2.39996) + this.rng() * 0.35) % (Math.PI * 2);
        const radius = 0.68 + ((idx % 5) / 4) * 1.05 + this.rng() * 0.22;
        x = Math.sin(angle) * radius;
        z = centerZ - Math.cos(angle) * radius;
        if (idx % 6 === 0) y = 0.048;
      }

      mesh.setBaseTransform(new THREE.Vector3(x, y, z), (this.rng() - 0.5) * Math.PI * 2);
      this.floorBooks.push(mesh);
      this.scene.add(mesh.group);
    });
  }

  private rollNextBookSpec(): BookSpec {
    const missing: BookSpec[] = [];
    for (const setId of PANORAMA_SET_ORDER) {
      const set = PANORAMA_SETS[setId];
      const bcIdx = PANORAMA_SET_ORDER.indexOf(setId);
      const missingVols: number[] = [];
      for (let v = 1; v <= set.totalVolumes; v++) {
        if (!this.shelfBooks.has(`${bcIdx}:${v}`)) missingVols.push(v);
      }
      if (missingVols.length > 0) {
        const weight = missingVols.length === 1 ? 3 : 1;
        for (let w = 0; w < weight; w++) {
          const vol = missingVols[Math.floor(this.rng() * missingVols.length)];
          const ed: 0 | 1 = this.regionalRoutes.length > 0 && this.rng() < 0.45 ? 1 : 0;
          missing.push(createBookSpecForSet(setId, vol, ed));
        }
      }
    }

    if (missing.length > 0 && this.rng() < 0.48) {
      return missing[Math.floor(this.rng() * missing.length)];
    }

    const standalones = BASE_CATALOG.filter((b) => !b.setId);
    return standalones[Math.floor(this.rng() * standalones.length)];
  }

  // ==================== Clicker-Friendly Camera & 1-Tap Controls ====================

  private turnFloor90(dir: -1 | 1): void {
    this.audio.unlock();
    this.cameraRig.snapFloorYaw90(dir);
    this.audio.playLadderStep();
  }

  /**
   * Clicker-mode 1-tap floor pickup: grabs the nearest book in front of the current facing angle
   * (prioritizing unowned panorama books in view) without requiring drag/aiming!
   */
  private clickerAutoPick(): void {
    this.audio.unlock();
    if (this.floorBooks.length === 0) {
      this.spawnFloorBooks(14, false);
      this.hud.showToast('📦 새 책 14권이 바닥에 도착했어요!');
      return;
    }

    const picksPerTap = this.unlockedTools.has(3) ? 3 : 1;
    let pickedCount = 0;

    for (let i = 0; i < picksPerTap; i++) {
      if (this.floorBooks.length === 0) break;
      const cap = this.viewmodel.getMaxStackCapacity();
      if (this.handStack.length >= cap) {
        if (pickedCount === 0) {
          this.audio.playReject();
          this.hud.showToast(`손에 가득 찼어요(${cap}권)! [책장 넘겨 정리]를 눌러보세요.`);
        }
        break;
      }

      // Compute forward vector on XZ from floorYaw
      const fwdX = -Math.sin(this.cameraRig.floorYaw);
      const fwdZ = -Math.cos(this.cameraRig.floorYaw);

      let best: BookMesh | null = null;
      let bestScore = -Infinity;

      for (const book of this.floorBooks) {
        const dx = book.basePosition.x;
        const dz = book.basePosition.z - 5.2;
        const dist = Math.hypot(dx, dz) + 0.01;
        const dot = (dx * fwdX + dz * fwdZ) / dist;
        const isHero = book.spec.setId === 'cafe' && book.spec.volume === 4 && this.tutorialStep === 0;
        const isNewSet = Boolean(book.spec.setId) && !this.catalogKeys.has(getBookCatalogKey(book.spec));
        const score = (isHero ? 10 : 0) + (isNewSet ? 1.8 : 0) + dot * 2.2 - dist * 0.45;
        if (score > bestScore) {
          bestScore = score;
          best = book;
        }
      }

      if (best && this.pickUpFloorBook(best)) {
        pickedCount += 1;
      } else {
        break;
      }
    }
  }

  private clickerQuickPlace(): void {
    this.audio.unlock();
    if (this.handStack.length === 0) {
      this.goToFloor();
      return;
    }

    // Tier 5 convenience: 1-tap batch place all books matching current bookcase!
    if (this.unlockedTools.has(5)) {
      const bcIdx = this.cameraRig.activeBookcase;
      const bcMeta = this.room.bookcases[bcIdx];
      let placed = 0;
      for (let i = this.handStack.length - 1; i >= 0; i--) {
        const spec = this.handStack[i];
        const matches = bcMeta.setId ? spec.setId === bcMeta.setId : !spec.setId;
        if (matches) {
          this.handStack.splice(i, 1);
          this.placeBookOnShelfDirect(bcIdx, spec, false);
          placed += 1;
        }
      }
      this.viewmodel.syncHandStack(this.handStack, this.art);
      if (placed > 0) {
        this.hud.showToast(`⚡ 원탭 일괄 정리! ${placed}권을 한 번에 꽂았습니다!`);
        return;
      }
    }

    this.placeHeldBookIntoActiveBookcase();
  }

  private stepShelfLadder(delta: number): void {
    this.audio.unlock();
    const moved = this.cameraRig.setShelfRow(this.cameraRig.shelfRow + delta, true);
    if (moved) {
      this.audio.playLadderStep();
      const labels = ['하단 선반', '중앙 선반', '상단 선반'];
      this.hud.showToast(`🪜 사다리 이동 · ${labels[this.cameraRig.shelfRow]}`);
    }
  }

  private stepShelfAdjacentBookcase(delta: number): void {
    this.audio.unlock();
    const next = THREE.MathUtils.clamp(this.cameraRig.activeBookcase + delta, 0, BOOKCASE_COUNT - 1);
    if (next !== this.cameraRig.activeBookcase) {
      this.cameraRig.selectBookcase(next, true);
      this.audio.playPivot();
      this.hud.showToast(`${this.room.bookcases[next].title}`);
    }
  }

  private pickUpFloorBook(book: BookMesh): boolean {
    const cap = this.viewmodel.getMaxStackCapacity();
    if (this.handStack.length >= cap) {
      this.audio.playReject();
      this.hud.showToast(`왼손 스택이 가득 찼어요(${cap}권)! [책장목록]으로 이동하세요.`);
      return false;
    }

    const idx = this.floorBooks.indexOf(book);
    if (idx >= 0) {
      this.floorBooks.splice(idx, 1);
      this.scene.remove(book.group);
    }

    this.handStack.push(book.spec);
    this.viewmodel.syncHandStack(this.handStack, this.art);
    this.viewmodel.triggerScoopPulse();
    this.audio.playPickup();

    if (this.tutorialStep === 0) {
      this.tutorialStep = 1;
      this.hud.showToast(`📚 [${book.spec.title}] 집었어요! [책장목록]에서 책장을 넘겨보세요!`);
    } else {
      this.hud.showToast(`📚 [${book.spec.title}] (${this.handStack.length}/${cap}권)`);
    }
    return true;
  }

  private goToFloor(): void {
    this.audio.unlock();
    this.audio.playPivot();
    this.cameraRig.setMode('floor', false);
    this.viewmodel.setMode('floor');
    if (this.floorBooks.length < 8) {
      this.spawnFloorBooks(14, false);
    }
  }

  private openCarousel(): void {
    this.audio.unlock();
    this.audio.playPivot();
    const top = this.handStack[this.handStack.length - 1];
    if (top) {
      const targetBc = top.setId ? PANORAMA_SET_ORDER.indexOf(top.setId) : 3;
      this.cameraRig.selectBookcase(targetBc, false);
    }
    this.cameraRig.setMode('carousel', false);
    this.viewmodel.setMode('carousel');
    if (this.tutorialStep === 1) this.tutorialStep = 2;
  }

  private stepCarousel(delta: number): void {
    this.audio.unlock();
    const next = THREE.MathUtils.clamp(this.cameraRig.activeBookcase + delta, 0, BOOKCASE_COUNT - 1);
    if (next !== this.cameraRig.activeBookcase) {
      this.cameraRig.selectBookcase(next, false);
      this.audio.playLadderStep();
    }
  }

  private enterFocusedBookcase(explicitIndex?: number): void {
    this.audio.unlock();
    const idx = explicitIndex ?? this.cameraRig.snapCarouselToNearest();
    this.cameraRig.selectBookcase(idx, true);
    this.viewmodel.setMode('shelf');
    this.audio.playPivot();
    if (this.tutorialStep === 2) this.tutorialStep = 3;
  }

  private cycleHandStackOrder(): void {
    if (this.handStack.length <= 1) return;
    this.audio.unlock();
    const top = this.handStack.pop()!;
    this.handStack.unshift(top);
    this.viewmodel.syncHandStack(this.handStack, this.art);
    this.viewmodel.triggerScoopPulse();
    this.audio.playRiffle(this.handStack.length, false);
    const nextTop = this.handStack[this.handStack.length - 1];
    this.hud.showToast(`오른손 교체: [${nextTop.title}]`);
  }

  private placeHeldBookIntoActiveBookcase(): boolean {
    const held = this.handStack[this.handStack.length - 1];
    if (!held) {
      this.hud.showToast('손에 든 책이 없어요. [바닥 줍기]로 책을 주워오세요!');
      return false;
    }

    const bcIdx = this.cameraRig.activeBookcase;
    const bcMeta = this.room.bookcases[bcIdx];

    if (bcMeta.setId) {
      if (held.setId !== bcMeta.setId) {
        this.audio.playReject();
        const rightIdx = held.setId ? PANORAMA_SET_ORDER.indexOf(held.setId) : 3;
        this.hud.showToast(`이 책은 [${this.room.bookcases[rightIdx].title}] 책이에요! [◀/▶ 책장]으로 넘겨보세요.`);
        return false;
      }

      this.handStack.pop();
      this.viewmodel.syncHandStack(this.handStack, this.art);
      this.placeBookOnShelfDirect(bcIdx, held, false);
      return true;
    }

    // Bookcase #3: Color & Size sorting bookcase!
    this.handStack.pop();
    this.viewmodel.syncHandStack(this.handStack, this.art);
    this.placeBookOnColorSizeBookcase(held);
    return true;
  }

  /** Color & Size Sorting Bonus (Dotori's core sorting satisfaction!) */
  private placeBookOnColorSizeBookcase(spec: BookSpec): void {
    let freeSlot = -1;
    for (let s = 0; s < 12; s++) {
      if (!this.shelfBooks.has(`3:${s}`)) {
        freeSlot = s;
        break;
      }
    }
    if (freeSlot < 0) {
      this.sellColorBookcase();
      freeSlot = 0;
    }

    const anchor = this.room.shelfAnchors.find((a) => a.bookcaseIndex === 3 && a.volume === freeSlot);
    if (!anchor) return;

    // Check left neighbor for Color match or Height ascending/descending order!
    const prevBook = freeSlot > 0 ? this.shelfBooks.get(`3:${freeSlot - 1}`)?.mesh.spec : null;
    let sortBonusMult = 1;
    const tags: string[] = [];
    if (prevBook) {
      if (prevBook.colorGroup === spec.colorGroup) {
        sortBonusMult += 0.5;
        tags.push('🎨 색상 맞춤!');
      }
      if (Math.abs(prevBook.height - spec.height) <= 0.03) {
        sortBonusMult += 0.4;
        tags.push('📏 크기 맞춤!');
      }
    }

    const mesh = new BookMesh(this.nextUid(), spec, this.art, false, false);
    mesh.setBaseTransform(anchor.position, 0);
    mesh.triggerSlideIn();
    this.scene.add(mesh.group);
    this.shelfBooks.set(`3:${freeSlot}`, { mesh, bookcaseIndex: 3, setId: null, volume: freeSlot });
    this.catalogKeys.add(getBookCatalogKey(spec));

    this.combo += 1;
    const reward = Math.round(
      (16 + this.combo * 2) * sortBonusMult * this.getGlobalMultiplier() * (this.unlockedTools.has(2) ? 1.4 : 1),
    );
    this.coins += reward;
    this.audio.playSlideAndTak(this.combo, tags.length > 0);
    this.cameraRig.addImpactPunch(0.26);
    this.viewmodel.triggerPlaceRecoil();
    const tagText = tags.length > 0 ? ` ${tags.join(' ')}` : '';
    this.hud.showToast(`✨ [${spec.title}] 정리${tagText} +${reward}원`);
  }

  private sellColorBookcase(): void {
    let count = 0;
    for (let s = 0; s < 12; s++) {
      const key = `3:${s}`;
      const placed = this.shelfBooks.get(key);
      if (placed) {
        this.scene.remove(placed.mesh.group);
        this.shelfBooks.delete(key);
        count += 1;
      }
    }
    if (count === 0) {
      this.hud.showToast('④ 색·크기 책장에 판매할 책이 없어요.');
      return;
    }
    const reward = Math.round(count * 20 * this.getGlobalMultiplier());
    this.coins += reward;
    this.duplicateCount += count;
    this.audio.playBell();
    this.hud.showToast(`💰 책방 판매 완료 (${count}권)! +${reward}원 · 중복본 +${count}`);
  }

  private placeBookOnShelfDirect(bookcaseIndex: number, spec: BookSpec, silent = false): boolean {
    if (bookcaseIndex === 3) {
      if (!silent) {
        this.placeBookOnColorSizeBookcase(spec);
        return true;
      }
      let freeSlot = 0;
      while (this.shelfBooks.has(`3:${freeSlot}`) && freeSlot < 12) freeSlot += 1;
      const anchor = this.room.shelfAnchors.find((a) => a.bookcaseIndex === 3 && a.volume === freeSlot);
      if (!anchor) return false;
      const mesh = new BookMesh(this.nextUid(), spec, this.art, false, false);
      mesh.setBaseTransform(anchor.position, 0);
      this.scene.add(mesh.group);
      this.shelfBooks.set(`3:${freeSlot}`, { mesh, bookcaseIndex: 3, setId: null, volume: freeSlot });
      this.catalogKeys.add(getBookCatalogKey(spec));
      return true;
    }

    if (!spec.setId) return false;
    const anchor = this.room.shelfAnchors.find(
      (a) => a.bookcaseIndex === bookcaseIndex && a.volume === spec.volume,
    );
    if (!anchor) return false;

    const key = `${bookcaseIndex}:${spec.volume}`;
    const existing = this.shelfBooks.get(key);
    let swapped = false;
    if (existing) {
      if (existing.mesh.spec.editionId === spec.editionId) {
        this.duplicateCount += 1;
        if (!silent) this.hud.showToast(`중복 판본은 물물교환·기증 보관함으로 이동했어요! (+1 중복)`);
        return false;
      }
      this.scene.remove(existing.mesh.group);
      this.duplicateCount += 1;
      swapped = true;
    }

    const mesh = new BookMesh(this.nextUid(), spec, this.art, false, false);
    mesh.setBaseTransform(anchor.position, 0);
    if (!silent) mesh.triggerSlideIn();
    this.scene.add(mesh.group);
    this.shelfBooks.set(key, { mesh, bookcaseIndex, setId: spec.setId, volume: spec.volume });
    this.catalogKeys.add(getBookCatalogKey(spec));

    if (!silent) {
      const left = this.shelfBooks.get(`${bookcaseIndex}:${spec.volume - 1}`);
      const right = this.shelfBooks.get(`${bookcaseIndex}:${spec.volume + 1}`);
      left?.mesh.setGapBreathing(0.06);
      right?.mesh.setGapBreathing(-0.06);
      setTimeout(() => {
        left?.mesh.setGapBreathing(0);
        right?.mesh.setGapBreathing(0);
      }, 150);

      this.combo += 1;
      this.audio.playSlideAndTak(this.combo, true);
      this.cameraRig.addImpactPunch(0.32);
      this.viewmodel.triggerPlaceRecoil();

      const bonus = Math.round(35 * this.getGlobalMultiplier());
      this.coins += bonus;
      this.checkInstantSetCompletion(bookcaseIndex, spec.setId, swapped);
    }

    return true;
  }

  /** Placing the last volume immediately connects the full spine panorama art! */
  private checkInstantSetCompletion(bookcaseIndex: number, setId: PanoramaSetId, wasSwap: boolean): void {
    const set = PANORAMA_SETS[setId];
    const editions = new Set<string>();
    for (let v = 1; v <= set.totalVolumes; v++) {
      const placed = this.shelfBooks.get(`${bookcaseIndex}:${v}`);
      if (!placed) return;
      editions.add(placed.mesh.spec.editionId);
    }

    const isUnified = editions.size === 1;
    const edId = [...editions][0];

    if (!this.completedSets.has(setId)) {
      this.triggerPanoramaBloomMoment(setId, edId, isUnified);
    } else if (isUnified && !this.unifiedSets.has(setId)) {
      this.triggerPanoramaBloomMoment(setId, edId, true);
    } else if (wasSwap) {
      this.hud.showToast(`🎀 [${set.title}] 판본 교체 완료!`);
    }
  }

  private triggerPanoramaBloomMoment(setId: PanoramaSetId, editionId: string, unified: boolean): void {
    const set = PANORAMA_SETS[setId];
    const bcIdx = PANORAMA_SET_ORDER.indexOf(setId);
    this.completedSets.add(setId);
    if (unified) this.unifiedSets.add(setId);
    if (this.tutorialStep < 4) this.tutorialStep = 4;

    this.room.activateLivingOverlay(setId, editionId, unified);
    const centerAnchor = this.room.shelfAnchors.find(
      (a) => a.bookcaseIndex === bcIdx && a.volume === Math.ceil(set.totalVolumes / 2),
    );
    if (centerAnchor) {
      const ed = set.editions.find((e) => e.id === editionId) ?? set.editions[0];
      this.room.triggerBloomParticles(
        new THREE.Vector3(centerAnchor.position.x, centerAnchor.position.y + set.bookHeight * 0.5, centerAnchor.position.z),
        ed.accentHex,
      );
    }

    const reward = Math.round((unified ? 220 : 120) * this.getGlobalMultiplier());
    this.coins += reward;
    this.stamps += 1;
    this.audio.playPanoramaBloom(unified);
    this.cameraRig.selectBookcase(bcIdx, false);
    this.cameraRig.setMode('bloom', false);
    this.viewmodel.setMode('bloom');
    this.hud.showToast(
      unified
        ? `🌟 [${set.title}] 단일 판본 그림 합체 완성! +${reward}원`
        : `🌅 [${set.title}] 전권 책등 그림이 이어졌습니다! +${reward}원`,
      4.0,
    );
  }

  private buyConvenienceUnlock(tier: CozyToolTier): void {
    this.audio.unlock();
    if (this.unlockedTools.has(tier)) return;
    const info = COZY_TOOLS[tier - 1];
    if (this.coins < info.cost) {
      this.audio.playReject();
      this.hud.showToast('책방 자금이 부족합니다!');
      return;
    }
    this.coins -= info.cost;
    this.unlockedTools.add(tier);
    this.activeTool = tier;
    this.viewmodel.setTier(tier);
    this.audio.playBell();
    this.hud.showToast(`🎉 편의성 해금: [${info.name}]!`);
  }

  private donateDuplicates(): void {
    this.audio.unlock();
    if (this.duplicateCount <= 0) return;
    const needed = Math.max(0, this.donationTarget - this.donationCount);
    const give = Math.min(this.duplicateCount, Math.max(1, needed));
    this.duplicateCount -= give;
    this.donationCount += give;
    this.audio.playSlideAndTak(this.donationCount, false);
    this.hud.showToast(`🏛️ 중복 책 ${give}권 기증 완료!`);
  }

  private claimDonationCeiling(): void {
    this.audio.unlock();
    if (this.donationCount < this.donationTarget) return;
    this.donationCount -= this.donationTarget;
    for (const setId of PANORAMA_SET_ORDER) {
      const set = PANORAMA_SETS[setId];
      const bcIdx = PANORAMA_SET_ORDER.indexOf(setId);
      for (let v = 1; v <= set.totalVolumes; v++) {
        if (!this.shelfBooks.has(`${bcIdx}:${v}`)) {
          const spec = createBookSpecForSet(setId, v, 0);
          this.handStack.push(spec);
          this.viewmodel.syncHandStack(this.handStack, this.art);
          this.audio.playPanoramaBloom(false);
          this.hud.showToast(`🎁 확정 수령! [${spec.title}] 손에 담았어요!`);
          return;
        }
      }
    }
  }

  private discoverLocalBooks(): void {
    this.audio.unlock();
    const region = REGIONS[Math.floor(this.rng() * REGIONS.length)];
    if (!this.regionalRoutes.includes(region.name)) this.regionalRoutes.push(region.name);
    const set = PANORAMA_SETS[region.setId];
    const bcIdx = PANORAMA_SET_ORDER.indexOf(region.setId);
    let pickVol = 1 + Math.floor(this.rng() * set.totalVolumes);
    for (let v = 1; v <= set.totalVolumes; v++) {
      const existing = this.shelfBooks.get(`${bcIdx}:${v}`);
      if (!existing || existing.mesh.spec.editionId !== set.editions[region.editionIndex].id) {
        pickVol = v;
        break;
      }
    }
    const spec = createBookSpecForSet(region.setId, pickVol, region.editionIndex);
    this.handStack.push(spec);
    this.viewmodel.syncHandStack(this.handStack, this.art);
    this.audio.playBell();
    this.hud.showToast(`🏔️ [${region.name}] 책 발견! [${spec.title}] 획득!`);
  }

  private sendBarterTrade(): void {
    this.audio.unlock();
    if (this.stamps <= 0 || this.duplicateCount <= 0) {
      this.audio.playReject();
      return;
    }
    this.stamps -= 1;
    this.duplicateCount -= 1;
    let rewardSpec: BookSpec | null = null;
    for (const setId of PANORAMA_SET_ORDER) {
      const set = PANORAMA_SETS[setId];
      const bcIdx = PANORAMA_SET_ORDER.indexOf(setId);
      for (let v = 1; v <= set.totalVolumes; v++) {
        if (!this.shelfBooks.has(`${bcIdx}:${v}`)) {
          rewardSpec = createBookSpecForSet(setId, v, 1);
          break;
        }
      }
      if (rewardSpec) break;
    }
    if (!rewardSpec) rewardSpec = createBookSpecForSet('seorak', 1, 1);
    this.handStack.push(rewardSpec);
    this.viewmodel.syncHandStack(this.handStack, this.art);
    this.audio.playPanoramaBloom(false);
    this.hud.showToast(`🥕 당근 물물교환 성사! [${rewardSpec.title}] 도착!`, 3.2);
  }

  private startPanoramaPreview(setId: PanoramaSetId): void {
    this.audio.unlock();
    const bcIdx = PANORAMA_SET_ORDER.indexOf(setId);
    this.cameraRig.selectBookcase(bcIdx, false);
    this.cameraRig.setMode('bloom', false);
    this.viewmodel.setMode('bloom');
    this.audio.playPanoramaBloom(this.unifiedSets.has(setId));
  }

  private handlePrimaryContext(): void {
    this.audio.unlock();
    if (this.cameraRig.mode === 'floor') {
      this.openCarousel();
    } else if (this.cameraRig.mode === 'bloom') {
      this.cameraRig.setMode('shelf', false);
      this.viewmodel.setMode('shelf');
    } else if (this.cameraRig.mode === 'shelf') {
      const bcIdx = this.cameraRig.activeBookcase;
      const setId = bcIdx < 3 ? PANORAMA_SET_ORDER[bcIdx] : null;
      if (setId && this.completedSets.has(setId)) {
        this.startPanoramaPreview(setId);
      } else {
        this.goToFloor();
      }
    }
  }

  private handleSecondaryContext(): void {
    this.audio.unlock();
    if (this.cameraRig.mode === 'floor') {
      this.audio.playTapeRip();
      this.spawnFloorBooks(12, false);
      this.hud.showToast('📦 중고책 12권을 매입해 바닥에 쏟았어요!');
    } else if (this.cameraRig.mode === 'bloom') {
      this.goToFloor();
    } else if (this.cameraRig.mode === 'shelf') {
      if (this.cameraRig.activeBookcase === 3) {
        this.sellColorBookcase();
      } else {
        this.openCarousel();
      }
    }
  }

  // ==================== Touch / Mouse / Keyboard Controls ====================

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.hud.isModalOpen()) return;
    this.audio.unlock();
    this.pointerDown = true;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.lastPointerX = e.clientX;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (this.hud.isModalOpen() || !this.pointerDown) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;

    if (this.cameraRig.mode === 'floor') {
      // Upgraded 2.3x responsive touch spin + momentum fling!
      this.cameraRig.rotateFloorYaw(-dx * 0.0155, true);
    } else if (this.cameraRig.mode === 'carousel') {
      this.cameraRig.nudgeCarousel(-dx * 0.0062);
    } else if (this.cameraRig.mode === 'shelf') {
      // Ladder horizontal X pan while holding & sliding
      this.cameraRig.panShelfX(-dx * 0.0018);
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    this.pointerDown = false;

    const totalDrag = Math.hypot(e.clientX - this.pointerStartX, e.clientY - this.pointerStartY);
    const isTap = totalDrag < 18;

    this.updatePointerNdc(e.clientX, e.clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.cameraRig.mode === 'floor' && isTap) {
      const hits = this.raycaster.intersectObjects(
        this.floorBooks.map((b) => b.hitboxMesh),
        false,
      );
      if (hits.length > 0) {
        const uid = hits[0].object.userData.uid as string;
        const found = this.floorBooks.find((b) => b.uid === uid);
        if (found) this.pickUpFloorBook(found);
      }
    } else if (this.cameraRig.mode === 'carousel') {
      if (isTap) {
        const hits = this.raycaster.intersectObjects(
          this.room.bookcases.map((bc) => bc.hitbox),
          false,
        );
        if (hits.length > 0) {
          const bcIdx = hits[0].object.userData.bookcaseIndex as number;
          this.enterFocusedBookcase(bcIdx);
        }
      } else {
        const prev = this.cameraRig.activeBookcase;
        const snapped = this.cameraRig.snapCarouselToNearest();
        if (snapped !== prev) this.audio.playLadderStep();
      }
    } else if (this.cameraRig.mode === 'shelf' && isTap) {
      if (this.handStack.length > 0) {
        this.placeHeldBookIntoActiveBookcase();
      }
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.cameraRig.mode === 'floor') {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.turnFloor90(1);
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.turnFloor90(-1);
      if (e.code === 'Space') {
        e.preventDefault();
        this.clickerAutoPick();
      }
    } else if (this.cameraRig.mode === 'carousel') {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.stepCarousel(-1);
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.stepCarousel(1);
      if (e.code === 'Enter' || e.code === 'Space') this.enterFocusedBookcase();
    } else if (this.cameraRig.mode === 'shelf') {
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.stepShelfAdjacentBookcase(-1);
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.stepShelfAdjacentBookcase(1);
      if (e.code === 'KeyW' || e.code === 'ArrowUp') this.stepShelfLadder(1);
      if (e.code === 'KeyS' || e.code === 'ArrowDown') this.stepShelfLadder(-1);
      if (e.code === 'Space') {
        e.preventDefault();
        this.clickerQuickPlace();
      }
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      if (this.cameraRig.mode === 'carousel') this.goToFloor();
      else this.openCarousel();
    }
  };

  private bindInputs(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
  }

  private unbindInputs(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
  }

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  // ==================== Main Loop ====================

  private update(delta: number, elapsed: number): void {
    this.frame += 1;
    if (this.pausedForScreenshot) {
      this.publishDiagnostics();
      return;
    }

    this.elapsed += delta;
    resizeRenderer(this.renderer, this.camera, this.maxDpr);

    // Periodic Free Book Delivery Timer (Dotori's F2P steady trickle!)
    this.deliveryTimer -= delta;
    if (this.deliveryTimer <= 0) {
      this.deliveryTimer = FREE_DELIVERY_INTERVAL;
      if (this.floorBooks.length < 48) {
        this.spawnFloorBooks(1, false);
        this.audio.playPickup();
        this.hud.showToast('📦 무료 정기 배송 책 1권이 바닥에 도착했어요!');
      }
    }

    // Passive bookshop visitor income from completed sets
    if (this.completedSets.size > 0) {
      this.passiveTimer += delta;
      if (this.passiveTimer >= 1.0) {
        this.passiveTimer -= 1.0;
        this.coins += Math.round(this.completedSets.size * 3 * this.getGlobalMultiplier());
      }
    }

    const animDelta = this.reducedMotion ? 0 : delta;
    const animElapsed = this.reducedMotion ? 0 : elapsed;

    this.cameraRig.update(delta, this.reducedMotion);
    this.viewmodel.update(delta, this.cameraRig.strafeSpeed, this.reducedMotion);
    this.room.update(
      animDelta,
      animElapsed,
      this.completedSets,
      this.cameraRig.floorYaw,
      this.cameraRig.mode === 'carousel',
      this.cameraRig.carouselIndexFloat,
      this.reducedMotion,
    );

    for (const b of this.floorBooks) b.update(delta, animElapsed, this.reducedMotion);
    for (const s of this.shelfBooks.values()) s.mesh.update(delta, animElapsed, this.reducedMotion);

    this.updateGhostSlot();
    this.hud.update(this.buildHudSnapshot(), delta);
    this.publishDiagnostics();
  }

  private render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private updateGhostSlot(): void {
    const held = this.handStack[this.handStack.length - 1];
    if (this.cameraRig.mode === 'shelf' && held?.setId) {
      const bcIdx = this.cameraRig.activeBookcase;
      const bcMeta = this.room.bookcases[bcIdx];
      if (bcMeta?.setId === held.setId) {
        const anchor = this.room.shelfAnchors.find(
          (a) => a.bookcaseIndex === bcIdx && a.volume === held.volume,
        );
        if (anchor) {
          this.room.ghostSlotMesh.visible = true;
          this.room.ghostSlotMesh.scale.set(anchor.width / 0.14, anchor.height / 0.31, anchor.depth / 0.22);
          this.room.ghostSlotMesh.position.set(
            anchor.position.x,
            anchor.position.y + anchor.height / 2,
            anchor.position.z,
          );
          return;
        }
      }
    }
    this.room.ghostSlotMesh.visible = false;
  }

  private buildHudSnapshot(): HudSnapshot {
    const shelfCounts: Record<PanoramaSetId, number> = { cafe: 0, post: 0, seorak: 0 };
    let colorCount = 0;
    for (const entry of this.shelfBooks.values()) {
      if (entry.setId) shelfCounts[entry.setId] += 1;
      else colorCount += 1;
    }

    const heldTop = this.handStack[this.handStack.length - 1];
    const bookcaseSummaries: BookcaseSummary[] = this.room.bookcases.map((bc) => {
      if (bc.setId) {
        const set = PANORAMA_SETS[bc.setId];
        const cur = shelfCounts[bc.setId];
        return {
          index: bc.index,
          title: bc.title,
          subtitle: bc.subtitle,
          progressText: `${cur} / ${set.totalVolumes}권${this.completedSets.has(bc.setId) ? ' · 그림 완성!' : ''}`,
          matchesHeld: heldTop?.setId === bc.setId,
        };
      }
      return {
        index: bc.index,
        title: '④ 색·크기 정리 책장',
        subtitle: '같은 색·키순 정렬 보너스 · 판매',
        progressText: `${colorCount} / 12칸 정리중`,
        matchesHeld: Boolean(heldTop && !heldTop.setId),
      };
    });

    let guideBadge = '책방 정리';
    let guideText = '터치 드래그나 [⟲/⟳]·[가까운 책 줍기] 클리커 버튼으로 편하게 정리하세요!';
    if (this.tutorialStep === 0) {
      guideBadge = 'STEP 1';
      guideText = '드래그로 둘러보거나 [⟲/⟳] · [✨ 가까운 책 줍기]를 눌러 책을 집어보세요!';
    } else if (this.tutorialStep === 1) {
      guideBadge = 'STEP 2';
      guideText = '[🗂️ 책장목록]을 눌러 폰 작업목록처럼 책장을 넘겨보세요!';
    } else if (this.tutorialStep === 2) {
      guideBadge = 'STEP 3';
      guideText = '책장을 스와이프(또는 ◀/▶)해 고르고 [📖 이 책장 정리하기]를 탭하세요!';
    } else if (this.tutorialStep === 3) {
      guideBadge = 'STEP 4';
      guideText = '[📖 오른손 책 꽂기](또는 책장 탭)로 마지막 4권을 꽂아 그림을 이어보세요!';
    }

    return {
      coins: this.coins,
      catalogCount: this.catalogKeys.size,
      deliverySecondsLeft: this.deliveryTimer,
      globalMultiplier: this.getGlobalMultiplier(),
      mode: this.cameraRig.mode,
      activeBookcase: this.cameraRig.activeBookcase,
      bookcaseSummaries,
      handStack: this.handStack,
      maxStack: this.viewmodel.getMaxStackCapacity(),
      activeTool: this.activeTool,
      unlockedTools: this.unlockedTools,
      donationCount: this.donationCount,
      donationTarget: this.donationTarget,
      stamps: this.stamps,
      duplicateCount: this.duplicateCount,
      regionalRoutes: this.regionalRoutes,
      completedSets: this.completedSets,
      unifiedSets: this.unifiedSets,
      shelfCounts,
      guideBadge,
      guideText,
      muted: this.audio.isMuted(),
    };
  }

  // ==================== Deterministic QA Test Hooks ====================

  private installTestHooks(): void {
    window.__THREE_GAME_TEST_HOOKS__ = {
      seed: (value: number) => {
        this.rng = createSeededRandom(value);
      },
      setState: (name: string) => {
        if (name === 'active-play' || name === 'floor') {
          this.resetToInitialState();
          this.cameraRig.setMode('floor', true);
          this.viewmodel.setMode('floor');
        } else if (name === 'carousel') {
          this.resetToInitialState();
          this.handStack.push(BASE_CATALOG[18], BASE_CATALOG[20], createBookSpecForSet('cafe', 4, 0));
          this.viewmodel.syncHandStack(this.handStack, this.art);
          this.cameraRig.selectBookcase(0, false);
          this.cameraRig.setMode('carousel', true);
          this.viewmodel.setMode('carousel');
          this.tutorialStep = 2;
        } else if (name === 'shelf') {
          this.resetToInitialState();
          this.handStack.push(
            BASE_CATALOG[18],
            BASE_CATALOG[21],
            BASE_CATALOG[23],
            createBookSpecForSet('seorak', 1, 0),
            createBookSpecForSet('cafe', 4, 0),
          );
          this.viewmodel.syncHandStack(this.handStack, this.art);
          this.cameraRig.selectBookcase(0, false);
          this.cameraRig.setMode('shelf', true);
          this.viewmodel.setMode('shelf');
          this.tutorialStep = 3;
        } else if (name === 'bloom') {
          this.resetToInitialState();
          for (let v = 1; v <= 4; v++) {
            this.placeBookOnShelfDirect(0, createBookSpecForSet('cafe', v, 0), true);
          }
          this.triggerPanoramaBloomMoment('cafe', 'record', true);
          this.room.activateLivingOverlay('cafe', 'record', true, true);
          this.cameraRig.setMode('bloom', true);
          this.viewmodel.setMode('bloom');
        } else if (name === 'complete') {
          this.resetToInitialState();
          for (const setId of PANORAMA_SET_ORDER) {
            const set = PANORAMA_SETS[setId];
            const bcIdx = PANORAMA_SET_ORDER.indexOf(setId);
            for (let v = 1; v <= set.totalVolumes; v++) {
              this.placeBookOnShelfDirect(bcIdx, createBookSpecForSet(setId, v, 0), true);
            }
            this.completedSets.add(setId);
            this.unifiedSets.add(setId);
            this.room.activateLivingOverlay(setId, set.editions[0].id, true, true);
          }
          this.tutorialStep = 4;
          this.cameraRig.selectBookcase(1, false);
          this.cameraRig.setMode('carousel', true);
          this.viewmodel.setMode('carousel');
        } else {
          throw new Error(`Unknown test state: ${name}`);
        }
        this.updateGhostSlot();
        this.hud.update(this.buildHudSnapshot(), 0.016);
        this.room.update(
          0.016,
          1.0,
          this.completedSets,
          this.cameraRig.floorYaw,
          this.cameraRig.mode === 'carousel',
          this.cameraRig.carouselIndexFloat,
          this.reducedMotion,
        );
        this.render();
        this.publishDiagnostics();
        return { state: name };
      },
      setPausedForScreenshot: (paused: boolean) => {
        this.pausedForScreenshot = paused;
      },
      setReducedMotion: (enabled: boolean) => {
        this.reducedMotion = enabled;
        this.render();
        this.publishDiagnostics();
      },
      hideDebugUi: (_hidden: boolean) => {},
    };
  }

  private publishDiagnostics(): void {
    const info = this.renderer.info;
    const pos = this.cameraRig.getPosition();
    window.__THREE_GAME_DIAGNOSTICS__ = {
      frame: this.frame,
      elapsed: this.elapsed,
      score: this.catalogKeys.size,
      targetScore: BASE_CATALOG.length,
      complete: this.completedSets.size >= PANORAMA_SET_ORDER.length,
      player: {
        position: { x: pos.x, y: pos.y, z: pos.z },
        speed: Math.abs(this.cameraRig.strafeSpeed),
      },
      renderer: {
        calls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
      },
      canvas: {
        clientWidth: this.canvas.clientWidth,
        clientHeight: this.canvas.clientHeight,
        width: this.canvas.width,
        height: this.canvas.height,
        dpr: Math.min(window.devicePixelRatio || 1, this.maxDpr),
      },
    };
  }
}
