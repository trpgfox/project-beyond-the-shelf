/**
 * 1인칭 양손 뷰모델 — 겨자색 니트 벙어리장갑과 소매.
 * 책 자체는 BookBatch 가 그리고, 여기서는 그 책을 받치는 손만 카메라에 붙여 그린다.
 */
import * as THREE from 'three';
import { knitCanvas, toTexture } from '../gen/textures';
import type { HandAnchors } from './bookBatch';

export class Viewmodel {
  readonly group = new THREE.Group();
  private readonly left = new THREE.Group();
  private readonly right = new THREE.Group();
  private bob = 0;

  constructor() {
    const knitTex = toTexture(knitCanvas(), true);
    knitTex.repeat.set(4, 3);
    const knit = new THREE.MeshStandardMaterial({ map: knitTex, roughness: 0.96 });
    const cuffTex = knitTex.clone();
    cuffTex.repeat.set(6, 1);
    const cuff = new THREE.MeshStandardMaterial({ map: cuffTex, color: '#d8c8a8', roughness: 0.98 });

    const mitt = new THREE.SphereGeometry(1, 20, 14);
    for (const [arm, side] of [[this.left, -1], [this.right, 1]] as const) {
      // 손바닥: 책 아래를 감싸는 납작한 타원체 (원점 = 책 아랫변)
      const palm = new THREE.Mesh(mitt, knit);
      palm.scale.set(0.05, 0.032, 0.06);
      palm.position.set(0, -0.012, 0.012);
      palm.rotation.z = side * 0.12;
      // 엄지: 책 앞면으로 올라와 잡는다
      const thumb = new THREE.Mesh(mitt, knit);
      thumb.scale.set(0.017, 0.034, 0.018);
      thumb.position.set(side * -0.036, 0.012, 0.03);
      thumb.rotation.z = side * -0.5;
      // 소매와 고무단: 화면 아래 바깥쪽으로 뻗는다
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.04, 18), cuff);
      band.position.set(side * 0.014, -0.05, 0.03);
      band.rotation.set(0.5, 0, side * -0.26);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.5, 18), knit);
      sleeve.position.set(side * 0.085, -0.3, 0.165);
      sleeve.rotation.set(0.5, 0, side * -0.26);
      arm.add(palm, thumb, band, sleeve);
      this.group.add(arm);
    }
  }

  update(dt: number, anchors: HandAnchors, strafeSpeed: number, reducedMotion: boolean): void {
    if (!reducedMotion) this.bob += dt * (1.4 + Math.min(2, Math.abs(strafeSpeed)));
    const sway = reducedMotion ? 0 : Math.sin(this.bob) * 0.004;
    const lean = THREE.MathUtils.clamp(strafeSpeed * 0.01, -0.02, 0.02);
    const size = anchors.scale / 0.44;
    this.left.scale.setScalar(size);
    this.right.scale.setScalar(size);

    // 왼손: 스택 맨 아래를 받친다. 책이 없으면 숨긴다.
    this.left.visible = anchors.leftCount > 0;
    this.left.position.set(anchors.leftX - lean, anchors.leftY + sway, anchors.z + 0.04);

    // 오른손: 세운 책의 아래 모서리를 잡는다.
    this.right.visible = anchors.hasRight;
    this.right.position.set(anchors.rightX + 0.006 - lean, anchors.rightY - sway, anchors.z + 0.055);
  }
}
