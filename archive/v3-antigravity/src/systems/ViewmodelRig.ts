import * as THREE from 'three';
import type { BookSpec } from '../data/bookCatalog';
import { SpineArtGenerator } from '../procedural/SpineArtGenerator';
import type { CameraMode } from './CameraRig';

export type CozyToolTier = 1 | 2 | 3 | 4 | 5;

export interface CozyToolInfo {
  tier: CozyToolTier;
  name: string;
  shortLabel: string;
  description: string;
  cost: number;
}

export const COZY_TOOLS: CozyToolInfo[] = [
  {
    tier: 1,
    name: '포근한 손 정리 (기본 5권)',
    shortLabel: '기본손',
    description: '디톡스 수동 정리 · 왼손에 최대 5권 적재',
    cost: 0,
  },
  {
    tier: 2,
    name: '10권 팔뚝 스택',
    shortLabel: '10권스택',
    description: '왼손 적재량 10권 확장 + 색/크기 정리 수익 +40%',
    cost: 60,
  },
  {
    tier: 3,
    name: '클리커 연속 줍기 (3권씩)',
    shortLabel: '연속줍기',
    description: '[가까운 책 줍기] 1탭당 3권씩 연속으로 왼손에 적재!',
    cost: 140,
  },
  {
    tier: 4,
    name: '판본 통일 스왑 집게',
    shortLabel: '판본교체',
    description: '같은 지역 판본으로 전권 통일 교체 & 추가 연출',
    cost: 280,
  },
  {
    tier: 5,
    name: '원탭 책장 일괄 정리',
    shortLabel: '일괄정리',
    description: '[오른손 책 꽂기] 1탭으로 해당 책장 책 전부 한 번에 정리!',
    cost: 520,
  },
];

/**
 * Reference Shot #2 Signature 1st-Person Dual-Hand Viewmodel:
 * - Left hand (bottom-left, cozy mustard knit sleeve): holds the actual vertical stack
 *   of 3D books picked up from the floor, showing each book's real color, cover & bookmark ribbon!
 * - Right hand (bottom-right, mustard knit sleeve): holds the active top book tilted toward
 *   the bookcase ready to slide into a slot!
 */
export class ViewmodelRig {
  public readonly group = new THREE.Group();

  private readonly leftArmGroup = new THREE.Group();
  private readonly leftStackContainer = new THREE.Group();
  private readonly rightArmGroup = new THREE.Group();
  private readonly rightHeldContainer = new THREE.Group();

  private activeTier: CozyToolTier = 1;
  private recoil = 0;
  private scoopPulse = 0;
  private bobTime = 0;
  private currentMode: CameraMode = 'floor';

  constructor() {
    this.buildArms();
    this.group.add(this.leftArmGroup);
    this.group.add(this.rightArmGroup);
  }

