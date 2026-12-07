/**
 * 게임 조립 — Sim(규칙) · ECS(상태) · 렌더 계층 · HUD · 오디오를 한 루프로 묶는다.
 *
 *   입력 → sim.run(command) ─┐
 *   고정 틱(1/60) → sim.update ─┼→ sim.events → 오디오 · 카메라 · 파티클 · HUD
 *   렌더 프레임 → ECS 를 읽어 그리기만 한다 (규칙을 건드리지 않는다)
 */
import * as THREE from 'three';
import { ZONE_FLOOR } from './core/ecs';
import { CATALOG_TOTAL, SET_ORDER } from './data/catalog';
import { AudioSynth } from './gen/audio';
import { CASE_SPACING, FLOOR_X, FLOOR_Z, caseX, slotPose, type SlotPose } from './gen/layout';
import { BookBatch } from './render/bookBatch';
import { CameraRig } from './render/cameraRig';
import { Fx } from './render/fx';
import { Room } from './render/room';
import { Viewmodel } from './render/viewmodel';
import { Sim, type CommandName, type Mode, type SaveData } from './sim/sim';
import { Hud, type HudHost } from './ui/hud';

const STEP = 1 / 60;
const SAVE_KEY = 'bts-save-v4';
const MAX_DPR = 2;

export interface GameBoot {
  seed?: number;
  save?: SaveData | null;
  muted?: boolean;
  /** 저장된 진행을 무시하고 새로 시작 */
  fresh?: boolean;
  debug?: boolean;
}

export interface Diagnostics {
  frame: number;
  elapsed: number;
  score: number;
  targetScore: number;
  complete: boolean;
  mode: Mode;
  fps: number;
  frameMs: number;
  quality: number;
  entities: number;
  floorBooks: number;
  hash: string;
  player: { position: { x: number; y: number; z: number }; speed: number };
  renderer: { calls: number; triangles: number; geometries: number; textures: number };
  canvas: { clientWidth: number; clientHeight: number; width: number; height: number; dpr: number };
}

