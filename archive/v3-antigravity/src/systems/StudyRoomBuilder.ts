import * as THREE from 'three';
import {
  PANORAMA_SETS,
  type PanoramaSetId,
} from '../data/bookCatalog';
import { SpineArtGenerator } from '../procedural/SpineArtGenerator';
import { BOOKCASE_SPACING } from './CameraRig';

export interface ShelfSlotAnchor {
  bookcaseIndex: number; // 0=cafe, 1=post, 2=seorak, 3=free-color
  setId: PanoramaSetId | null;
  volume: number; // 1..N for sets, 0..11 for color studio
  row: number; // 0=bottom, 1=mid, 2=top
  position: THREE.Vector3;
  width: number;
  height: number;
  depth: number;
}

export interface LivingOverlayEntry {
  setId: PanoramaSetId;
  bookcaseIndex: number;
  mesh: THREE.Mesh;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  active: boolean;
  unified: boolean;
  editionId: string;
  alpha: number;
}

export interface BookcaseMeta {
  index: number;
  title: string;
  subtitle: string;
  setId: PanoramaSetId | null;
  group: THREE.Group;
  frameHalo: THREE.Mesh;
  hitbox: THREE.Mesh;
  baseZ: number;
}

/**
 * Dual-Zone Cozy Neo-2.5D 3D Environment matching both user reference shots:
 * - Zone A (z = 5.2): Reference Shot #1 Floor Pickup Arena!
 *   Herringbone wood floor, woven vintage rug, cozy slippers under camera feet,
 *   360° surrounding room bookcases, sleeping cat, coffee cup tray, and scattered floor books!
 * - Zone B (z = -1.55, x = 0, 2.65, 5.30, 7.95): Reference Shot #2 + Phone App Switcher!
 *   4 real 3D wooden bookcases side-by-side (Cafe / Post / Seorak / Color Studio),
 *   each with trailing ivy pot, mugs, mini vases, brass bookends, step ladder, and live spine panoramas!
 */
export class StudyRoomBuilder {
  public readonly root = new THREE.Group();
  public readonly bookcases: BookcaseMeta[] = [];
  public readonly shelfAnchors: ShelfSlotAnchor[] = [];
  public readonly livingOverlays = new Map<PanoramaSetId, LivingOverlayEntry>();

  public readonly slippersGroup = new THREE.Group();
  public ghostSlotMesh!: THREE.Mesh;

  private readonly windowCanvas: HTMLCanvasElement;
  private readonly windowTexture: THREE.CanvasTexture;
  private readonly dustPoints: THREE.Points;
  private readonly bloomParticles: THREE.Points;
  private readonly bloomVel: Float32Array;
  private bloomParticleLife = 0;

  constructor(private readonly art: SpineArtGenerator) {
    this.windowCanvas = document.createElement('canvas');
    this.windowCanvas.width = 256;
    this.windowCanvas.height = 384;
    this.windowTexture = new THREE.CanvasTexture(this.windowCanvas);
    this.windowTexture.colorSpace = THREE.SRGBColorSpace;
    this.art.renderWindowVista(this.windowCanvas, new Set(), 0);
    this.windowTexture.needsUpdate = true;

    this.buildFloorPickupRoom();
    this.buildBookcaseGallery();

    this.dustPoints = this.createDustMotes();
    this.root.add(this.dustPoints);

    const bp = this.createBloomParticles();
    this.bloomParticles = bp.points;
    this.bloomVel = bp.vel;
    this.root.add(this.bloomParticles);

    const ghostGeo = new THREE.BoxGeometry(0.14, 0.31, 0.22);
    const ghostMat = new THREE.MeshBasicMaterial({
      color: '#ffd978',
      transparent: true,
      opacity: 0.42,
    });
    this.ghostSlotMesh = new THREE.Mesh(ghostGeo, ghostMat);
    this.ghostSlotMesh.visible = false;
    this.root.add(this.ghostSlotMesh);
  }