  private buildArms(): void {
    const knitMat = new THREE.MeshStandardMaterial({ color: '#cfa042', roughness: 0.92 });
    const cuffMat = new THREE.MeshStandardMaterial({ color: '#b88830', roughness: 0.95 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#f2ccb0', roughness: 0.72 });

    // Left forearm & supporting palm (tucked inside 9:16 portrait frame just like Ref #2!)
    const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.28, 12), knitMat);
    lSleeve.rotation.set(0.95, 0, -0.3);
    lSleeve.position.set(-0.15, -0.34, -0.44);
    this.leftArmGroup.add(lSleeve);

    const lCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.048, 12), cuffMat);
    lCuff.rotation.set(0.95, 0, -0.3);
    lCuff.position.set(-0.125, -0.255, -0.53);
    this.leftArmGroup.add(lCuff);

    const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.028, 0.11), skinMat);
    lPalm.position.set(-0.105, -0.23, -0.58);
    lPalm.rotation.y = 0.24;
    this.leftArmGroup.add(lPalm);

    // Book stack rests right on left palm (clearly visible inside 390px portrait!)
    this.leftStackContainer.position.set(-0.105, -0.21, -0.60);
    this.leftStackContainer.rotation.set(0.08, 0.36, -0.04);
    this.leftArmGroup.add(this.leftStackContainer);

    // Right forearm & holding hand (bottom-right, reaching toward shelf!)
    const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.26, 12), knitMat);
    rSleeve.rotation.set(1.02, 0, 0.36);
    rSleeve.position.set(0.18, -0.24, -0.44);
    this.rightArmGroup.add(rSleeve);

    const rCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.046, 12), cuffMat);
    rCuff.rotation.set(1.02, 0, 0.36);
    rCuff.position.set(0.145, -0.17, -0.53);
    this.rightArmGroup.add(rCuff);

    const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.038, 0.072), skinMat);
    rHand.position.set(0.125, -0.14, -0.58);
    rHand.rotation.set(0.18, -0.32, 0.22);
    this.rightArmGroup.add(rHand);

    // Active top book held upright in right hand (Ref #2 signature pose!)
    this.rightHeldContainer.position.set(0.088, -0.09, -0.60);
    this.rightHeldContainer.rotation.set(0.16, -0.48, 0.14);
    this.rightArmGroup.add(this.rightHeldContainer);
  }

  /** Rebuilds the visual 3D stack in left hand + active book in right hand */
  public syncHandStack(handStack: BookSpec[], art: SpineArtGenerator): void {
    // Clear existing meshes
    while (this.leftStackContainer.children.length > 0) {
      this.leftStackContainer.remove(this.leftStackContainer.children[0]);
    }
    while (this.rightHeldContainer.children.length > 0) {
      this.rightHeldContainer.remove(this.rightHeldContainer.children[0]);
    }

    if (handStack.length === 0) {
      this.rightArmGroup.visible = false;
      return;
    }

    const activeBook = handStack[handStack.length - 1];
    const remainingStack = handStack.slice(0, Math.max(0, handStack.length - 1));

    const pagesMat = new THREE.MeshStandardMaterial({ color: '#f6eed9', roughness: 0.88 });
    const ribbonMat = new THREE.MeshStandardMaterial({ color: '#d45a46', roughness: 0.6 });

    // Build vertical stack on left palm (up to 8 visible stacked books)
    const visibleStack = remainingStack.slice(-8);
    let yCursor = 0;
    visibleStack.forEach((spec, idx) => {
      const thick = 0.02 + (idx % 2) * 0.003;
      const bw = 0.125 + (idx % 3) * 0.006;
      const bd = 0.16;
      const coverMat = new THREE.MeshStandardMaterial({
        map: art.getCoverTexture(spec),
        roughness: 0.65,
      });
      const spineMat = new THREE.MeshStandardMaterial({
        map: art.getSpineTexture(spec, false),
        roughness: 0.6,
      });
      // Stacked flat: top/bottom cover, front/left spine, right/back pages
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(bw, thick, bd),
        [pagesMat, spineMat, coverMat, coverMat, pagesMat, spineMat],
      );
      mesh.position.set(((idx * 17) % 5 - 2) * 0.004, yCursor + thick / 2, 0);
      mesh.rotation.y = ((idx * 13) % 7 - 3) * 0.03;
      this.leftStackContainer.add(mesh);

      // Cute bookmark ribbon peeking out
      if (idx % 2 === 0) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.004, 0.036), ribbonMat);
        rib.position.set(bw / 2 + 0.008, yCursor + thick / 2, 0.04);
        this.leftStackContainer.add(rib);
      }
      yCursor += thick + 0.002;
    });

    // Build active book held upright in right hand (just like Ref #2!)
    const activeCover = new THREE.MeshStandardMaterial({
      map: art.getCoverTexture(activeBook),
      roughness: 0.58,
    });
    const activeSpine = new THREE.MeshStandardMaterial({
      map: art.getSpineTexture(activeBook, true),
      roughness: 0.52,
    });
    const heldMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.115, 0.155, 0.028),
      [pagesMat, activeSpine, pagesMat, pagesMat, activeCover, activeCover],
    );
    this.rightHeldContainer.add(heldMesh);
    this.rightArmGroup.visible = true;
  }

  public setMode(mode: CameraMode): void {
    this.currentMode = mode;
    const showHands = mode === 'shelf' || mode === 'floor' || mode === 'carousel';
    this.group.visible = showHands;
  }

  public setTier(tier: CozyToolTier): void {
    this.activeTier = tier;
  }

  public getTier(): CozyToolTier {
    return this.activeTier;
  }

  public getMaxStackCapacity(): number {
    if (this.activeTier >= 5) return 16;
    if (this.activeTier >= 2) return 10;
    return 5;
  }

  public triggerPlaceRecoil(): void {
    this.recoil = 1;
  }

  public triggerScoopPulse(): void {
    this.scoopPulse = 1;
  }

  public update(delta: number, strafeSpeed: number, reducedMotion: boolean): void {
    this.recoil = Math.max(0, this.recoil - delta * 5.8);
    this.scoopPulse = Math.max(0, this.scoopPulse - delta * 6.5);

    if (!reducedMotion) {
      this.bobTime += delta * (1.8 + Math.min(7, Math.abs(strafeSpeed) * 4));
    }

    const bobY = reducedMotion ? 0 : Math.sin(this.bobTime) * 0.006;

    // Position left stack cleanly depending on mode
    if (this.currentMode === 'floor') {
      // Lower & tucked slightly left so the floor slippers & books are fully open
      this.leftArmGroup.position.set(-0.08, -0.09 + Math.sin(this.scoopPulse * Math.PI) * 0.04 + bobY, 0.04);
      this.rightArmGroup.position.set(0.12, -0.18 + bobY, 0.08);
    } else if (this.currentMode === 'carousel') {
      // Tucked low while swiping through the 4 bookcases like phone recent apps
      this.leftArmGroup.position.set(-0.04, -0.11 + bobY, 0.05);
      this.rightArmGroup.position.set(0.06, -0.12 + bobY, 0.05);
    } else {
      // Ref #2 Shelf Placement Pose: Left stack + Right hand prominently ready!
      const thrustZ = -Math.sin(this.recoil * Math.PI) * 0.14;
      const thrustY = Math.sin(this.recoil * Math.PI) * 0.04;
      this.leftArmGroup.position.set(0, bobY + Math.sin(this.scoopPulse * Math.PI) * 0.025, 0);
      this.rightArmGroup.position.set(0, bobY + thrustY, thrustZ);
    }
  }
}
