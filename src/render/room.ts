/**
 * 절차적 책방 — 방, 책장 4개, 소품을 코드로만 짓는다 (외부 모델 0개).
 * 같은 재질의 상자는 한 메시로 합쳐 드로콜을 줄이고, 소품 배치는 시드 Rng 로 정한다.
 */
import * as THREE from 'three';
import { Rng, streamSeed } from '../core/rng';
import { BOOKCASES, type SetId } from '../data/catalog';
import {
  CASE_BACK_Z,
  CASE_DEPTH,
  CASE_FRONT_Z,
  CASE_HEIGHT,
  CASE_INNER,
  CASE_SPACING,
  CASE_WIDTH,
  FLOOR_X,
  FLOOR_Z,
  ROOM,
  ROW_CLEAR,
  ROW_Y,
  WALL_Z,
  caseX,
} from '../gen/layout';
import {
  catCanvas,
  floorCanvas,
  paintVista,
  plantCanvas,
  plateCanvas,
  printCanvas,
  rugCanvas,
  shaftCanvas,
  softDotCanvas,
  toTexture,
  wallCanvas,
  woodCanvas,
} from '../gen/textures';

interface BoxOptions {
  tint?: number;
  color?: string;
  rotY?: number;
  /** 나뭇결을 세로로 (기둥·옆판) */
  vertical?: boolean;
  uvScale?: number;
}

/** 상자들을 하나의 BufferGeometry 로 모으는 빌더. UV 는 실제 치수에 비례한다. */
class BoxBatch {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly idx: number[] = [];
  private readonly c = new THREE.Color();

  add(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, opt: BoxOptions = {}): void {
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;
    const tint = opt.tint ?? 1;
    const uvScale = opt.uvScale ?? 1;
    const cos = Math.cos(opt.rotY ?? 0);
    const sin = Math.sin(opt.rotY ?? 0);
    this.c.set(opt.color ?? '#ffffff');
    // 면: [법선, 네 꼭짓점(로컬), 면 밝기]
    const faces: Array<[number[], number[][], number]> = [
      [[1, 0, 0], [[hx, hy, hz], [hx, hy, -hz], [hx, -hy, hz], [hx, -hy, -hz]], 0.92],
      [[-1, 0, 0], [[-hx, hy, -hz], [-hx, hy, hz], [-hx, -hy, -hz], [-hx, -hy, hz]], 0.86],
      [[0, 1, 0], [[-hx, hy, -hz], [hx, hy, -hz], [-hx, hy, hz], [hx, hy, hz]], 1.06],
      [[0, -1, 0], [[-hx, -hy, hz], [hx, -hy, hz], [-hx, -hy, -hz], [hx, -hy, -hz]], 0.66],
      [[0, 0, 1], [[-hx, hy, hz], [hx, hy, hz], [-hx, -hy, hz], [hx, -hy, hz]], 1.0],
      [[0, 0, -1], [[hx, hy, -hz], [-hx, hy, -hz], [hx, -hy, -hz], [-hx, -hy, -hz]], 0.8],
    ];
    for (const [n, verts, light] of faces) {
      const start = this.pos.length / 3;
      for (const v of verts) {
        const wx = cx + v[0] * cos + v[2] * sin;
        const wz = cz - v[0] * sin + v[2] * cos;
        const wy = cy + v[1];
        this.pos.push(wx, wy, wz);
        this.nor.push(n[0] * cos + n[2] * sin, n[1], -n[0] * sin + n[2] * cos);
        // 면에 평행한 두 축을 UV 로 쓴다 (상자 매핑)
        let u: number;
        let w: number;
        if (n[0] !== 0) {
          u = v[2];
          w = v[1];
        } else if (n[1] !== 0) {
          u = v[0];
          w = v[2];
        } else {
          u = v[0];
          w = v[1];
        }
        if (opt.vertical) this.uv.push((w + cy) * uvScale, (u + cx + cz) * uvScale);
        else this.uv.push((u + cx + cz) * uvScale, (w + cy) * uvScale);
        const k = tint * light;
        this.col.push(this.c.r * k, this.c.g * k, this.c.b * k);
      }
      this.idx.push(start, start + 2, start + 1, start + 2, start + 3, start + 1);
    }
  }

  build(material: THREE.Material, shadows = true): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.idx);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    return mesh;
  }
}

