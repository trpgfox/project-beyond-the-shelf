/**
 * 데이터 지향 미니 ECS.
 * - 엔티티 = 정수 id, 컴포넌트 = id로 인덱싱하는 타입 배열(SoA).
 * - 책 한 권이 엔티티 하나. 렌더러는 이 배열을 읽어 InstancedMesh 한 번으로 그린다.
 * - 시스템은 Sim(규칙)과 BookBatch(표현)가 정해진 순서로 이 저장소를 순회한다.
 */
export const MAX_ENTITIES = 192;

export const ZONE_NONE = 0;
export const ZONE_FLOOR = 1;
export const ZONE_HAND = 2;
export const ZONE_SHELF = 3;
export type Zone = 0 | 1 | 2 | 3;

export interface EntitySnapshot {
  d: number;
  z: number;
  s: number;
  x: number;
  y: number;
  zz: number;
  r: number;
}

export class World {
  readonly alive = new Uint8Array(MAX_ENTITIES);
  /** 재사용된 id를 표현 계층이 구분할 수 있게 하는 세대 카운터 */
  readonly generation = new Uint16Array(MAX_ENTITIES);

  // ---- components ----
  /** 카탈로그 디자인 인덱스 (data/catalog.ts 의 DESIGNS) */
  readonly design = new Int16Array(MAX_ENTITIES);
  readonly zone = new Uint8Array(MAX_ENTITIES);
  /** 선반 슬롯 키: bookcase * 16 + slot */
  readonly slot = new Int16Array(MAX_ENTITIES).fill(-1);
  /** 바닥 기준 좌표 (바닥 지점 로컬) */
  readonly x = new Float32Array(MAX_ENTITIES);
  readonly y = new Float32Array(MAX_ENTITIES);
  readonly z = new Float32Array(MAX_ENTITIES);
  readonly yaw = new Float32Array(MAX_ENTITIES);

  count = 0;
  private highWater = 0;

  create(): number {
    for (let e = 0; e < MAX_ENTITIES; e++) {
      if (this.alive[e] === 0) {
        this.alive[e] = 1;
        this.generation[e] = (this.generation[e] + 1) & 0xffff;
        this.design[e] = 0;
        this.zone[e] = ZONE_NONE;
        this.slot[e] = -1;
        this.x[e] = this.y[e] = this.z[e] = this.yaw[e] = 0;
        this.count += 1;
        if (e + 1 > this.highWater) this.highWater = e + 1;
        return e;
      }
    }
    return -1;
  }

  destroy(e: number): void {
    if (e < 0 || this.alive[e] === 0) return;
    this.alive[e] = 0;
    this.zone[e] = ZONE_NONE;
    this.slot[e] = -1;
    this.count -= 1;
  }

  clear(): void {
    for (let e = 0; e < MAX_ENTITIES; e++) {
      if (this.alive[e]) this.generation[e] = (this.generation[e] + 1) & 0xffff;
    }
    this.alive.fill(0);
    this.zone.fill(0);
    this.slot.fill(-1);
    this.count = 0;
    this.highWater = 0;
  }

  /** 순회 상한 (살아있던 가장 큰 id + 1) */
  get limit(): number {
    return this.highWater;
  }

  countIn(zone: Zone): number {
    let n = 0;
    for (let e = 0; e < this.highWater; e++) {
      if (this.alive[e] && this.zone[e] === zone) n += 1;
    }
    return n;
  }

  snapshot(): Array<EntitySnapshot | null> {
    const out: Array<EntitySnapshot | null> = [];
    for (let e = 0; e < this.highWater; e++) {
      if (!this.alive[e]) {
        out.push(null);
        continue;
      }
      out.push({
        d: this.design[e],
        z: this.zone[e],
        s: this.slot[e],
        // float32 값은 JSON 왕복에서 그대로 보존된다 (반올림하면 복원 뒤의 미래가 달라질 수 있다).
        x: this.x[e],
        y: this.y[e],
        zz: this.z[e],
        r: this.yaw[e],
      });
    }
    return out;
  }

  restore(list: Array<EntitySnapshot | null>): void {
    this.clear();
    list.forEach((item, e) => {
      if (!item || e >= MAX_ENTITIES) return;
      this.alive[e] = 1;
      this.generation[e] = (this.generation[e] + 1) & 0xffff;
      this.design[e] = item.d;
      this.zone[e] = item.z;
      this.slot[e] = item.s;
      this.x[e] = item.x;
      this.y[e] = item.y;
      this.z[e] = item.zz;
      this.yaw[e] = item.r;
      this.count += 1;
    });
    // 비어 있는 꼬리 칸까지 그대로 되살려야 스냅샷이 저장 전과 같아진다.
    this.highWater = Math.min(list.length, MAX_ENTITIES);
  }
}