export class Game implements HudHost {
  readonly sim: Sim;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 9 / 16, 0.05, 40);
  readonly rig: CameraRig;
  readonly room: Room;
  readonly batch = new BookBatch();
  readonly fx = new Fx();
  readonly viewmodel = new Viewmodel();
  readonly audio = new AudioSynth();
  readonly hud: Hud;
  readonly diagnostics: Diagnostics;

  paused = false;
  reducedMotion: boolean;

  private readonly app: HTMLElement;
  private readonly sun: THREE.DirectionalLight;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly tmpV = new THREE.Vector3();
  private readonly tmpSlot: SlotPose = { x: 0, y: 0, z: 0, w: 0, h: 0, d: 0 };
  private readonly debugEl: HTMLElement | null = null;

  private last = 0;
  private acc = 0;
  private visualTime = 0;
  private frame = 0;
  private raf = 0;
  private prevMode: Mode;
  private saveTimer = 0;
  private savingEnabled = true;
  private disposed = false;

  // 프레임 방어 (자동 품질 조절)
  private readonly automated = Boolean(navigator.webdriver);
  private frameEma = 1 / 60;
  private quality = 0;
  private qualityTimer = 0;

  // HUD 가 가리는 영역 → 3D 구도를 남은 띠의 가운데로 옮긴다
  private insetTop = 0;
  private insetBottom = 0;
  private shift = 0;
  private usable = 1;
  private appliedShift = Number.NaN;
  private viewW = 0;
  private viewH = 0;

  // 포인터
  private pointerId = -1;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private dragging = false;

  constructor(private readonly canvas: HTMLCanvasElement, boot: GameBoot = {}) {
    this.app = canvas.parentElement as HTMLElement;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    // ---- 규칙 상태
    this.sim = new Sim(boot.seed ?? 42);
    let restored = false;
    if (boot.save) restored = this.sim.restore(boot.save);
    if (!restored && !boot.fresh && boot.seed === undefined) {
      const saved = this.readSave();
      if (saved) restored = this.sim.restore(saved);
      if (!restored && saved) this.sim.reset(42);
    }
    this.prevMode = this.sim.res.mode;

    // ---- 렌더러
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color('#2b2017');
    this.scene.fog = new THREE.Fog('#2b2017', 10, 22);

    // ---- 조명: 독서등 아래의 따뜻한 방
    this.scene.add(new THREE.HemisphereLight('#fff6e3', '#6d5038', 1.5));
    this.sun = new THREE.DirectionalLight('#ffecbf', 2.0);
    this.sun.position.set(FLOOR_X - 3.2, 6.2, 6.4);
    this.sun.target.position.set(FLOOR_X, 0.6, 1.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -7.5;
    sc.right = 7.5;
    sc.top = 6;
    sc.bottom = -6;
    sc.near = 0.5;
    sc.far = 22;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun, this.sun.target);
    for (let i = 0; i < 3; i++) {
      const lamp = new THREE.PointLight('#ffd49a', 5.5, 7, 2);
      lamp.position.set(caseX(i) + CASE_SPACING / 2, 2.5, 0.55);
      this.scene.add(lamp);
    }

    // ---- 장면
    this.room = new Room(this.sim.res.seed);
    this.rig = new CameraRig(this.camera);
    this.camera.add(this.viewmodel.group);
    this.scene.add(this.room.root, this.batch.group, this.fx.group, this.camera);
    for (const setId of this.sim.res.completed) this.fx.bloom(setId, true);

    // ---- HUD · 오디오
    this.hud = new Hud(this);
    if (boot.muted) {
      this.audio.setMuted(true);
      this.hud.setMuted(true);
    }
    if (boot.debug) {
      this.debugEl = document.createElement('pre');
      this.debugEl.id = 'debug';
      this.debugEl.style.cssText =
        'position:absolute;left:8px;bottom:120px;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;color:#d8ffd8;background:rgba(0,0,0,.6);border-radius:4px;pointer-events:none;z-index:5';
      this.app.append(this.debugEl);
    }

    this.diagnostics = {
      frame: 0,
      elapsed: 0,
      score: 0,
      targetScore: CATALOG_TOTAL,
      complete: false,
      mode: this.sim.res.mode,
      fps: 60,
      frameMs: 16.7,
      quality: 0,
      entities: 0,
      floorBooks: 0,
      hash: '',
      player: { position: { x: 0, y: 0, z: 0 }, speed: 0 },
      renderer: { calls: 0, triangles: 0, geometries: 0, textures: 0 },
      canvas: { clientWidth: 0, clientHeight: 0, width: 0, height: 0, dpr: 1 },
    };

    this.bindInput();
    this.resize();
    new ResizeObserver(() => this.resize()).observe(this.app);

    // 웹폰트가 도착하면 책 제목을 다시 굽는다.
    const fonts = document.fonts;
    if (fonts?.load) {
      void Promise.all([fonts.load('700 20px "Gowun Batang"', '책장 너머'), fonts.load('16px "Gowun Dodum"', '책장')])
        .then((loaded) => {
          if (this.disposed || loaded.every((list) => list.length === 0)) return;
          this.batch.rebuildAtlas();
          this.hud.clearThumbs();
        })
        .catch(() => undefined);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.save();
      else this.last = 0;
    });
    window.addEventListener('pagehide', () => this.save());

    this.hud.update(0);
    this.layoutView(0, true);
    this.snapView();
    this.raf = requestAnimationFrame((now) => this.loop(now));
  }

  // ------------------------------------------------------------------ HudHost

  command(name: CommandName, arg = 0): void {
    this.audio.unlock();
    this.sim.run(name, arg);
  }

  toggleMute(): boolean {
    this.audio.unlock();
    const muted = !this.audio.isMuted();
    this.audio.setMuted(muted);
    return muted;
  }

  resetGame(seed?: number): void {
    const next = seed ?? ((Math.imul(this.sim.res.seed, 1664525) + 1013904223) >>> 0);
    this.sim.reset(next);
    this.afterStateJump();
    this.save();
  }

  // ------------------------------------------------------------------ 상태 점프 (리셋·테스트 훅)

  /** 애니메이션 없이 현재 Sim 상태를 그대로 화면에 올린다. */
  snapView(): void {
    this.batch.snapNext();
    this.rig.snap(this.sim, this.batch.ghostX(this.sim));
    this.prevMode = this.sim.res.mode;
  }

  afterStateJump(): void {
    this.sim.events.length = 0;
    this.acc = 0;
    for (const setId of SET_ORDER) if (this.sim.isCompleted(setId)) this.fx.bloom(setId, true);
    this.rig.restartScan();
    this.hud.update(0);
    this.layoutView(0, true);
    this.snapView();
    this.renderFrame(0);
  }

  /** HUD 사이의 빈 띠를 재서 투영 중심과 손 높이를 맞춘다. */
  private layoutView(dt: number, instant: boolean): void {
    const rect = this.app.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    if (instant || this.frame % 4 === 0) {
      const ins = this.hud.insets(h, rect.top);
      this.insetTop = ins.top;
      this.insetBottom = ins.bottom;
    }
    const k = instant ? 1 : 1 - Math.exp(-dt * 9);
    this.shift += ((this.insetBottom - this.insetTop) / 2 - this.shift) * k;
    this.usable += (1 - (this.insetTop + this.insetBottom) / h - this.usable) * k;
    const s = Math.round(this.shift);
    if (s !== this.appliedShift || w !== this.viewW || h !== this.viewH) {
      this.appliedShift = s;
      this.viewW = w;
      this.viewH = h;
      this.camera.setViewOffset(w, h, 0, s, w, h);
    }
    this.rig.usable = THREE.MathUtils.clamp(this.usable, 0.3, 1);
    // 화면 맨 아래(-1)에서 하단 HUD 높이만큼 올린 선. 투영 중심 이동분을 되돌려 계산한다.
    this.batch.handBase = -1 + (2 * (this.insetBottom - s)) / h;
  }

  setSaving(enabled: boolean): void {
    this.savingEnabled = enabled;
  }

  /** 엔티티(책)의 화면 좌표 — 봇/E2E 가 실제 탭 위치를 찾는 데 쓴다. */
  screenOfBook(e: number): { x: number; y: number; visible: boolean } {
    const w = this.sim.world;
    this.tmpV.set(FLOOR_X + w.x[e], w.y[e] + this.sim.spec(e).width, FLOOR_Z + w.z[e]);
    return this.project(this.tmpV);
  }

  screenOfCase(index: number): { x: number; y: number; visible: boolean } {
    this.tmpV.set(caseX(index), 1.1, -1.05);
    return this.project(this.tmpV);
  }

  private project(v: THREE.Vector3): { x: number; y: number; visible: boolean } {
    const rect = this.canvas.getBoundingClientRect();
    v.project(this.camera);
    return {
      x: rect.left + ((v.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - v.y) / 2) * rect.height,
      visible: v.z > -1 && v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.98,
    };
  }

  // ------------------------------------------------------------------ 저장

  private readSave(): SaveData | null {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      return raw ? (JSON.parse(raw) as SaveData) : null;
    } catch {
      return null;
    }
  }

  save(): void {
    if (!this.savingEnabled || this.disposed) return;
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(this.sim.serialize()));
    } catch {
      // 저장소를 쓸 수 없는 환경(사생활 보호 창 등)에서는 조용히 넘어간다.
    }
  }

  snapshot(): { save: SaveData; muted: boolean } {
    return { save: this.sim.serialize(), muted: this.audio.isMuted() };
  }

  // ------------------------------------------------------------------ 입력

  private bindInput(): void {
    const c = this.canvas;
    c.addEventListener('pointerdown', (event) => {
      if (this.pointerId !== -1) return;
      this.audio.unlock();
      this.pointerId = event.pointerId;
      this.downX = this.lastX = event.clientX;
      this.downY = event.clientY;
      this.dragging = false;
      try {
        c.setPointerCapture(event.pointerId);
      } catch {
        // 합성 이벤트에서는 캡처가 실패할 수 있다.
      }
      c.style.cursor = 'grabbing';
    });
    c.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.pointerId) return;
      const dx = event.clientX - this.lastX;
      this.lastX = event.clientX;
      if (!this.dragging && Math.hypot(event.clientX - this.downX, event.clientY - this.downY) > 9) this.dragging = true;
      if (!this.dragging) return;
      const width = Math.max(1, c.clientWidth);
      const mode = this.sim.res.mode;
      if (mode === 'floor') this.sim.dragYaw((dx / width) * 2.2);
      else if (mode === 'carousel') this.sim.nudgeCarousel((-dx / width) * 1.7);
      else if (mode === 'shelf') this.sim.panShelf((-dx / width) * 0.9);
    });
    const end = (event: PointerEvent, cancelled: boolean): void => {
      if (event.pointerId !== this.pointerId) return;
      this.pointerId = -1;
      c.style.cursor = 'grab';
      if (this.sim.res.mode === 'carousel' && this.dragging) this.sim.snapCarousel();
      if (!this.dragging && !cancelled) this.tap(event.clientX, event.clientY);
      this.dragging = false;
    };
    c.addEventListener('pointerup', (event) => end(event, false));
    c.addEventListener('pointercancel', (event) => end(event, true));
    c.addEventListener('contextmenu', (event) => event.preventDefault());

    window.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const onControl = Boolean(target?.closest('button, input, textarea, select, a'));
      const key = event.key;
      if (key === 'Escape') {
        if (this.hud.drawerOpen) this.hud.closeDrawer();
        else if (this.sim.res.mode === 'bloom') this.command('primary');
        else if (this.sim.res.mode === 'shelf') this.command('carousel');
        else if (this.sim.res.mode === 'carousel') this.command('floor');
        return;
      }
      if (this.hud.drawerOpen) return;
      const confirm = key === ' ' || key === 'Enter';
      if (confirm && onControl) return;
      const left = key === 'ArrowLeft' || key === 'a' || key === 'A';
      const right = key === 'ArrowRight' || key === 'd' || key === 'D';
      const up = key === 'ArrowUp' || key === 'w' || key === 'W';
      const down = key === 'ArrowDown' || key === 's' || key === 'S';
      const mode = this.sim.res.mode;
      let handled = true;
      if (key === 'q' || key === 'Q') this.command('cycle');
      else if (key === 'm' || key === 'M') this.hud.setMuted(this.toggleMute());
      else if (mode === 'floor') {
        if (left) this.command('turn', 1);
        else if (right) this.command('turn', -1);
        else if (key === ' ') this.command('autoPick');
        else if (key === 'Enter' || up) this.command('carousel');
        else handled = false;
      } else if (mode === 'carousel') {
        if (left) this.command('carouselStep', -1);
        else if (right) this.command('carouselStep', 1);
        else if (confirm || up) this.command('enter', -1);
        else if (down) this.command('floor');
        else handled = false;
      } else if (mode === 'shelf') {
        if (left) this.command('adjacent', -1);
        else if (right) this.command('adjacent', 1);
        else if (up) this.command('ladder', 1);
        else if (down) this.command('ladder', -1);
        else if (confirm) this.command('place');
        else handled = false;
      } else if (confirm) this.command('primary');
      else handled = false;
      if (handled) event.preventDefault();
    });
  }

  private tap(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const mode = this.sim.res.mode;
    if (mode === 'floor') {
      const e = this.batch.pickFloor(this.sim, this.raycaster.ray);
      if (e >= 0) this.command('pick', e);
    } else if (mode === 'carousel') {
      const hit = this.raycaster.intersectObjects(this.room.caseHitboxes, false)[0];
      if (hit) this.command('enter', hit.object.userData.caseIndex as number);
    } else if (mode === 'shelf') {
      if (this.sim.res.hand.length > 0) this.command('tapPlace');
    }
  }

  // ------------------------------------------------------------------ 루프

  private resize(): void {
    const w = Math.max(1, this.app.clientWidth);
    const h = Math.max(1, this.app.clientHeight);
    const cap = this.quality >= 2 ? 1 : this.quality === 1 ? 1.5 : MAX_DPR;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop(now: number): void {
    if (this.disposed) return;
    this.raf = requestAnimationFrame((t) => this.loop(t));
    const raw = this.last === 0 ? STEP : (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(0.1, Math.max(0, raw));

    if (!this.paused) {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= STEP && steps < 8) {
        this.sim.update(STEP);
        this.acc -= STEP;
        steps += 1;
      }
      if (steps === 8) this.acc = 0;
      this.saveTimer += dt;
      if (this.saveTimer >= 5) {
        this.saveTimer = 0;
        this.save();
      }
      this.govern(raw);
    }
    this.renderFrame(this.paused ? 0 : dt);
    if (this.frame === 2) this.app.classList.add('ready');
  }

  /** 프레임이 무거우면 해상도 → 그림자 순으로 낮춘다. */
  private govern(raw: number): void {
    this.frameEma += (Math.min(0.2, raw) - this.frameEma) * 0.05;
    if (this.automated || this.frame < 120) return;
    this.qualityTimer += raw;
    if (this.qualityTimer < 2.5) return;
    this.qualityTimer = 0;
    if (this.frameEma > 1 / 42 && this.quality < 3) {
      this.quality += 1;
      if (this.quality === 3) {
        this.sun.castShadow = false;
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.resize();
    }
  }

  private drainEvents(): void {
    const events = this.sim.events;
    if (events.length === 0) return;
    let reward = 0;
    for (const ev of events) {
      switch (ev.type) {
        case 'toast':
          this.hud.toast(ev.text, ev.seconds);
          break;
        case 'sfx':
          this.audio.play(ev.name, ev.n, ev.flag);
          break;
        case 'placed': {
          this.batch.nudgeNeighbors(this.sim, ev.caseIndex, ev.slot);
          const pose = slotPose(this.sim, ev.caseIndex, ev.slot, this.sim.world.design[ev.e], this.tmpSlot);
          this.fx.puff(pose.x, pose.y + pose.h * 0.5, pose.z + pose.d * 0.5 + 0.02);
          break;
        }
        case 'bloom':
          this.fx.bloom(ev.setId, this.reducedMotion);
          break;
        case 'reward':
          reward += ev.amount;
          break;
        case 'punch':
          if (!this.reducedMotion) this.rig.punch(ev.strength);
          break;
        case 'handPulse':
          this.batch.handPulse();
          break;
        case 'ladder':
          if (!this.reducedMotion) this.rig.ladderBounce(ev.dir);
          break;
      }
    }
    events.length = 0;
    if (reward > 0) this.hud.reward(reward);
  }

  renderFrame(dt: number): void {
    this.drainEvents();
    const mode = this.sim.res.mode;
    if (mode !== this.prevMode) {
      if (mode === 'bloom') this.rig.restartScan();
      this.prevMode = mode;
    }
    this.visualTime += dt;
    const t = this.visualTime;
    this.hud.update(dt);
    this.layoutView(dt, this.frame < 2);
    this.rig.update(dt, this.sim, this.batch.ghostX(this.sim), this.reducedMotion);
    this.batch.sync(this.sim, this.camera, dt, t, this.reducedMotion);
    this.viewmodel.update(dt, this.batch.anchors, this.rig.strafeSpeed, this.reducedMotion);
    this.room.update(dt, t, this.rig.yaw, this.sim.res.completed, this.reducedMotion);
    this.fx.update(this.sim, dt, t, this.reducedMotion);
    this.renderer.render(this.scene, this.camera);
    this.frame += 1;
    this.updateDiagnostics();
  }

  private updateDiagnostics(): void {
    const d = this.diagnostics;
    const r = this.sim.res;
    const info = this.renderer.info;
    d.frame = this.frame;
    d.elapsed = r.time;
    d.score = r.catalog.length;
    d.complete = r.completed.length === SET_ORDER.length;
    d.mode = r.mode;
    d.frameMs = Math.round(this.frameEma * 10000) / 10;
    d.fps = Math.round(1 / Math.max(1e-4, this.frameEma));
    d.quality = this.quality;
    d.entities = this.sim.world.count;
    d.floorBooks = this.sim.world.countIn(ZONE_FLOOR);
    d.player.position.x = this.camera.position.x;
    d.player.position.y = this.camera.position.y;
    d.player.position.z = this.camera.position.z;
    d.player.speed = this.rig.strafeSpeed;
    d.renderer.calls = info.render.calls;
    d.renderer.triangles = info.render.triangles;
    d.renderer.geometries = info.memory.geometries;
    d.renderer.textures = info.memory.textures;
    d.canvas.clientWidth = this.canvas.clientWidth;
    d.canvas.clientHeight = this.canvas.clientHeight;
    d.canvas.width = this.canvas.width;
    d.canvas.height = this.canvas.height;
    d.canvas.dpr = this.renderer.getPixelRatio();
    if (this.debugEl && this.frame % 20 === 0) {
      this.debugEl.textContent = `${d.fps} fps · ${d.frameMs} ms · q${d.quality}\ncalls ${d.renderer.calls} · tris ${d.renderer.triangles}\nents ${d.entities} · floor ${d.floorBooks} · ${d.mode}`;
    }
  }

  setDebugVisible(visible: boolean): void {
    if (this.debugEl) this.debugEl.hidden = !visible;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.audio.dispose();
    this.batch.dispose();
    this.renderer.dispose();
  }
}