const DECOR_PALETTE = ['#8a4b3a', '#3f5d77', '#56705a', '#b08a4a', '#6d5876', '#c9b79a', '#2f3d4a', '#a4563f'];

export class Room {
  readonly root = new THREE.Group();
  /** 발밑 슬리퍼 — 카메라 Yaw 를 따라 돈다 */
  readonly feet = new THREE.Group();
  /** 캐러셀 탭 판정용 책장 영역 */
  readonly caseHitboxes: THREE.Mesh[] = [];

  private readonly vistaCanvas: HTMLCanvasElement;
  private readonly vistaTexture: THREE.CanvasTexture;
  private vistaTimer = 0;
  private vistaKey = '';
  private readonly dust: THREE.Points;
  private readonly dustBase: Float32Array;
  private readonly cat: THREE.Mesh;

  constructor(seed: number) {
    const rng = new Rng(streamSeed(seed, 'room'));

    const oakTex = toTexture(woodCanvas(rng, '#b98a55', '#6e4a25'), true);
    const walnutTex = toTexture(woodCanvas(rng, '#6f4a2c', '#2f1c0e'), true);
    const oak = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.68, vertexColors: true });
    const walnut = new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.6, vertexColors: true });
    const flat = new THREE.MeshStandardMaterial({ roughness: 0.82, vertexColors: true });
    const brass = new THREE.MeshStandardMaterial({ color: '#c9a24a', roughness: 0.35, metalness: 0.85 });

    const oakBatch = new BoxBatch();
    const walnutBatch = new BoxBatch();
    const flatBatch = new BoxBatch();

    this.vistaCanvas = document.createElement('canvas');
    this.vistaCanvas.width = 128;
    this.vistaCanvas.height = 384;
    this.vistaTexture = toTexture(this.vistaCanvas);

    this.buildShell(rng, walnutBatch, flatBatch);
    this.buildBookcases(rng, oakBatch, walnutBatch, flatBatch, brass);
    this.buildFloorProps(rng, oakBatch, flatBatch, brass);
    this.buildLamps(flatBatch, brass);

    this.root.add(oakBatch.build(oak), walnutBatch.build(walnut), flatBatch.build(flat));

    this.cat = this.sprite(toTexture(catCanvas()), 0.46, 0.46);
    this.cat.position.set(caseX(0) + 0.42, CASE_HEIGHT + 0.2, CASE_BACK_Z + CASE_DEPTH * 0.5);
    this.root.add(this.cat);

    // 먼지
    const count = 110;
    this.dustBase = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.dustBase[i * 3] = rng.range(-1.5, 7.9);
      this.dustBase[i * 3 + 1] = rng.range(0.3, 2.9);
      this.dustBase[i * 3 + 2] = rng.range(-1.0, 5.6);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.dustBase), 3));
    this.dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        map: toTexture(softDotCanvas()),
        color: '#ffe9c0',
        size: 0.03,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    this.dust.frustumCulled = false;
    this.root.add(this.dust);

    this.buildFeet();
    this.root.add(this.feet);
    this.paintVistaNow([], 0);
  }

  // ------------------------------------------------------------------ shell

  private buildShell(rng: Rng, walnut: BoxBatch, flat: BoxBatch): void {
    const width = ROOM.maxX - ROOM.minX;
    const depth = ROOM.maxZ - ROOM.minZ;
    const cx = (ROOM.minX + ROOM.maxX) / 2;
    const cz = (ROOM.minZ + ROOM.maxZ) / 2;

    const floorTex = toTexture(floorCanvas(rng), true);
    floorTex.repeat.set(width / 1.7, depth / 1.7);
    floorTex.center.set(0.5, 0.5);
    floorTex.rotation = Math.PI / 4;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0, cz);
    floor.receiveShadow = true;
    this.root.add(floor);

    const rug = new THREE.Mesh(
      new THREE.CircleGeometry(2.45, 64),
      new THREE.MeshStandardMaterial({ map: toTexture(rugCanvas(rng)), roughness: 0.96, transparent: true, alphaTest: 0.5 }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(FLOOR_X, 0.006, FLOOR_Z);
    rug.receiveShadow = true;
    this.root.add(rug);

    const wallTex = toTexture(wallCanvas(rng), true);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
    const wall = (w: number, x: number, z: number, rotY: number): void => {
      const tex = wallTex.clone();
      tex.repeat.set(w / 0.9, ROOM.height / 0.9);
      tex.needsUpdate = true;
      const mat = wallMat.clone();
      mat.map = tex;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, ROOM.height), mat);
      mesh.position.set(x, ROOM.height / 2, z);
      mesh.rotation.y = rotY;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    };
    wall(width, cx, ROOM.minZ, 0);
    wall(width, cx, ROOM.maxZ, Math.PI);
    wall(depth, ROOM.minX, cz, Math.PI / 2);
    wall(depth, ROOM.maxX, cz, -Math.PI / 2);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshStandardMaterial({ color: '#d9cdb4', roughness: 1 }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(cx, ROOM.height, cz);
    this.root.add(ceiling);

    // 걸레받이 · 몰딩
    for (const [y, h, t] of [[0.07, 0.14, 0.03], [2.86, 0.06, 0.04]] as const) {
      walnut.add(cx, y, ROOM.minZ + t / 2, width, h, t);
      walnut.add(cx, y, ROOM.maxZ - t / 2, width, h, t);
      walnut.add(ROOM.minX + t / 2, y, cz, t, h, depth);
      walnut.add(ROOM.maxX - t / 2, y, cz, t, h, depth);
    }
    // 몰딩 위는 회벽
    flat.add(cx, (2.89 + ROOM.height) / 2, ROOM.minZ + 0.006, width, ROOM.height - 2.89, 0.012, { color: '#e3d8be' });

    // 책장 사이 세로 창
    const vista = new THREE.MeshBasicMaterial({ map: this.vistaTexture, toneMapped: false });
    const shaftTex = toTexture(shaftCanvas());
    const shaftMat = new THREE.MeshBasicMaterial({
      map: shaftTex,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    for (let i = -1; i < BOOKCASES.length; i++) {
      const x = caseX(i) + CASE_SPACING / 2;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 1.5), vista);
      pane.position.set(x, 1.72, WALL_Z + 0.012);
      this.root.add(pane);
      walnut.add(x, 2.5, WALL_Z + 0.03, 0.46, 0.06, 0.06);
      walnut.add(x, 0.94, WALL_Z + 0.04, 0.5, 0.06, 0.1);
      walnut.add(x - 0.2, 1.72, WALL_Z + 0.03, 0.06, 1.5, 0.06, { vertical: true });
      walnut.add(x + 0.2, 1.72, WALL_Z + 0.03, 0.06, 1.5, 0.06, { vertical: true });
      walnut.add(x, 1.72, WALL_Z + 0.025, 0.34, 0.025, 0.03);
      walnut.add(x, 1.72, WALL_Z + 0.025, 0.025, 1.5, 0.03, { vertical: true });
      // 창에서 바닥으로 떨어지는 빛줄기
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 3.2), shaftMat);
      shaft.position.set(x, 1.22, WALL_Z + 1.25);
      shaft.rotation.x = -0.86;
      shaft.renderOrder = 4;
      this.root.add(shaft);
    }

    // 벽 액자
    for (let i = 0; i < BOOKCASES.length; i++) {
      const x = caseX(i) + rng.range(-0.25, 0.25);
      const w = rng.range(0.34, 0.44);
      const h = w * 1.25;
      const y = 2.48 + rng.range(0, 0.06);
      if (i === 0) continue; // 고양이 자리
      const art = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({ map: toTexture(printCanvas(rng)), roughness: 0.9 }),
      );
      art.position.set(x, y, WALL_Z + 0.034);
      this.root.add(art);
      walnut.add(x, y, WALL_Z + 0.015, w + 0.06, h + 0.06, 0.03);
    }
  }

  // -------------------------------------------------------------- bookcases

  private buildBookcases(rng: Rng, oak: BoxBatch, walnut: BoxBatch, flat: BoxBatch, brass: THREE.Material): void {
    const zc = CASE_BACK_Z + CASE_DEPTH / 2;
    const knobGeo = new THREE.SphereGeometry(0.018, 12, 8);
    const hitGeo = new THREE.BoxGeometry(CASE_WIDTH + 0.1, CASE_HEIGHT + 0.3, 0.3);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    for (const meta of BOOKCASES) {
      const x = caseX(meta.index);
      const tone = 1 + (rng.next() - 0.5) * 0.08;
      // 몸통
      oak.add(x - CASE_WIDTH / 2 + 0.02, CASE_HEIGHT / 2, zc, 0.04, CASE_HEIGHT, CASE_DEPTH, { vertical: true, tint: tone });
      oak.add(x + CASE_WIDTH / 2 - 0.02, CASE_HEIGHT / 2, zc, 0.04, CASE_HEIGHT, CASE_DEPTH, { vertical: true, tint: tone });
      oak.add(x, CASE_HEIGHT / 2, CASE_BACK_Z + 0.01, CASE_WIDTH - 0.02, CASE_HEIGHT, 0.02, { tint: tone * 0.62 });
      oak.add(x, CASE_HEIGHT - 0.025, zc + 0.01, CASE_WIDTH + 0.07, 0.05, CASE_DEPTH + 0.05, { tint: tone * 1.04 });
      walnut.add(x, 0.05, zc - 0.015, CASE_WIDTH, 0.1, CASE_DEPTH - 0.03);
      // 선반
      for (const y of ROW_Y) oak.add(x, y - 0.02, zc, CASE_INNER, 0.04, CASE_DEPTH - 0.02, { tint: tone * 1.02 });
      // 하부 수납장 문
      oak.add(x, 0.29, CASE_FRONT_Z - 0.012, CASE_INNER, 0.38, 0.022, { tint: tone * 0.9 });
      for (const side of [-1, 1]) {
        oak.add(x + side * CASE_INNER * 0.25, 0.29, CASE_FRONT_Z + 0.004, CASE_INNER * 0.47, 0.33, 0.014, { tint: tone * 1.0 });
        const knob = new THREE.Mesh(knobGeo, brass);
        knob.position.set(x + side * 0.05, 0.33, CASE_FRONT_Z + 0.024);
        this.root.add(knob);
      }
      // 상단 이름표 띠
      const fasciaY = ROW_Y[2] + ROW_CLEAR + 0.045;
      oak.add(x, fasciaY, CASE_FRONT_Z - 0.012, CASE_INNER, 0.09, 0.022, { tint: tone * 0.94 });
      const plate = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.079),
        new THREE.MeshStandardMaterial({ map: toTexture(plateCanvas(meta.title)), roughness: 0.4, metalness: 0.5 }),
      );
      plate.position.set(x, fasciaY, CASE_FRONT_Z + 0.001);
      this.root.add(plate);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.set(x, CASE_HEIGHT / 2, CASE_FRONT_Z);
      hit.userData.caseIndex = meta.index;
      this.root.add(hit);
      this.caseHitboxes.push(hit);

      // 책이 꽂히지 않는 단은 장식 소품으로 채운다.
      for (let row = 0; row < 3; row++) {
        if (row === meta.row) continue;
        this.decorateRow(rng, flat, x, ROW_Y[row]);
      }
      // 책장 위
      if (meta.index !== 0) {
        const plant = this.sprite(toTexture(plantCanvas(rng, false)), 0.36, 0.48);
        plant.position.set(x + rng.range(-0.45, 0.45), CASE_HEIGHT + 0.24, zc);
        this.root.add(plant);
      }
      const boxW = rng.range(0.3, 0.42);
      flat.add(x - 0.4 + rng.range(-0.1, 0.1), CASE_HEIGHT + 0.09, zc, boxW, 0.18, 0.26, { color: '#b4905f', rotY: rng.range(-0.15, 0.15) });
      flat.add(x - 0.4, CASE_HEIGHT + 0.185, zc, boxW * 0.2, 0.012, 0.27, { color: '#e9dcc0' });
    }
  }

  /** 장식 단: 눕힌 책 더미, 세워 둔 책, 상자, 화분, 꽃병 중에서 시드로 고른다. */
  private decorateRow(rng: Rng, flat: BoxBatch, x: number, y: number): void {
    const zc = CASE_BACK_Z + CASE_DEPTH / 2;
    const cells = [-0.52, 0, 0.52];
    for (const cell of cells) {
      const cx = x + cell + rng.range(-0.06, 0.06);
      const kind = rng.int(6);
      if (kind === 0) {
        // 세워 둔 책 몇 권 (마지막 권은 기댄다)
        const n = 3 + rng.int(4);
        let bx = cx - 0.12;
        for (let i = 0; i < n; i++) {
          const w = rng.range(0.025, 0.045);
          const h = rng.range(0.2, 0.3);
          flat.add(bx + w / 2, y + h / 2, zc + 0.04, w, h, 0.17, { color: rng.pick(DECOR_PALETTE) });
          bx += w + 0.002;
        }
      } else if (kind === 1) {
        // 눕혀 쌓은 책
        const n = 2 + rng.int(3);
        let by = y;
        for (let i = 0; i < n; i++) {
          const h = rng.range(0.03, 0.045);
          flat.add(cx, by + h / 2, zc + 0.03, rng.range(0.2, 0.26), h, 0.17, { color: rng.pick(DECOR_PALETTE), rotY: rng.range(-0.2, 0.2) });
          by += h;
        }
      } else if (kind === 2) {
        const h = rng.range(0.14, 0.2);
        flat.add(cx, y + h / 2, zc + 0.02, rng.range(0.2, 0.3), h, 0.22, { color: rng.pick(['#b4905f', '#8fa694', '#c9b79a']) });
        flat.add(cx, y + h * 0.55, zc + 0.132, 0.07, 0.035, 0.004, { color: '#f1e7cf' });
      } else if (kind === 3 || kind === 4) {
        const plant = this.sprite(toTexture(plantCanvas(rng, kind === 4)), 0.26, 0.345);
        plant.position.set(cx, y + 0.172, zc + 0.06);
        this.root.add(plant);
      }
      // kind 5: 빈 칸 (숨 쉴 자리)
    }
  }

  // ------------------------------------------------------------ floor props

  private buildFloorProps(rng: Rng, oak: BoxBatch, flat: BoxBatch, brass: THREE.Material): void {
    // 북: 발판 사다리 (책장 쪽을 가리키는 표지)
    const sx = FLOOR_X - 1.0;
    const sz = FLOOR_Z - 2.75;
    oak.add(sx, 0.2, sz, 0.42, 0.03, 0.26, { rotY: 0.2 });
    oak.add(sx + 0.03, 0.42, sz - 0.2, 0.42, 0.03, 0.24, { rotY: 0.2 });
    for (const [dx, dz, h] of [[-0.18, 0.1, 0.2], [0.18, 0.1, 0.2], [-0.16, -0.28, 0.42], [0.2, -0.28, 0.42]] as const) {
      oak.add(sx + dx, h / 2, sz + dz, 0.035, h, 0.035, { vertical: true, rotY: 0.2 });
    }

    // 동: 배송 상자 더미
    const px = FLOOR_X + 2.75;
    const pz = FLOOR_Z + 0.25;
    const kraft = '#b4905f';
    flat.add(px, 0.17, pz, 0.5, 0.34, 0.4, { color: kraft, rotY: 0.3 });
    flat.add(px, 0.342, pz, 0.08, 0.006, 0.41, { color: '#e2d2a8', rotY: 0.3 });
    flat.add(px + 0.1, 0.47, pz - 0.05, 0.36, 0.26, 0.3, { color: '#a98352', rotY: -0.25 });
    flat.add(px + 0.1, 0.602, pz - 0.05, 0.06, 0.006, 0.31, { color: '#e2d2a8', rotY: -0.25 });
    flat.add(px - 0.15, 0.13, pz + 0.62, 0.4, 0.26, 0.34, { color: '#bd9a68', rotY: -0.6 });
    // 열린 상자 날개
    flat.add(px - 0.15, 0.3, pz + 0.45, 0.4, 0.012, 0.18, { color: '#a98352', rotY: -0.6 });

    // 남: 독서 방석과 사이드 테이블
    const cushion = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 24, 12),
      new THREE.MeshStandardMaterial({ color: '#a8553a', roughness: 0.95 }),
    );
    cushion.scale.set(1, 0.24, 1);
    cushion.position.set(FLOOR_X + 0.6, 0.1, FLOOR_Z + 2.85);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    this.root.add(cushion);
    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.03, 24),
      new THREE.MeshStandardMaterial({ color: '#6f4a2c', roughness: 0.55 }),
    );
    table.position.set(FLOOR_X - 0.75, 0.42, FLOOR_Z + 2.8);
    table.castShadow = true;
    this.root.add(table);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.42, 10), brass);
    leg.position.set(FLOOR_X - 0.75, 0.21, FLOOR_Z + 2.8);
    leg.castShadow = true;
    this.root.add(leg);
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.04, 0.09, 16),
      new THREE.MeshStandardMaterial({ color: '#f1e7d2', roughness: 0.4 }),
    );
    mug.position.set(FLOOR_X - 0.7, 0.48, FLOOR_Z + 2.78);
    this.root.add(mug);

    // 서: 큰 화분
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.17, 0.36, 18),
      new THREE.MeshStandardMaterial({ color: '#c7694a', roughness: 0.85 }),
    );
    pot.position.set(FLOOR_X - 2.85, 0.18, FLOOR_Z - 0.2);
    pot.castShadow = true;
    pot.receiveShadow = true;
    this.root.add(pot);
    const leafMat = new THREE.MeshStandardMaterial({ color: '#4f7a52', roughness: 0.8, flatShading: true });
    for (let i = 0; i < 6; i++) {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(rng.range(0.16, 0.26), 0), leafMat);
      const a = rng.next() * Math.PI * 2;
      const r = rng.range(0.05, 0.24);
      leaf.position.set(FLOOR_X - 2.85 + Math.cos(a) * r, 0.5 + rng.range(0, 0.45), FLOOR_Z - 0.2 + Math.sin(a) * r);
      leaf.scale.set(1, rng.range(0.6, 1.1), 1);
      leaf.castShadow = true;
      this.root.add(leaf);
    }
  }

  private buildLamps(flat: BoxBatch, brass: THREE.Material): void {
    const shadeMat = new THREE.MeshStandardMaterial({ color: '#2f4a3d', roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff0c4', toneMapped: false });
    const shadeGeo = new THREE.ConeGeometry(0.2, 0.2, 24, 1, true);
    const bulbGeo = new THREE.SphereGeometry(0.05, 12, 8);
    for (let i = 0; i < 3; i++) {
      const x = caseX(i) + CASE_SPACING / 2;
      flat.add(x, (2.78 + ROOM.height) / 2, 0.55, 0.012, ROOM.height - 2.78, 0.012, { color: '#1a1410' });
      const shade = new THREE.Mesh(shadeGeo, shadeMat);
      shade.position.set(x, 2.7, 0.55);
      this.root.add(shade);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.008, 8, 28), brass);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(x, 2.6, 0.55);
      this.root.add(rim);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(x, 2.63, 0.55);
      this.root.add(bulb);
    }
  }

  private buildFeet(): void {
    const sole = new THREE.MeshStandardMaterial({ color: '#7d5a3a', roughness: 0.9 });
    const wool = new THREE.MeshStandardMaterial({ color: '#d8c7a4', roughness: 1 });
    const sock = new THREE.MeshStandardMaterial({ color: '#c99a3c', roughness: 1 });
    for (const side of [-1, 1]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.022, 0.26), sole);
      base.position.set(side * 0.085, 0.011, -0.05);
      base.castShadow = true;
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), wool);
      top.scale.set(0.95, 0.85, 1.55);
      top.position.set(side * 0.085, 0.02, -0.1);
      top.castShadow = true;
      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.2, 12), sock);
      ankle.position.set(side * 0.085, 0.12, 0.03);
      this.feet.add(base, top, ankle);
    }
    this.feet.position.set(FLOOR_X, 0.008, FLOOR_Z);
  }

  private sprite(texture: THREE.Texture, w: number, h: number): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: texture, transparent: true, alphaTest: 0.4, roughness: 0.9 }),
    );
    return mesh;
  }

  // ----------------------------------------------------------------- update

  private paintVistaNow(completed: readonly SetId[], time: number): void {
    const ctx = this.vistaCanvas.getContext('2d');
    if (!ctx) return;
    paintVista(ctx, this.vistaCanvas.width, this.vistaCanvas.height, completed, time);
    this.vistaTexture.needsUpdate = true;
  }

  update(dt: number, time: number, yaw: number, completed: readonly SetId[], reducedMotion: boolean): void {
    this.feet.rotation.y = yaw;

    const key = completed.join(',');
    this.vistaTimer -= dt;
    if (key !== this.vistaKey || (!reducedMotion && this.vistaTimer <= 0)) {
      this.vistaKey = key;
      this.vistaTimer = 0.25;
      this.paintVistaNow(completed, reducedMotion ? 0 : time);
    }

    if (!reducedMotion) {
      const pos = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = this.dustBase[i] + Math.sin(time * 0.21 + i) * 0.12;
        arr[i + 1] = this.dustBase[i + 1] + Math.sin(time * 0.16 + i * 1.7) * 0.18;
      }
      pos.needsUpdate = true;
      // 고양이 숨쉬기
      this.cat.scale.y = 1 + Math.sin(time * 1.6) * 0.012;
    }
  }
}
