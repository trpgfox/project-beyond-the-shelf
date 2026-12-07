/**
 * 책 렌더 배치 — ECS 의 책 엔티티 전부를 InstancedMesh 하나(드로콜 1)로 그린다.
 * 책마다 다른 그림은 아틀라스 셀 오프셋(aCell) 인스턴스 속성으로 고른다.
 * 줍기/꽂기 애니메이션은 "구역이 바뀌면 이전 포즈에서 새 포즈로 보간"하는 한 가지 규칙으로 처리한다.
 */
import * as THREE from 'three';
import { MAX_ENTITIES, ZONE_FLOOR, ZONE_HAND, ZONE_SHELF } from '../core/ecs';
import { hash2 } from '../core/rng';
import { DESIGNS } from '../data/catalog';
import { FLOOR_X, FLOOR_Z, slotPose, type SlotPose } from '../gen/layout';
import { ATLAS_SIZE, FACE, buildAtlas, cellOrigin, clearPanoramaCache } from '../gen/paint';
import type { Sim } from '../sim/sim';

const LIE_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const HAND_DISTANCE = 0.62;

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

function remapBoxUvs(geo: THREE.BoxGeometry): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  // BoxGeometry 면 순서: +x, -x, +y, -y, +z, -z
  const faces = [FACE.cover, FACE.back, FACE.pages, FACE.pages, FACE.spine, FACE.pages];
  for (let f = 0; f < 6; f++) {
    const r = faces[f];
    for (let i = 0; i < 4; i++) {
      const index = f * 4 + i;
      const u = uv.getX(index);
      const v = uv.getY(index);
      uv.setXY(index, (r.x + u * r.w) / ATLAS_SIZE, 1 - (r.y + (1 - v) * r.h) / ATLAS_SIZE);
    }
  }
  uv.needsUpdate = true;
}

export interface HandAnchors {
  leftX: number;
  leftY: number;
  rightX: number;
  rightY: number;
  z: number;
  scale: number;
  leftCount: number;
  hasRight: boolean;
}

export class BookBatch {
  readonly group = new THREE.Group();
  readonly mesh: THREE.InstancedMesh;
  readonly anchors: HandAnchors = { leftX: 0, leftY: 0, rightX: 0, rightY: 0, z: -HAND_DISTANCE, scale: 0.5, leftCount: 0, hasRight: false };

  private readonly atlasCanvas: HTMLCanvasElement;
  private readonly atlas: THREE.CanvasTexture;
  private readonly cells: THREE.InstancedBufferAttribute;
  private readonly stars: THREE.InstancedMesh;
  private readonly ring: THREE.Mesh;
  private readonly ghost: THREE.Mesh;

  // 엔티티별 표현 상태 (ECS 의 view 전용 컴포넌트)
  private readonly seenGen = new Uint16Array(MAX_ENTITIES);
  private readonly lastZone = new Uint8Array(MAX_ENTITIES);
  private readonly blend = new Float32Array(MAX_ENTITIES).fill(1);
  private readonly duration = new Float32Array(MAX_ENTITIES).fill(0.3);
  private readonly cur = new Float32Array(MAX_ENTITIES * 10);
  private readonly from = new Float32Array(MAX_ENTITIES * 10);
  private readonly tilt = new Float32Array(MAX_ENTITIES);
  private readonly tiltVel = new Float32Array(MAX_ENTITIES);

  /**
   * 손이 놓일 바닥선 (카메라 공간 y / halfH). -1 이 화면 맨 아래.
   * 하단 HUD 가 화면을 가리는 만큼 올려서, 든 책이 버튼 뒤에 숨지 않게 한다.
   */
  handBase = -1;

  private pulse = 0;
  private instantNext = true;
  private readonly slot: SlotPose = { x: 0, y: 0, z: 0, w: 0, h: 0, d: 0 };

  // 임시 객체 (프레임당 할당 0)
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly p2 = new THREE.Vector3();
  private readonly q2 = new THREE.Quaternion();
  private readonly s2 = new THREE.Vector3();
  private readonly qt = new THREE.Quaternion();
  private readonly m = new THREE.Matrix4();
  private readonly camInv = new THREE.Matrix4();
  private readonly camQ = new THREE.Quaternion();
  private readonly camQInv = new THREE.Quaternion();
  private readonly handP: THREE.Vector3[] = [];
  private readonly handQ: THREE.Quaternion[] = [];

