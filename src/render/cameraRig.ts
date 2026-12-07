/**
 * 1인칭 카메라 리그.
 * - floor   : 발밑을 내려다보는 고정 피치, Yaw 360° 회전
 * - carousel: 책장을 앱 스위처처럼 넘겨 보는 Pitch 0° 뷰
 * - shelf   : Pitch 0° 고정, 사다리 X/Y 평면 이동 (수직선 왜곡 0)
 * - bloom   : 완성한 책등 풍경을 게걸음으로 훑는 감상 뷰
 * 거리는 화면 비율에서 역산하므로 세로 9:16 과 가로 데스크톱 모두 같은 구도가 나온다.
 */
import * as THREE from 'three';
import { BOOKCASES, SETS } from '../data/catalog';
import { CASE_FRONT_Z, CASE_SPACING, EYE_HEIGHT, FLOOR_X, FLOOR_Z, ROW_Y, SPINE_Z, caseX, setSpan } from '../gen/layout';
import type { Sim } from '../sim/sim';

const DEG = Math.PI / 180;

function fitDistance(fovDeg: number, aspect: number, width: number, height: number): number {
  const t = Math.tan((fovDeg * DEG) / 2);
  return Math.max(width / (2 * t * aspect), height / (2 * t));
}

export class CameraRig {
  readonly pos = new THREE.Vector3(FLOOR_X, EYE_HEIGHT, FLOOR_Z);
  pitch = -56 * DEG;
  yaw = 0;
  fov = 70;
  /** 좌우 이동 속도 (뷰모델 흔들림용) */
  strafeSpeed = 0;
  /** HUD 에 가려지지 않는 세로 비율 (0~1). 구도는 이 띠 안에 맞춘다. */
  usable = 1;

  private readonly target = new THREE.Vector3();
  private targetPitch = 0;
  private targetYaw = 0;
  private targetFov = 70;
  private carousel = 0;
  private autoPan = 0;
  private trauma = 0;
  private bounce = 0;
  private bounceVel = 0;
  private scanT = 0;

  constructor(private readonly camera: THREE.PerspectiveCamera) {
    this.camera.rotation.order = 'YXZ';
  }

  punch(strength: number): void {
    this.trauma = Math.min(1, this.trauma + strength);
  }

  ladderBounce(dir: number): void {
    this.bounceVel = dir * 0.24;
  }

  /** 연출 없이 목표 지점으로 즉시 이동 (초기화·스크린샷 훅). */
  snap(sim: Sim, ghostX: number | null): void {
    this.carousel = sim.res.carouselPos;
    this.computeTarget(sim, ghostX, true);
    this.pos.copy(this.target);
    this.pitch = this.targetPitch;
    this.yaw = this.targetYaw;
    this.fov = this.targetFov;
    this.trauma = 0;
    this.bounce = 0;
    this.bounceVel = 0;
    this.apply();
  }

  update(dt: number, sim: Sim, ghostX: number | null, reducedMotion: boolean): void {
    const prevX = this.pos.x;
    const mode = sim.res.mode;
    this.carousel += (sim.res.carouselPos - this.carousel) * (1 - Math.exp(-dt * 13));
    if (mode === 'bloom' && !reducedMotion) this.scanT += dt;
    this.computeTarget(sim, ghostX, false);

    const k = 1 - Math.exp(-dt * (mode === 'bloom' ? 5.5 : 11));
    this.pos.lerp(this.target, k);
    this.pitch += (this.targetPitch - this.pitch) * k;
    let diff = this.targetYaw - this.yaw;
    if (mode !== 'floor') {
      // 바닥 뷰가 아닐 때는 가장 짧은 쪽으로 돌아온다.
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    } else if (Math.abs(diff) > Math.PI * 1.5) {
      // 여러 바퀴 돈 뒤 바닥으로 돌아올 때 헛바퀴를 돌지 않게 한다.
      this.yaw += Math.round(diff / (Math.PI * 2)) * Math.PI * 2;
      diff = this.targetYaw - this.yaw;
    }
    this.yaw += diff * (mode === 'floor' ? 1 - Math.exp(-dt * 15) : k);

    this.bounceVel += (-185 * this.bounce - 18 * this.bounceVel) * dt;
    this.bounce += this.bounceVel * dt;
    this.fov += (this.targetFov - this.trauma * 1.6 - this.fov) * k;
    this.trauma = Math.max(0, this.trauma - dt * 3.8);

    this.strafeSpeed = dt > 1e-4 ? (this.pos.x - prevX) / dt : 0;
    this.apply();
  }

  private computeTarget(sim: Sim, ghostX: number | null, instant: boolean): void {
    const r = sim.res;
    const aspect = this.camera.aspect;
    const portrait = aspect < 1;
    if (r.mode === 'floor') {
      this.target.set(FLOOR_X, EYE_HEIGHT, FLOOR_Z);
      this.targetPitch = (portrait ? -56 : -50) * DEG;
      this.targetYaw = r.yaw;
      this.targetFov = portrait ? 70 : 58;
      return;
    }
    this.targetPitch = 0;
    this.targetYaw = 0;
    const meta = BOOKCASES[r.activeCase];
    if (r.mode === 'carousel') {
      this.targetFov = portrait ? 72 : 50;
      const d = fitDistance(this.targetFov, aspect, 2.0, 2.2 / Math.max(this.usable, 0.6));
      this.target.set((instant ? r.carouselPos : this.carousel) * CASE_SPACING, 1.12, CASE_FRONT_Z + d);
    } else if (r.mode === 'shelf') {
      this.targetFov = portrait ? 60 : 45;
      const d = fitDistance(this.targetFov, aspect, 0.98, 0.5 / Math.max(this.usable, 0.4));
      const wantPan = !meta.setId && ghostX !== null ? THREE.MathUtils.clamp(ghostX - caseX(r.activeCase), -0.42, 0.42) : 0;
      this.autoPan = instant ? wantPan : this.autoPan + (wantPan - this.autoPan) * 0.12;
      this.target.set(caseX(r.activeCase) + this.autoPan + r.panX, ROW_Y[r.shelfRow] + 0.13, SPINE_Z + d);
    } else {
      // bloom: 세로 화면에서는 책등 높이에 맞춰 다가가 좌우로 천천히 훑는다.
      this.targetFov = portrait ? 50 : 40;
      const span = setSpan(r.activeCase);
      const bookH = meta.setId ? SETS[meta.setId].bookHeight : 0.3;
      const t = Math.tan((this.targetFov * DEG) / 2);
      let d = (bookH * 2.3) / (2 * t);
      const visibleW = 2 * d * t * aspect;
      let scan = 0;
      if (visibleW >= span * 1.08) d = fitDistance(this.targetFov, aspect, span * 1.1, bookH * 1.5);
      else scan = (span - visibleW) / 2 + 0.03;
      this.target.set(
        caseX(r.activeCase) - Math.cos(this.scanT * 0.55) * scan,
        ROW_Y[meta.row] + bookH * 0.5,
        SPINE_Z + d,
      );
    }
  }

  private apply(): void {
    const bounceY = this.bounce * 0.12;
    this.camera.position.set(this.pos.x, this.pos.y + bounceY, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }

  /** bloom 진입 시 왼쪽 끝에서 훑기 시작 */
  restartScan(): void {
    this.scanT = 0;
  }
}
