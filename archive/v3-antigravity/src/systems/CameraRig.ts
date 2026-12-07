import * as THREE from 'three';

export type CameraMode = 'floor' | 'carousel' | 'shelf' | 'bloom';

export const BOOKCASE_SPACING = 2.12;
export const BOOKCASE_COUNT = 4; // 0=설악산(산·계곡·계절), 1=심야다방, 2=달빛우체국, 3=색·크기 정리 책장

/**
 * 1st-Person Camera Rig focused on Dotori's vision:
 * - 'floor': Locked downward Pitch (-56°), fast responsive 360° Yaw touch spin with momentum
 *   AND crisp 90° clicker snap buttons so players never feel forced to drag!
 * - 'carousel': Phone App Switcher (최근 앱 목록) style 3D horizontal bookcase carousel.
 * - 'shelf': Locked Pitch 0° with Ladder X/Y movement (step up/down 3 shelf tiers & slide left/right).
 * - 'bloom': Close-up panorama showcase when a full set's spine art connects!
 */
export class CameraRig {
  public mode: CameraMode = 'floor';
  public floorYaw = 0;
  public targetFloorYaw = 0;
  private floorYawVel = 0;

  public activeBookcase = 0; // 0..3
  public carouselIndexFloat = 0;
  public targetCarouselIndex = 0;
  public shelfRow = 1; // 0=bottom, 1=mid, 2=top (Ladder Y movement)
  public shelfPanX = 0; // Ladder X movement within shelf
  public strafeSpeed = 0;

  private currentPos = new THREE.Vector3(0, 1.72, 5.2);
  private targetPos = new THREE.Vector3(0, 1.72, 5.2);
  private currentPitch = -THREE.MathUtils.degToRad(56);
  private targetPitch = -THREE.MathUtils.degToRad(56);
  private currentYaw = 0;
  private targetYaw = 0;

  private fov = 70;
  private targetFov = 70;
  private stepBounce = 0;
  private stepBounceVel = 0;
  private trauma = 0;
  private bloomScanT = 0;

  constructor(private readonly camera: THREE.PerspectiveCamera) {
    this.camera.rotation.order = 'YXZ';
    this.setMode('floor', true);
  }

  public setMode(next: CameraMode, immediate = false): void {
    this.mode = next;
    this.floorYawVel = 0;

    if (next === 'floor') {
      this.targetPitch = -THREE.MathUtils.degToRad(56);
      this.targetYaw = this.targetFloorYaw;
      this.targetFov = 70;
    } else if (next === 'carousel') {
      this.targetPitch = 0;
      this.targetYaw = 0;
      this.targetFov = 74;
      this.targetCarouselIndex = this.activeBookcase;
    } else if (next === 'shelf') {
      this.targetPitch = 0;
      this.targetYaw = 0;
      this.targetFov = 62;
      this.shelfPanX = 0;
    } else if (next === 'bloom') {
      this.targetPitch = 0;
      this.targetYaw = 0;
      this.targetFov = 54;
      this.bloomScanT = 0;
    }

    this.recomputeTargetPos();
    if (immediate) {
      this.carouselIndexFloat = this.targetCarouselIndex;
      this.floorYaw = this.targetFloorYaw;
      this.currentPos.copy(this.targetPos);
      this.currentPitch = this.targetPitch;
      this.currentYaw = this.targetYaw;
      this.fov = this.targetFov;
      this.applyToCamera();
    }
  }

  /** Responsive touch spin + velocity tracking for silky inertia fling */
  public rotateFloorYaw(deltaRad: number, addVelocity = false): void {
    this.targetFloorYaw += deltaRad;
    if (addVelocity) {
      this.floorYawVel = deltaRad * 28;
    } else {
      this.floorYawVel = 0;
    }
    if (this.mode === 'floor') {
      this.targetYaw = this.targetFloorYaw;
    }
  }

  /** Clicker-friendly crisp 90-degree turn button */
  public snapFloorYaw90(direction: -1 | 1): void {
    this.floorYawVel = 0;
    this.targetFloorYaw += direction * (Math.PI / 2);
    if (this.mode === 'floor') {
      this.targetYaw = this.targetFloorYaw;
    }
  }

  public nudgeCarousel(deltaIndex: number): void {
    this.targetCarouselIndex = THREE.MathUtils.clamp(
      this.targetCarouselIndex + deltaIndex,
      -0.25,
      BOOKCASE_COUNT - 0.75,
    );
  }

  public snapCarouselToNearest(): number {
    const snapped = THREE.MathUtils.clamp(
      Math.round(this.targetCarouselIndex),
      0,
      BOOKCASE_COUNT - 1,
    );
    this.targetCarouselIndex = snapped;
    this.activeBookcase = snapped;
    this.recomputeTargetPos();
    return snapped;
  }

