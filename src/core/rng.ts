/**
 * 결정론적 시드 난수 (mulberry32).
 * 게임의 모든 난수는 여기서만 나온다 — Math.random() 금지.
 * 상태가 숫자 하나라서 세이브/리플레이/테스트에서 그대로 직렬화된다.
 */
export class Rng {
  constructor(public state: number) {
    this.state = state >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(items.length)];
  }

  chance(p: number): boolean {
    return this.next() < p;
  }
}

/** FNV-1a 32bit — 문자열을 스트림 시드/상태 해시로 바꾼다. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * 하나의 월드 시드에서 용도별 독립 스트림을 뽑는다.
 * (배치 난수를 더 써도 드랍 테이블 순서가 흔들리지 않게 분리)
 */
export function streamSeed(seed: number, stream: string): number {
  return (Math.imul(seed >>> 0, 0x9e3779b1) ^ hashString(stream)) >>> 0;
}

/** 값 노이즈용 정수 격자 해시 (절차적 텍스처에서 사용). */
export function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