  constructor() {
    this.atlasCanvas = buildAtlas();
    this.atlas = new THREE.CanvasTexture(this.atlasCanvas);
    this.atlas.colorSpace = THREE.SRGBColorSpace;
    this.atlas.anisotropy = 8;

    const geo = new THREE.BoxGeometry(1, 1, 1);
    remapBoxUvs(geo);
    this.cells = new THREE.InstancedBufferAttribute(new Float32Array(MAX_ENTITIES * 2), 2);
    this.cells.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aCell', this.cells);

    const material = new THREE.MeshStandardMaterial({ map: this.atlas, roughness: 0.74, metalness: 0.02 });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n\tvMapUv = uv + aCell;\n#endif');
    };

    this.mesh = new THREE.InstancedMesh(geo, material, MAX_ENTITIES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.group.add(this.mesh);

    // 미보유 세트 책 위에 뜨는 금빛 표식
    this.stars = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.03, 0),
      new THREE.MeshBasicMaterial({ color: '#ffd75e', toneMapped: false }),
      64,
    );
    this.stars.frustumCulled = false;
    this.stars.count = 0;
    this.group.add(this.stars);

    // [가까운 책 줍기]가 고를 책 표시
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.235, 40),
      new THREE.MeshBasicMaterial({ color: '#ffe9a3', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.ring.renderOrder = 2;
    this.group.add(this.ring);

    // 손의 책이 들어갈 자리
    this.ghost = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false }),
    );
    this.ghost.visible = false;
    this.ghost.renderOrder = 3;
    this.group.add(this.ghost);

    for (let i = 0; i < 16; i++) {
      this.handP.push(new THREE.Vector3());
      this.handQ.push(new THREE.Quaternion());
    }
  }

  /** 웹폰트가 늦게 도착하면 표지/책등 글자를 다시 굽는다. */
  rebuildAtlas(): void {
    clearPanoramaCache();
    buildAtlas(this.atlasCanvas);
    this.atlas.needsUpdate = true;
  }

  /** 다음 sync 에서 애니메이션 없이 바로 제자리에 놓는다 (리셋·로드·테스트 상태). */
  snapNext(): void {
    this.instantNext = true;
  }

  handPulse(): void {
    this.pulse = 1;
  }

  /** 새로 꽂힌 책의 양옆 책이 살짝 벌어졌다 돌아온다. */
  nudgeNeighbors(sim: Sim, caseIndex: number, slot: number): void {
    const left = sim.shelfEntity(caseIndex, slot - 1);
    const right = slot + 1 < 16 ? sim.shelfEntity(caseIndex, slot + 1) : -1;
    if (left >= 0) this.tiltVel[left] += 1.6;
    if (right >= 0) this.tiltVel[right] -= 1.6;
  }

  ghostX(sim: Sim): number | null {
    const g = sim.ghostSlot();
    if (!g || g.slot < 0) return null;
    return slotPose(sim, g.caseIndex, g.slot, g.design, this.slot).x;
  }

  /** 화면 탭 → 바닥의 책. 책 윗면과 광선의 교차로 찾는다. */
  pickFloor(sim: Sim, ray: THREE.Ray): number {
    const w = sim.world;
    let best = -1;
    let bestT = Infinity;
    for (let e = 0; e < w.limit; e++) {
      if (!w.alive[e] || w.zone[e] !== ZONE_FLOOR) continue;
      const spec = DESIGNS[w.design[e]];
      const topY = w.y[e] + spec.width;
      if (Math.abs(ray.direction.y) < 1e-4) continue;
      const t = (topY - ray.origin.y) / ray.direction.y;
      if (t <= 0 || t >= bestT) continue;
      const hx = ray.origin.x + ray.direction.x * t - (FLOOR_X + w.x[e]);
      const hz = ray.origin.z + ray.direction.z * t - (FLOOR_Z + w.z[e]);
      const c = Math.cos(w.yaw[e]);
      const sn = Math.sin(w.yaw[e]);
      // 책의 긴 변(키) 축과 깊이 축으로 투영
      const along = -hx * c + hz * sn;
      const across = hx * sn + hz * c;
      if (Math.abs(along) <= spec.height / 2 + 0.025 && Math.abs(across) <= spec.depth / 2 + 0.025) {
        best = e;
        bestT = t;
      }
    }
    return best;
  }

  sync(sim: Sim, camera: THREE.PerspectiveCamera, dt: number, time: number, reducedMotion: boolean): void {
    const w = sim.world;
    const instant = this.instantNext;
    this.instantNext = false;

    camera.updateMatrixWorld();
    this.camInv.copy(camera.matrixWorld).invert();
    camera.getWorldQuaternion(this.camQ);
    this.camQInv.copy(this.camQ).invert();
    this.layoutHand(sim, camera, dt);

    const cells = this.cells.array as Float32Array;
    let starCount = 0;
    const limit = w.limit;
    this.mesh.count = limit;

    for (let e = 0; e < limit; e++) {
      if (!w.alive[e]) {
        this.seenGen[e] = 0xffff;
        this.m.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(e, this.m);
        continue;
      }
      const zone = w.zone[e];
      const spec = DESIGNS[w.design[e]];
      const o = cellOrigin(w.design[e]);
      cells[e * 2] = o.x / ATLAS_SIZE;
      cells[e * 2 + 1] = -o.y / ATLAS_SIZE;

      // ---- 목표 포즈 (구역 공간: 손은 카메라 공간, 나머지는 월드 공간)
      const p = this.p;
      const q = this.q;
      const s = this.s;
      if (zone === ZONE_FLOOR) {
        p.set(FLOOR_X + w.x[e], w.y[e] + spec.width / 2, FLOOR_Z + w.z[e]);
        q.setFromAxisAngle(AXIS_Y, w.yaw[e]).multiply(LIE_Q);
        s.set(spec.width, spec.height, spec.depth);
      } else if (zone === ZONE_SHELF) {
        const key = w.slot[e];
        const pose = slotPose(sim, key >> 4, key & 15, w.design[e], this.slot);
        p.set(pose.x, pose.y + pose.h / 2, pose.z);
        q.identity();
        s.set(pose.w - 0.003, pose.h, pose.d);
      } else {
        const idx = sim.res.hand.indexOf(e);
        const slotIndex = Math.max(0, Math.min(15, idx));
        p.copy(this.handP[slotIndex]);
        q.copy(this.handQ[slotIndex]);
        s.set(spec.width, spec.height, spec.depth).multiplyScalar(this.anchors.scale);
      }

      // ---- 구역 전환 감지 → 보간 시작
      const gen = w.generation[e];
      const base = e * 10;
      if (this.seenGen[e] !== gen) {
        this.seenGen[e] = gen;
        this.lastZone[e] = zone;
        this.tilt[e] = 0;
        this.tiltVel[e] = 0;
        if (instant || zone === ZONE_SHELF) {
          this.blend[e] = 1;
          this.write(this.cur, base, p, q, s);
        } else if (zone === ZONE_FLOOR) {
          // 배송 낙하
          this.p2.copy(p);
          this.p2.y += 1.1 + hash2(e, gen, 5) * 0.5;
          this.qt.setFromAxisAngle(AXIS_X, (hash2(e, gen, 6) - 0.5) * 2.4);
          this.q2.copy(q).multiply(this.qt);
          this.write(this.from, base, this.p2, this.q2, s);
          this.blend[e] = 0;
          this.duration[e] = 0.5;
        } else {
          // 손으로 바로 들어온 책 (기증 천장·물물교환)
          this.s2.copy(s).multiplyScalar(0.05);
          this.write(this.from, base, p, q, this.s2);
          this.blend[e] = 0;
          this.duration[e] = 0.32;
        }
      } else if (this.lastZone[e] !== zone) {
        // 현재 포즈를 새 구역 공간으로 옮겨 출발점으로 삼는다.
        this.read(this.cur, base, this.p2, this.q2, this.s2);
        if (this.lastZone[e] === ZONE_HAND && zone !== ZONE_HAND) {
          this.p2.applyMatrix4(camera.matrixWorld);
          this.q2.premultiply(this.camQ);
        } else if (this.lastZone[e] !== ZONE_HAND && zone === ZONE_HAND) {
          this.p2.applyMatrix4(this.camInv);
          this.q2.premultiply(this.camQInv);
        }
        this.write(this.from, base, this.p2, this.q2, this.s2);
        this.blend[e] = instant ? 1 : 0;
        this.duration[e] = zone === ZONE_SHELF ? 0.3 : 0.26;
        this.lastZone[e] = zone;
      }

      // ---- 포즈 갱신
      if (this.blend[e] < 1) {
        this.blend[e] = Math.min(1, this.blend[e] + dt / this.duration[e]);
        const k = easeOutCubic(this.blend[e]);
        this.read(this.from, base, this.p2, this.q2, this.s2);
        this.p2.lerp(p, k);
        this.q2.slerp(q, k);
        this.s2.lerp(s, k);
        const arc = Math.sin(this.blend[e] * Math.PI);
        if (zone === ZONE_SHELF) this.p2.z += arc * 0.16;
        else if (zone === ZONE_HAND) this.p2.y += arc * 0.05;
        this.write(this.cur, base, this.p2, this.q2, this.s2);
      } else if (instant) {
        this.write(this.cur, base, p, q, s);
      } else {
        this.read(this.cur, base, this.p2, this.q2, this.s2);
        const k = 1 - Math.exp(-dt * (zone === ZONE_HAND ? 20 : 14));
        this.p2.lerp(p, k);
        this.q2.slerp(q, k);
        this.s2.lerp(s, k);
        this.write(this.cur, base, this.p2, this.q2, this.s2);
      }

      // ---- 인스턴스 행렬
      this.read(this.cur, base, this.p2, this.q2, this.s2);
      if (zone === ZONE_HAND) {
        this.p2.applyMatrix4(camera.matrixWorld);
        this.q2.premultiply(this.camQ);
      } else if (zone === ZONE_SHELF) {
        this.tiltVel[e] += (-180 * this.tilt[e] - 16 * this.tiltVel[e]) * dt;
        this.tilt[e] += this.tiltVel[e] * dt;
        if (Math.abs(this.tilt[e]) > 1e-4) {
          this.qt.setFromAxisAngle(AXIS_Z, this.tilt[e] * 0.5);
          this.q2.multiply(this.qt);
          this.p2.x -= this.tilt[e] * spec.height * 0.25;
        }
      }
      this.m.compose(this.p2, this.q2, this.s2);
      this.mesh.setMatrixAt(e, this.m);

      if (zone === ZONE_FLOOR && starCount < 64 && this.blend[e] >= 1 && sim.isNew(e)) {
        const bob = reducedMotion ? 0 : Math.sin(time * 3.6 + e) * 0.012;
        this.p.set(this.p2.x, w.y[e] + spec.width + 0.085 + bob, this.p2.z);
        this.q.setFromAxisAngle(AXIS_Y, reducedMotion ? 0.6 : time * 2.2 + e);
        this.s.setScalar(1);
        this.m.compose(this.p, this.q, this.s);
        this.stars.setMatrixAt(starCount++, this.m);
      }
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    this.cells.needsUpdate = true;
    this.stars.count = starCount;
    this.stars.instanceMatrix.needsUpdate = true;

    // 줍기 후보 링
    const candidate =
      sim.res.mode === 'floor' && sim.res.hand.length < sim.maxStack() ? sim.autoPickCandidate() : -1;
    if (candidate >= 0) {
      const spec = DESIGNS[w.design[candidate]];
      this.ring.visible = true;
      this.ring.position.set(FLOOR_X + w.x[candidate], w.y[candidate] + spec.width + 0.004, FLOOR_Z + w.z[candidate]);
      const pulse = reducedMotion ? 1 : 1 + Math.sin(time * 5) * 0.06;
      this.ring.scale.setScalar(pulse);
    } else {
      this.ring.visible = false;
    }

    // 고스트 슬롯
    const g = sim.ghostSlot();
    if (g && g.slot >= 0) {
      const pose = slotPose(sim, g.caseIndex, g.slot, g.design, this.slot);
      this.ghost.visible = true;
      this.ghost.position.set(pose.x, pose.y + pose.h / 2, pose.z + 0.004);
      this.ghost.scale.set(pose.w, pose.h, pose.d);
      (this.ghost.material as THREE.MeshBasicMaterial).opacity = reducedMotion ? 0.32 : 0.24 + 0.14 * (0.5 + 0.5 * Math.sin(time * 4.5));
    } else {
      this.ghost.visible = false;
    }
  }

  /** 손에 든 책의 카메라 공간 배치: 왼손 = 눕혀 쌓은 스택, 오른손 = 다음에 꽂을 책. */
  private layoutHand(sim: Sim, camera: THREE.PerspectiveCamera, dt: number): void {
    const hand = sim.res.hand;
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * HAND_DISTANCE;
    const halfW = halfH * camera.aspect;
    const scale = THREE.MathUtils.clamp(halfW * 1.55, 0.22, 0.44);
    const hidden = sim.res.mode === 'bloom' ? halfH * 2.2 : 0;
    const base = this.handBase * halfH - hidden;
    this.pulse = Math.max(0, this.pulse - dt * 5);
    const lift = Math.sin(this.pulse * Math.PI) * 0.018;

    const a = this.anchors;
    a.scale = scale;
    a.z = -HAND_DISTANCE;
    a.leftCount = Math.max(0, hand.length - 1);
    a.hasRight = hand.length > 0;

    // 왼손 스택: 바닥선 위에 쌓이고, 너무 높아지면 아래쪽이 HUD 뒤로 내려간다.
    let total = 0;
    for (let i = 0; i < hand.length - 1; i++) total += sim.spec(hand[i]).width * scale;
    const leftX = -Math.min(halfW * 0.52, 0.3);
    const top = Math.min(base + total + 0.014, base + halfH * 0.4) + lift;
    a.leftX = leftX;
    a.leftY = Math.max(base, top - total);
    let cum = 0;
    const stackTilt = 0.42;
    for (let i = hand.length - 2; i >= 0; i--) {
      const thick = sim.spec(hand[i]).width * scale;
      const jitter = (hash2(hand[i], 3, 17) - 0.5) * 0.22;
      const down = cum + thick / 2;
      // 스택 전체를 몸 쪽으로 기울여 맨 위 표지가 보이게 한다.
      this.handP[i].set(leftX + jitter * 0.02, top - down * Math.cos(stackTilt), -HAND_DISTANCE - down * Math.sin(stackTilt));
      this.handQ[i].setFromAxisAngle(AXIS_X, stackTilt);
      this.qt.setFromAxisAngle(AXIS_Y, jitter);
      this.handQ[i].multiply(this.qt).multiply(LIE_Q);
      cum += thick;
    }

    // 오른손: 책등과 앞표지가 함께 보이게 비스듬히 세운다.
    const rightX = Math.min(halfW * 0.56, 0.3);
    if (hand.length > 0) {
      const i = Math.min(15, hand.length - 1);
      const spec = sim.spec(hand[hand.length - 1]);
      const rightY = base + (spec.height * scale) / 2 - 0.006 + lift * 1.6;
      a.rightX = rightX;
      a.rightY = base;
      this.handP[i].set(rightX, rightY, -HAND_DISTANCE + 0.02);
      this.handQ[i].setFromAxisAngle(AXIS_Y, -0.62);
      this.qt.setFromAxisAngle(AXIS_Z, -0.1);
      this.handQ[i].multiply(this.qt);
      this.qt.setFromAxisAngle(AXIS_X, -0.16);
      this.handQ[i].multiply(this.qt);
    } else {
      a.rightX = rightX;
      a.rightY = base - halfH;
    }
  }

  private write(arr: Float32Array, base: number, p: THREE.Vector3, q: THREE.Quaternion, s: THREE.Vector3): void {
    arr[base] = p.x;
    arr[base + 1] = p.y;
    arr[base + 2] = p.z;
    arr[base + 3] = q.x;
    arr[base + 4] = q.y;
    arr[base + 5] = q.z;
    arr[base + 6] = q.w;
    arr[base + 7] = s.x;
    arr[base + 8] = s.y;
    arr[base + 9] = s.z;
  }

  private read(arr: Float32Array, base: number, p: THREE.Vector3, q: THREE.Quaternion, s: THREE.Vector3): void {
    p.set(arr[base], arr[base + 1], arr[base + 2]);
    q.set(arr[base + 3], arr[base + 4], arr[base + 5], arr[base + 6]);
    s.set(arr[base + 7], arr[base + 8], arr[base + 9]);
  }

  dispose(): void {
    this.atlas.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
