/**
 * 방의 치수와 슬롯 좌표 (미터). 규칙(Sim)과 표현(render)이 같은 숫자를 쓰도록 한곳에 둔다.
 */
import { BOOKCASES, COLOR_CASE, DESIGNS, SETS } from '../data/catalog';
import type { Sim } from '../sim/sim';

export const CASE_SPACING = 2.12;
export const CASE_WIDTH = 1.64;
export const CASE_INNER = 1.56;
export const CASE_DEPTH = 0.36;
export const CASE_HEIGHT = 2.0;
export const WALL_Z = -1.45;
export const CASE_BACK_Z = -1.43;
export const CASE_FRONT_Z = CASE_BACK_Z + CASE_DEPTH;
/** 책등이 놓이는 평면 */
export const SPINE_Z = CASE_FRONT_Z - 0.03;
/** 선반 윗면 높이: 하단 / 중앙 / 상단 */
export const ROW_Y = [0.5, 0.98, 1.46] as const;
export const ROW_CLEAR = 0.44;

/** 바닥에서 책을 줍는 자리 */
export const FLOOR_X = CASE_SPACING * 1.5;
export const FLOOR_Z = 4.2;
export const EYE_HEIGHT = 1.55;

export const ROOM = { minX: -2.6, maxX: 8.96, minZ: WALL_Z, maxZ: 7.6, height: 3.7 };

export function caseX(index: number): number {
  return index * CASE_SPACING;
}

export interface SlotPose {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

/** 책장 슬롯에 놓인 책의 바닥 중심 좌표와 치수. */
export function slotPose(sim: Sim, caseIndex: number, slot: number, design: number, out: SlotPose): SlotPose {
  const spec = DESIGNS[design];
  const meta = BOOKCASES[caseIndex];
  out.w = spec.width;
  out.h = spec.height;
  out.d = spec.depth;
  out.y = ROW_Y[meta.row];
  out.z = SPINE_Z - spec.depth / 2;
  if (meta.setId) {
    const set = SETS[meta.setId];
    out.x = caseX(caseIndex) + (slot - (set.totalVolumes + 1) / 2) * set.bookWidth;
    return out;
  }
  // ④ 색·크기 책장: 실제 책 폭대로 왼쪽부터 붙여 꽂는다.
  let left = caseX(COLOR_CASE) - 0.7;
  for (let s = 0; s < slot; s++) {
    const e = sim.shelfEntity(COLOR_CASE, s);
    left += e >= 0 ? sim.spec(e).width : 0.1;
  }
  out.x = left + spec.width / 2;
  return out;
}

/** 세트 책등 전체가 차지하는 폭 */
export function setSpan(caseIndex: number): number {
  const meta = BOOKCASES[caseIndex];
  if (!meta.setId) return 1.2;
  const set = SETS[meta.setId];
  return set.totalVolumes * set.bookWidth;
}
