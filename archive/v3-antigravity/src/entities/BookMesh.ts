import * as THREE from 'three';
import type { BookSpec } from '../data/bookCatalog';
import { SpineArtGenerator } from '../procedural/SpineArtGenerator';

/**
 * Procedural 3D Hardcover Book Entity with:
 * - Sliced panorama or accessible symbol spine texture on front face (+Z)
 * - Cream paper page block slightly recessed inside covers
 * - Spring-animated Riffle pop-out (Z), Gap Breathing tilt, and Slide-In impact
 */
export class BookMesh {
  public readonly group = new THREE.Group();
  public readonly hitboxMesh: THREE.Mesh;
  public readonly uid: string;
  public readonly spec: BookSpec;

  public basePosition = new THREE.Vector3();
  public baseRotationY = 0;

  private popZ = 0;
  private targetPopZ = 0;
  private tiltZ = 0;
  private targetTiltZ = 0;
  private slideOffset = 0;
  private highlightRing: THREE.Mesh;

  constructor(
    uid: string,
    spec: BookSpec,
    art: SpineArtGenerator,
    isNew = false,
    lyingFlat = false,
  ) {
    this.uid = uid;
    this.spec = spec;

    const w = spec.width;
    const h = spec.height;
    const d = spec.depth;

    const spineTex = art.getSpineTexture(spec, isNew);
    const coverTex = art.getCoverTexture(spec);
    const coverMat = new THREE.MeshStandardMaterial({
      map: coverTex,
      roughness: 0.68,
      metalness: 0.04,
    });
    const spineMat = new THREE.MeshStandardMaterial({
      map: spineTex,
      roughness: 0.56,
      metalness: 0.06,
      emissive: isNew ? '#ffd778' : '#000000',
      emissiveIntensity: isNew ? 0.14 : 0,
    });
    const pagesMat = new THREE.MeshStandardMaterial({
      color: '#f4ecd8',
      roughness: 0.9,
    });

    if (lyingFlat) {
      // Floor scattered flat book (Reference Shot #1: thick cover facing up!)
      const flatW = 0.22;
      const flatH = 0.042;
      const flatD = 0.29;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(flatW, flatH, flatD),
        [pagesMat, spineMat, coverMat, coverMat, pagesMat, pagesMat],
      );
      body.position.y = flatH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData = { interactType: 'floor-book', uid };
      this.hitboxMesh = body;
      this.group.add(body);

      const ringGeo = new THREE.OctahedronGeometry(0.024, 0);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#ffe07d',
        transparent: true,
        opacity: isNew ? 0.95 : 0,
      });
      this.highlightRing = new THREE.Mesh(ringGeo, ringMat);
      this.highlightRing.position.set(0, flatH + 0.055, 0);
      this.highlightRing.visible = isNew;
      this.group.add(this.highlightRing);
      return;
    }

    // BoxGeometry material order: [+X, -X, +Y, -Y, +Z (Spine facing camera!), -Z (Fore-edge pages)]
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.002, h, d),
      [coverMat, coverMat, pagesMat, pagesMat, spineMat, pagesMat],
    );
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = { interactType: 'book', uid };
    this.hitboxMesh = body;
    this.group.add(body);

    // Crisp golden star badge hovering above the spine top (never washes out spine art!)
    const ringGeo = new THREE.OctahedronGeometry(0.018, 0);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ffe07d',
      transparent: true,
      opacity: isNew ? 0.95 : 0,
    });
    this.highlightRing = new THREE.Mesh(ringGeo, ringMat);
    this.highlightRing.position.set(0, h + 0.036, d / 2 - 0.02);
    this.highlightRing.visible = isNew;
    this.group.add(this.highlightRing);
  }

  public setBaseTransform(pos: THREE.Vector3, rotY = 0): void {
    this.basePosition.copy(pos);
    this.baseRotationY = rotY;
    this.group.position.copy(pos);
    this.group.rotation.set(0, rotY, 0);
  }

  public setNewHighlight(active: boolean): void {
    this.highlightRing.visible = active;
    (this.highlightRing.material as THREE.MeshBasicMaterial).opacity = active ? 0.45 : 0;
  }

  public triggerRiffle(amount = 0.022): void {
    this.popZ = Math.max(this.popZ, amount);
  }

  public setGapBreathing(tiltRad: number): void {
    this.targetTiltZ = tiltRad;
  }

  public triggerSlideIn(): void {
    this.slideOffset = 0.14;
  }

  public update(delta: number, elapsed: number, reducedMotion: boolean): void {
    // Decay riffle pop-out smoothly
    this.popZ = THREE.MathUtils.lerp(this.popZ, this.targetPopZ, 1 - Math.exp(-delta * 12));
    this.tiltZ = THREE.MathUtils.lerp(this.tiltZ, this.targetTiltZ, 1 - Math.exp(-delta * 14));
    this.slideOffset = THREE.MathUtils.lerp(this.slideOffset, 0, 1 - Math.exp(-delta * 20));

    // Local forward offset along book's facing direction (+Z rotated by baseRotationY)
    const forwardZ = Math.cos(this.baseRotationY);
    const forwardX = Math.sin(this.baseRotationY);
    const totalOut = this.popZ + this.slideOffset;

    this.group.position.set(
      this.basePosition.x + forwardX * totalOut,
      this.basePosition.y,
      this.basePosition.z + forwardZ * totalOut,
    );
    this.group.rotation.set(0, this.baseRotationY, this.tiltZ);

    if (this.highlightRing.visible && !reducedMotion) {
      this.highlightRing.rotation.y = elapsed * 2.4;
      const baseY = this.hitboxMesh.userData.interactType === 'floor-book' ? 0.097 : this.spec.height + 0.036;
      this.highlightRing.position.y = baseY + Math.sin(elapsed * 4.2) * 0.009;
    }
  }
}
