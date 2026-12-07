/**
 * 완성 연출 — 리빙 파노라마(책등 경계가 사라지고 풍경이 움직인다)와 파티클.
 * 파노라마는 판본별 캔버스를 다시 그려 만들고, 금빛 띠가 왼쪽에서 오른쪽으로 쓸며 드러난다.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { BOOKCASES, SETS, SET_ORDER, type SetId } from '../data/catalog';
import { ROW_Y, SPINE_Z, caseX, setSpan } from '../gen/layout';
import { paintPanorama } from '../gen/paint';
import { sparkleCanvas, toTexture } from '../gen/textures';
import type { Sim } from '../sim/sim';

interface Overlay {
  setId: SetId;
  caseIndex: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  mesh: THREE.Mesh;
  reveal: number;
  timer: number;
  edition: 0 | 1;
  frozenKey: string;
}

const MAX_PARTICLES = 360;

export class Fx {
  readonly group = new THREE.Group();
  private readonly overlays: Overlay[] = [];
  private readonly points: THREE.Points;
  private readonly pos = new Float32Array(MAX_PARTICLES * 3);
  private readonly vel = new Float32Array(MAX_PARTICLES * 3);
  private readonly col = new Float32Array(MAX_PARTICLES * 3);
  private readonly life = new Float32Array(MAX_PARTICLES);
  private readonly maxLife = new Float32Array(MAX_PARTICLES).fill(1);
  private cursor = 0;
  private emitTimer = 0;
  private readonly rng = new Rng(0xb100);
  private readonly tmpColor = new THREE.Color();

  constructor() {
    for (const setId of SET_ORDER) {
      const set = SETS[setId];
      const caseIndex = SET_ORDER.indexOf(setId);
      const span = setSpan(caseIndex);
      const canvas = document.createElement('canvas');
      canvas.width = set.totalVolumes * 144;
      canvas.height = Math.round((canvas.width * set.bookHeight) / span);
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      const texture = toTexture(canvas);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(span, set.bookHeight),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false, depthWrite: false }),
      );
      mesh.position.set(caseX(caseIndex), ROW_Y[BOOKCASES[caseIndex].row] + set.bookHeight / 2, SPINE_Z + 0.004);
      mesh.renderOrder = 5;
      mesh.visible = false;
      this.group.add(mesh);
      this.overlays.push({ setId, caseIndex, canvas, ctx, texture, mesh, reveal: 1, timer: 0, edition: 0, frozenKey: '' });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: toTexture(sparkleCanvas()),
        size: 0.07,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        toneMapped: false,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.pos.fill(-999);
    this.group.add(this.points);
  }

  /** 세트 완성 순간: 금빛 쓸기 + 반짝이 폭발 */
  bloom(setId: SetId, instant: boolean): void {
    const overlay = this.overlays.find((o) => o.setId === setId);
    if (!overlay) return;
    overlay.reveal = instant ? 1 : 0;
    overlay.timer = 0;
    overlay.frozenKey = '';
    if (instant) return;
    const set = SETS[setId];
    const span = setSpan(overlay.caseIndex);
    for (let i = 0; i < 150; i++) {
      this.spawn(
        overlay.mesh.position.x + (this.rng.next() - 0.5) * span,
        overlay.mesh.position.y + (this.rng.next() - 0.5) * set.bookHeight,
        SPINE_Z + 0.03,
        (this.rng.next() - 0.5) * 0.5,
        this.rng.range(0.05, 0.55),
        this.rng.range(0.1, 0.5),
        this.rng.chance(0.5) ? '#fff2c0' : set.editions[overlay.edition].accentHex,
        this.rng.range(1.0, 2.4),
      );
    }
  }

  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: string, life: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.tmpColor.set(color);
    this.col[i * 3] = this.tmpColor.r;
    this.col[i * 3 + 1] = this.tmpColor.g;
    this.col[i * 3 + 2] = this.tmpColor.b;
    this.life[i] = life;
    this.maxLife[i] = life;
  }

  /** 꽂는 순간의 작은 먼지 */
  puff(x: number, y: number, z: number): void {
    for (let i = 0; i < 10; i++) {
      this.spawn(x + (this.rng.next() - 0.5) * 0.1, y + this.rng.next() * 0.25, z, (this.rng.next() - 0.5) * 0.3, this.rng.range(0, 0.25), this.rng.range(0.05, 0.3), '#ffe6b0', this.rng.range(0.35, 0.7));
    }
  }

  private editionOf(sim: Sim, caseIndex: number): 0 | 1 {
    const setId = BOOKCASES[caseIndex].setId as SetId;
    // 판본이 섞여 있으면 더 많이 꽂힌 판본의 풍경을 보여 준다.
    let regional = 0;
    for (let v = 1; v <= SETS[setId].totalVolumes; v++) {
      const e = sim.shelfEntity(caseIndex, v);
      if (e >= 0 && sim.spec(e).editionIndex === 1) regional += 1;
    }
    return regional * 2 > SETS[setId].totalVolumes ? 1 : 0;
  }

  update(sim: Sim, dt: number, time: number, reducedMotion: boolean): void {
    const mode = sim.res.mode;
    for (const o of this.overlays) {
      const done = sim.isCompleted(o.setId);
      o.mesh.visible = done;
      if (!done) continue;
      const edition = this.editionOf(sim, o.caseIndex);
      const active = sim.res.activeCase === o.caseIndex && (mode === 'bloom' || mode === 'shelf');
      const revealing = o.reveal < 1;
      if (revealing) o.reveal = Math.min(1, o.reveal + dt / 1.5);
      o.timer -= dt;
      const editionChanged = edition !== o.edition;
      if (!(revealing || editionChanged || o.timer <= 0)) continue;
      const unified = sim.isUnified(o.setId);
      if (reducedMotion && !revealing) {
        // 모션 줄이기: 상태가 바뀔 때만 정지 화면을 한 번 그린다.
        const key = `${edition}:${unified}`;
        if (o.frozenKey !== key) {
          this.paint(o, edition, 0, unified);
          o.frozenKey = key;
        }
        o.timer = 0;
        continue;
      }
      o.frozenKey = '';
      o.timer = active ? 1 / 24 : 1 / 6;
      this.paint(o, edition, time, unified);
    }

    // 감상 중에는 판본의 계절이 책등 밖으로 흘러나온다 (낙엽 · 눈 · 반딧불이 · 별).
    if (mode === 'bloom' && !reducedMotion) {
      this.emitTimer -= dt;
      const o = this.overlays.find((item) => item.caseIndex === sim.res.activeCase);
      if (o && this.emitTimer <= 0) {
        this.emitTimer = 0.07;
        const set = SETS[o.setId];
        const span = setSpan(o.caseIndex);
        const accent = set.editions[o.edition].accentHex;
        const rising = o.setId !== 'seorak';
        this.spawn(
          o.mesh.position.x + (this.rng.next() - 0.5) * span,
          o.mesh.position.y + (rising ? -0.5 : 0.5) * set.bookHeight * this.rng.next(),
          SPINE_Z + 0.02,
          (this.rng.next() - 0.5) * 0.12,
          rising ? this.rng.range(0.04, 0.16) : -this.rng.range(0.1, 0.3),
          this.rng.range(0.05, 0.22),
          accent,
          this.rng.range(1.6, 3.0),
        );
      }
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -999;
        continue;
      }
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3] *= 1 - dt * 0.9;
      this.vel[i * 3 + 2] *= 1 - dt * 0.9;
      // 수명 끝에서 사그라든다 (가산 혼합이라 색을 줄이면 투명해진다).
      const fade = 1 - dt / Math.max(0.05, this.life[i] + dt);
      if (this.life[i] < this.maxLife[i] * 0.4) {
        this.col[i * 3] *= fade;
        this.col[i * 3 + 1] *= fade;
        this.col[i * 3 + 2] *= fade;
      }
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.points.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }

  private paint(o: Overlay, edition: 0 | 1, time: number, unified: boolean): void {
    o.edition = edition;
    const { ctx, canvas } = o;
    const w = canvas.width;
    const h = canvas.height;
    paintPanorama(ctx, w, h, o.setId, edition, time, true);
    if (unified) {
      // 한 판본으로 통일하면 금박 테두리가 생긴다.
      ctx.strokeStyle = 'rgba(255,224,140,0.9)';
      ctx.lineWidth = Math.max(3, h * 0.014);
      ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
    }
    if (o.reveal < 1) {
      const edge = o.reveal * (w + h * 0.3);
      ctx.clearRect(edge, 0, w - edge, h);
      const g = ctx.createLinearGradient(edge - h * 0.3, 0, edge, 0);
      g.addColorStop(0, 'rgba(255,236,170,0)');
      g.addColorStop(0.85, 'rgba(255,236,170,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,1)');
      ctx.fillStyle = g;
      ctx.fillRect(edge - h * 0.3, 0, h * 0.3, h);
    }
    o.texture.needsUpdate = true;
  }
}