  public selectBookcase(index: number, enterShelf = false): void {
    this.activeBookcase = THREE.MathUtils.clamp(index, 0, BOOKCASE_COUNT - 1);
    this.targetCarouselIndex = this.activeBookcase;
    this.shelfPanX = 0;
    if (enterShelf) {
      this.setMode('shelf', false);
    } else {
      this.recomputeTargetPos();
    }
  }

  /** Ladder Y movement (up/down 3 shelf tiers without pitch tilt!) */
  public setShelfRow(row: number, withBounce = true): boolean {
    const clamped = THREE.MathUtils.clamp(row, 0, 2);
    if (clamped === this.shelfRow) return false;
    const dir = Math.sign(clamped - this.shelfRow);
    this.shelfRow = clamped;
    if (withBounce) this.stepBounceVel = dir * 0.24;
    this.recomputeTargetPos();
    return true;
  }

  /** Ladder X movement (horizontal rail pan within shelf) */
  public panShelfX(deltaX: number): void {
    this.shelfPanX = THREE.MathUtils.clamp(this.shelfPanX + deltaX, -0.45, 0.45);
    this.recomputeTargetPos();
  }

  public addImpactPunch(strength = 0.28): void {
    this.trauma = Math.min(1, this.trauma + strength);
  }

  public getPosition(): THREE.Vector3 {
    return this.currentPos;
  }

  private recomputeTargetPos(): void {
    if (this.mode === 'floor') {
      this.targetPos.set(0, 1.72, 5.2);
    } else if (this.mode === 'carousel') {
      const cx = this.carouselIndexFloat * BOOKCASE_SPACING;
      this.targetPos.set(cx, 1.32, 1.92);
    } else if (this.mode === 'shelf') {
      const cx = this.activeBookcase * BOOKCASE_SPACING + this.shelfPanX;
      // Ladder Y levels: bottom plank, middle panorama plank, top plank
      const eyeY = [0.96, 1.38, 1.82][this.shelfRow];
      this.targetPos.set(cx, eyeY, -0.02);
    } else {
      const cx = this.activeBookcase * BOOKCASE_SPACING;
      this.targetPos.set(cx, 1.38, -0.34);
    }
  }

  public update(delta: number, reducedMotion: boolean): void {
    const prevX = this.currentPos.x;

    if (this.mode === 'floor') {
      if (Math.abs(this.floorYawVel) > 0.01) {
        this.targetFloorYaw += this.floorYawVel * delta;
        this.floorYawVel *= Math.exp(-delta * 6.5);
      } else {
        this.floorYawVel = 0;
      }
      this.floorYaw = THREE.MathUtils.lerp(this.floorYaw, this.targetFloorYaw, 1 - Math.exp(-delta * 15));
      this.targetYaw = this.floorYaw;
    } else if (this.mode === 'carousel') {
      this.carouselIndexFloat = THREE.MathUtils.lerp(
        this.carouselIndexFloat,
        this.targetCarouselIndex,
        1 - Math.exp(-delta * 13),
      );
    } else if (this.mode === 'bloom' && !reducedMotion) {
      this.bloomScanT += delta;
    }

    this.recomputeTargetPos();
    if (this.mode === 'bloom' && !reducedMotion) {
      this.targetPos.x += Math.sin(this.bloomScanT * 1.1) * 0.24;
    }

    const damp = 1 - Math.exp(-delta * 13);
    this.currentPos.lerp(this.targetPos, damp);
    this.currentPitch = THREE.MathUtils.lerp(this.currentPitch, this.targetPitch, damp);

    let diff = this.targetYaw - this.currentYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.currentYaw += diff * damp;

    // Ladder step detent bounce
    this.stepBounceVel += (-185 * this.stepBounce - 18 * this.stepBounceVel) * delta;
    this.stepBounce += this.stepBounceVel * delta;

    const fovPunch = this.trauma * 1.5;
    this.fov = THREE.MathUtils.lerp(this.fov, this.targetFov - fovPunch, damp);
    this.trauma = Math.max(0, this.trauma - delta * 3.8);

    this.strafeSpeed = delta > 0.0001 ? (this.currentPos.x - prevX) / delta : 0;
    this.applyToCamera();
  }

  private applyToCamera(): void {
    const bounceOffset = this.mode === 'shelf' ? this.stepBounce * 0.12 : 0;
    this.camera.position.set(this.currentPos.x, this.currentPos.y + bounceOffset, this.currentPos.z);
    this.camera.rotation.set(this.currentPitch, this.currentYaw, 0);

    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