  /** Reference Shot #1: Warm herringbone floor, woven rug, slippers, 360° cozy room surround */
  private buildFloorPickupRoom(): void {
    const floorGroup = new THREE.Group();
    floorGroup.position.set(0, 0, 5.2);
    this.root.add(floorGroup);

    // Herringbone wooden floor spanning 360° around the player
    const herringTex = this.art.createHerringboneFloorTexture();
    herringTex.repeat.set(4.5, 4.5);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(8.5, 8.5),
      new THREE.MeshStandardMaterial({ map: herringTex, roughness: 0.78 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floorGroup.add(floor);

    // Central vintage woven Persian rug
    const rugTex = this.art.createRugTexture();
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(2.65, 2.05),
      new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.94 }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.005, 0);
    rug.receiveShadow = true;
    floorGroup.add(rug);

    // Side mini rugs
    for (const [rx, rz, rot] of [
      [-1.7, -0.6, 0.2],
      [1.75, -0.45, -0.18],
    ] as const) {
      const mini = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 0.82),
        new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.94 }),
      );
      mini.rotation.set(-Math.PI / 2, 0, rot);
      mini.position.set(rx, 0.004, rz);
      floorGroup.add(mini);
    }

    // Cozy knitted slippers right beneath the player's feet (rotates with floorYaw!)
    this.slippersGroup.position.set(0, 0.02, 5.2);
    const slipperMat = new THREE.MeshStandardMaterial({ color: '#b57b4c', roughness: 0.9 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#f3e5cc', roughness: 0.92 });
    const sockMat = new THREE.MeshStandardMaterial({ color: '#e6d6b8', roughness: 0.95 });

    for (const sx of [-0.09, 0.09]) {
      const foot = new THREE.Group();
      foot.position.set(sx, 0, -0.42); // clearly visible above the bottom context buttons just like Ref #1!
      const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.12, 6, 12), slipperMat);
      shoe.rotation.x = Math.PI / 2;
      shoe.scale.set(1.0, 1.0, 0.58);
      shoe.position.y = 0.028;
      foot.add(shoe);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 8, 16), trimMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.052, 0.045);
      foot.add(collar);

      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.09, 12), sockMat);
      ankle.position.set(0, 0.08, 0.055);
      foot.add(ankle);

      this.slippersGroup.add(foot);
    }
    this.root.add(this.slippersGroup);

    // 360° perimeter cozy room props (perimeter low bookcases, sleeping cat, coffee mug, cushion chair)
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.art.createWoodTexture('#b88352', '#7a502c'),
      roughness: 0.72,
    });
    const perimeterAngles = [0.35, 1.15, 2.25, 3.55, 4.75, 5.55];
    for (const a of perimeterAngles) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.72, 0.34), woodMat);
      shelf.position.set(Math.sin(a) * 2.55, 0.36, Math.cos(a) * 2.55);
      shelf.lookAt(0, 0.36, 0);
      shelf.castShadow = true;
      floorGroup.add(shelf);
    }

    // Cozy sleeping cat curled in the corner (Ref #1 top-right)
    const catTex = this.art.createCatBillboardTexture();
    const floorCat = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.55),
      new THREE.MeshBasicMaterial({ map: catTex, transparent: true, alphaTest: 0.12 }),
    );
    floorCat.rotation.x = -Math.PI / 2;
    floorCat.position.set(1.55, 0.02, -1.25);
    floorGroup.add(floorCat);

    // Warm coffee mug on wooden tray
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.025, 0.28), woodMat);
    tray.position.set(1.45, 0.02, 0.95);
    floorGroup.add(tray);
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.048, 0.09, 14),
      new THREE.MeshStandardMaterial({ color: '#f6ecd8', roughness: 0.5 }),
    );
    mug.position.set(1.48, 0.075, 0.92);
    floorGroup.add(mug);

    // Soft armchair cushion on left edge
    const cushion = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.32, 0.68),
      new THREE.MeshStandardMaterial({ color: '#dfbe8f', roughness: 0.92 }),
    );
    cushion.position.set(-1.72, 0.16, 1.05);
    cushion.rotation.y = 0.35;
    floorGroup.add(cushion);
  }

  /** Reference Shot #2 + Phone App Switcher: 4 real 3D wooden bookcases side-by-side */
  private buildBookcaseGallery(): void {
    const galleryFloorTex = this.art.createWoodTexture('#bd8c5a', '#805630');
    galleryFloorTex.repeat.set(8, 3);
    const gFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 6),
      new THREE.MeshStandardMaterial({ map: galleryFloorTex, roughness: 0.78 }),
    );
    gFloor.rotation.x = -Math.PI / 2;
    gFloor.position.set(4.0, 0, -0.5);
    gFloor.receiveShadow = true;
    this.root.add(gFloor);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#efe6d5', roughness: 0.92 });
    const gWall = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.6), wallMat);
    gWall.position.set(4.0, 1.8, -1.98);
    gWall.receiveShadow = true;
    this.root.add(gWall);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.55, 0.04),
      new THREE.MeshStandardMaterial({ color: '#6b8270', roughness: 0.75 }),
    );
    trim.position.set(4.0, 0.275, -1.95);
    this.root.add(trim);

    const birchTex = this.art.createWoodTexture('#d8b182', '#9c7042');
    const woodMat = new THREE.MeshStandardMaterial({ map: birchTex, roughness: 0.66, metalness: 0.04 });
    const backMat = new THREE.MeshStandardMaterial({ color: '#8f653f', roughness: 0.85 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d7a84e', roughness: 0.32, metalness: 0.72 });
    const vaseTex = this.art.createVaseBillboardTexture();
    const catTex = this.art.createCatBillboardTexture();

    const configs: Array<{
      index: number;
      title: string;
      subtitle: string;
      setId: PanoramaSetId | null;
      accentHex: string;
    }> = [
      {
        index: 0,
        title: '① 심야 다방 책장',
        subtitle: '4권 · 별이 내리는 심야 다방',
        setId: 'cafe',
        accentHex: '#e7b44b',
      },
      {
        index: 1,
        title: '② 달빛 우체국 책장',
        subtitle: '6권 · 항구/산림 판본 파노라마',
        setId: 'post',
        accentHex: '#5a8ec4',
      },
      {
        index: 2,
        title: '③ 설악산 사계 책장',
        subtitle: '8권 · 단풍/설경 대파노라마',
        setId: 'seorak',
        accentHex: '#d96846',
      },
      {
        index: 3,
        title: '④ 자유 색채 책장',
        subtitle: '일반 단행본 정리 · 책갈피 파밍',
        setId: null,
        accentHex: '#648770',
      },
    ];

    const plankYs = [0.76, 1.22, 1.68];

    for (const cfg of configs) {
      const cx = cfg.index * BOOKCASE_SPACING;
      const baseZ = -1.62;
      const bcGroup = new THREE.Group();
      bcGroup.position.set(cx, 0, baseZ);
      this.root.add(bcGroup);

      const shelfW = 1.62;
      const shelfD = 0.34;
      const shelfH = 2.26;

      // Backboard + sides + crown + plinth
      const back = new THREE.Mesh(new THREE.BoxGeometry(shelfW, shelfH, 0.03), backMat);
      back.position.set(0, shelfH / 2, -shelfD / 2);
      back.receiveShadow = true;
      bcGroup.add(back);

      for (const sx of [-shelfW / 2, shelfW / 2]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, shelfH, shelfD), woodMat);
        side.position.set(sx, shelfH / 2, 0);
        side.castShadow = true;
        side.receiveShadow = true;
        bcGroup.add(side);
      }

      const crown = new THREE.Mesh(new THREE.BoxGeometry(shelfW + 0.1, 0.08, shelfD + 0.06), woodMat);
      crown.position.set(0, shelfH + 0.02, 0.01);
      bcGroup.add(crown);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(shelfW + 0.06, 0.14, shelfD + 0.04), woodMat);
      plinth.position.set(0, 0.07, 0);
      bcGroup.add(plinth);

      for (const py of [0.34, ...plankYs]) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(shelfW, 0.04, shelfD), woodMat);
        plank.position.set(0, py, 0);
        plank.castShadow = true;
        plank.receiveShadow = true;
        bcGroup.add(plank);
      }

      // Cozy trailing ivy pot on top-left of every bookcase (Ref #2 signature charm!)
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.07, 0.12, 12),
        new THREE.MeshStandardMaterial({ color: '#c47c55', roughness: 0.8 }),
      );
      pot.position.set(-0.52, shelfH + 0.12, 0.02);
      bcGroup.add(pot);

      const leafMat = new THREE.MeshStandardMaterial({ color: '#5b8a58', roughness: 0.78 });
      for (let l = 0; l < 6; l++) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), leafMat);
        leaf.scale.set(1.2, 0.7, 0.9);
        leaf.position.set(-0.52 + (l - 2.5) * 0.065, shelfH + 0.16 - (l % 3) * 0.05, 0.09);
        bcGroup.add(leaf);
      }

      // Cozy ceramic vase or mug prop on upper/lower shelf
      const vaseMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.2, 0.3),
        new THREE.MeshBasicMaterial({ map: vaseTex, transparent: true, alphaTest: 0.12 }),
      );
      vaseMesh.position.set(0.56, plankYs[2] + 0.02 + 0.15, 0.02);
      bcGroup.add(vaseMesh);

      if (cfg.index === 0) {
        // Cat manager sitting atop bookcase #0
        const catTop = new THREE.Mesh(
          new THREE.PlaneGeometry(0.36, 0.36),
          new THREE.MeshBasicMaterial({ map: catTex, transparent: true, alphaTest: 0.12 }),
        );
        catTop.position.set(0.46, shelfH + 0.22, 0.02);
        bcGroup.add(catTop);
      }

      // Step ladder peeking at the bottom center of each bookcase (Ref #2!)
      const ladder = new THREE.Group();
      ladder.position.set(0.0, 0, 0.56);
      for (const lx of [-0.22, 0.22]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.58, 0.045), woodMat);
        rail.position.set(lx, 0.29, 0);
        rail.rotation.x = -0.14;
        ladder.add(rail);
      }
      for (const [sy, sz] of [
        [0.16, 0.02],
        [0.34, -0.01],
        [0.52, -0.04],
      ] as const) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.025, 0.13), woodMat);
        step.position.set(0, sy, sz);
        ladder.add(step);
      }
      bcGroup.add(ladder);

      // Carousel focus halo frame (glows when this bookcase is selected in Phone App Switcher!)
      const frameHalo = new THREE.Mesh(
        new THREE.PlaneGeometry(shelfW + 0.24, shelfH + 0.24),
        new THREE.MeshBasicMaterial({
          color: cfg.accentHex,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        }),
      );
      frameHalo.position.set(0, shelfH / 2, -shelfD / 2 - 0.02);
      bcGroup.add(frameHalo);

      // Invisible clickable hitbox for tapping a bookcase card in Carousel mode
      const hitbox = new THREE.Mesh(
        new THREE.BoxGeometry(shelfW + 0.1, shelfH + 0.1, 0.45),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitbox.position.set(0, shelfH / 2, 0);
      hitbox.userData = { interactType: 'bookcase-card', bookcaseIndex: cfg.index };
      bcGroup.add(hitbox);

      // Brass bookend on main shelf
      const bookend = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.15, 0.15), brassMat);
      bookend.position.set(0.64, plankYs[1] + 0.02 + 0.075, 0.02);
      bcGroup.add(bookend);

      this.bookcases.push({
        index: cfg.index,
        title: cfg.title,
        subtitle: cfg.subtitle,
        setId: cfg.setId,
        group: bcGroup,
        frameHalo,
        hitbox,
        baseZ,
      });

      // Register slot anchors for this bookcase
      if (cfg.setId) {
        const set = PANORAMA_SETS[cfg.setId];
        const plankTopY = plankYs[1] + 0.02; // Eye-level center row (y = 1.24)
        const totalSpan = set.totalVolumes * set.bookWidth;
        const startX = cx - totalSpan / 2 + set.bookWidth / 2;

        for (let v = 1; v <= set.totalVolumes; v++) {
          this.shelfAnchors.push({
            bookcaseIndex: cfg.index,
            setId: cfg.setId,
            volume: v,
            row: 1,
            position: new THREE.Vector3(startX + (v - 1) * set.bookWidth, plankTopY, baseZ + 0.03),
            width: set.bookWidth,
            height: set.bookHeight,
            depth: set.bookDepth,
          });
        }

        // Living Spine Overlay on this bookcase!
        const ovCanvas = document.createElement('canvas');
        ovCanvas.width = set.totalVolumes * 128;
        ovCanvas.height = 512;
        const ovTex = new THREE.CanvasTexture(ovCanvas);
        ovTex.colorSpace = THREE.SRGBColorSpace;
        const ovMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(totalSpan + 0.004, set.bookHeight + 0.004),
          new THREE.MeshBasicMaterial({ map: ovTex, transparent: true, opacity: 0 }),
        );
        const centerX = startX + ((set.totalVolumes - 1) * set.bookWidth) / 2;
        ovMesh.position.set(centerX, plankTopY + set.bookHeight / 2, baseZ + 0.03 + set.bookDepth / 2 + 0.003);
        ovMesh.visible = false;
        this.root.add(ovMesh);

        this.livingOverlays.set(cfg.setId, {
          setId: cfg.setId,
          bookcaseIndex: cfg.index,
          mesh: ovMesh,
          canvas: ovCanvas,
          texture: ovTex,
          active: false,
          unified: false,
          editionId: set.editions[0].id,
          alpha: 0,
        });
      } else {
        // Bookcase #3: Free Color Studio (12 slots across 2 rows of 6)
        const slotW = 0.135;
        for (let rowIdx = 0; rowIdx < 2; rowIdx++) {
          const plankTopY = plankYs[rowIdx === 0 ? 1 : 0] + 0.02;
          const startX = cx - (5 * slotW) / 2;
          for (let col = 0; col < 6; col++) {
            this.shelfAnchors.push({
              bookcaseIndex: 3,
              setId: null,
              volume: rowIdx * 6 + col,
              row: rowIdx === 0 ? 1 : 0,
              position: new THREE.Vector3(startX + col * slotW, plankTopY, baseZ + 0.03),
              width: slotW,
              height: 0.3,
              depth: 0.21,
            });
          }
        }
      }
    }

    // Window showing "Beyond the Shelf" living world vista beside Bookcase #0!
    const winGroup = new THREE.Group();
    winGroup.position.set(1.32, 1.44, -1.94);
    this.root.add(winGroup);

    const vista = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 1.32),
      new THREE.MeshBasicMaterial({ map: this.windowTexture }),
    );
    winGroup.add(vista);

    const frameMat = new THREE.MeshStandardMaterial({ color: '#c49b6c', roughness: 0.65 });
    for (const [fx, fy, fw, fh] of [
      [0, 0.68, 0.78, 0.06],
      [0, -0.68, 0.78, 0.06],
      [-0.36, 0, 0.06, 1.42],
      [0.36, 0, 0.06, 1.42],
      [0, 0, 0.7, 0.03],
    ] as const) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.07), frameMat);
      bar.position.set(fx, fy, 0.02);
      winGroup.add(bar);
    }
  }

  private createDustMotes(): THREE.Points {
    const count = 80;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = ((i * 73) % 100) / 100 * 10 - 1.5;
      positions[i * 3 + 1] = 0.4 + ((i * 41) % 100) / 100 * 2.2;
      positions[i * 3 + 2] = ((i * 59) % 100) / 100 * 8 - 1.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#fff1c9',
      size: 0.022,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  private createSparkleSpriteTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 252, 232, 1)');
    g.addColorStop(0.35, 'rgba(255, 224, 130, 0.85)');
    g.addColorStop(1, 'rgba(255, 224, 130, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(255, 255, 245, 0.95)';
    ctx.beginPath();
    ctx.moveTo(32, 6);
    ctx.lineTo(36, 28);
    ctx.lineTo(58, 32);
    ctx.lineTo(36, 36);
    ctx.lineTo(32, 58);
    ctx.lineTo(28, 36);
    ctx.lineTo(6, 32);
    ctx.lineTo(28, 28);
    ctx.closePath();
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createBloomParticles(): { points: THREE.Points; vel: Float32Array } {
    const count = 48;
    const positions = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#ffe48f',
      map: this.createSparkleSpriteTexture(),
      size: 0.062,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.visible = false;
    return { points, vel };
  }

  public triggerBloomParticles(center: THREE.Vector3, colorHex: string): void {
    const pos = this.bloomParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
    const mat = this.bloomParticles.material as THREE.PointsMaterial;
    mat.color.set(colorHex);
    mat.opacity = 0.95;
    this.bloomParticles.visible = true;
    this.bloomParticleLife = 3.2;

    for (let i = 0; i < pos.count; i++) {
      const a = (i / pos.count) * Math.PI * 2;
      pos.setXYZ(
        i,
        center.x + Math.cos(a) * 0.35 * ((i % 5) / 4),
        center.y + ((i % 7) - 3) * 0.05,
        center.z + 0.14,
      );
      this.bloomVel[i * 3] = Math.cos(a) * (0.08 + (i % 4) * 0.04);
      this.bloomVel[i * 3 + 1] = 0.06 + (i % 5) * 0.04;
      this.bloomVel[i * 3 + 2] = 0.12 + (i % 3) * 0.06;
    }
    pos.needsUpdate = true;
  }

  public activateLivingOverlay(
    setId: PanoramaSetId,
    editionId: string,
    unified: boolean,
    immediate = false,
  ): void {
    const entry = this.livingOverlays.get(setId);
    if (!entry) return;
    entry.active = true;
    entry.unified = unified;
    entry.editionId = editionId;
    entry.mesh.visible = true;
    if (immediate) {
      entry.alpha = 1;
      (entry.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
    }
    this.art.renderPanoramaToCanvas(entry.canvas, setId, editionId, 0.8, unified);
    entry.texture.needsUpdate = true;
  }

  public deactivateLivingOverlay(setId: PanoramaSetId): void {
    const entry = this.livingOverlays.get(setId);
    if (!entry) return;
    entry.active = false;
    entry.alpha = 0;
    entry.mesh.visible = false;
  }

  public update(
    delta: number,
    elapsed: number,
    completedSets: Set<PanoramaSetId>,
    floorYaw: number,
    inCarousel: boolean,
    carouselFloat: number,
    reducedMotion: boolean,
  ): void {
    // Rotate player's cozy slippers directly with floor Yaw!
    this.slippersGroup.rotation.y = floorYaw;

    // Phone App Switcher 3D Card Focus effect (focused bookcase gently pops forward!)
    for (const bc of this.bookcases) {
      const dist = Math.abs(carouselFloat - bc.index);
      const focus = inCarousel ? Math.max(0, 1 - dist * 1.15) : 0;
      const targetZ = bc.baseZ + focus * 0.26;
      bc.group.position.z = THREE.MathUtils.lerp(bc.group.position.z, targetZ, 1 - Math.exp(-delta * 14));
      (bc.frameHalo.material as THREE.MeshBasicMaterial).opacity = inCarousel ? focus * 0.34 : 0;
    }

    // Update Living Panorama Canvases
    for (const entry of this.livingOverlays.values()) {
      if (!entry.active) continue;
      entry.alpha = Math.min(1, entry.alpha + delta * 2.4);
      (entry.mesh.material as THREE.MeshBasicMaterial).opacity = entry.alpha;
      if (!reducedMotion) {
        this.art.renderPanoramaToCanvas(entry.canvas, entry.setId, entry.editionId, elapsed, entry.unified);
        entry.texture.needsUpdate = true;
      }
    }

    // Sync "Beyond the Shelf" Window Vista
    if (!reducedMotion && Math.floor(elapsed * 8) !== Math.floor((elapsed - delta) * 8)) {
      this.art.renderWindowVista(this.windowCanvas, completedSets, elapsed);
      this.windowTexture.needsUpdate = true;
    }

    // Dust motes
    if (!reducedMotion) {
      const pos = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + delta * 0.022;
        if (y > 2.65) y = 0.45;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    // Bloom sparkle particles
    if (this.bloomParticleLife > 0) {
      this.bloomParticleLife = Math.max(0, this.bloomParticleLife - delta);
      const pos = this.bloomParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        this.bloomVel[i * 3 + 1] -= delta * 0.16;
        pos.setXYZ(
          i,
          pos.getX(i) + this.bloomVel[i * 3] * delta,
          pos.getY(i) + this.bloomVel[i * 3 + 1] * delta,
          pos.getZ(i) + this.bloomVel[i * 3 + 2] * delta,
        );
      }
      pos.needsUpdate = true;
      (this.bloomParticles.material as THREE.PointsMaterial).opacity = Math.min(0.95, this.bloomParticleLife / 1.5);
      if (this.bloomParticleLife <= 0) this.bloomParticles.visible = false;
    }
  }
}
