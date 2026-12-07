/**
 * 책 카탈로그 (v3 데이터 보존).
 * 파노라마 세트 3종(18권) × 판본 2종 + 낱권 12종 = 디자인 48개.
 */
export type BookSymbol =
  | 'sun'
  | 'wave'
  | 'leaf'
  | 'star'
  | 'butterfly'
  | 'lp'
  | 'coffee'
  | 'lighthouse'
  | 'pine'
  | 'maple'
  | 'snow';

export type SetId = 'cafe' | 'post' | 'seorak';
export type ColorGroup = 'red' | 'blue' | 'green' | 'amber' | 'violet';

export interface EditionSpec {
  id: string;
  label: string;
  regionLabel: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  symbol: BookSymbol;
}

export interface SetSpec {
  id: SetId;
  title: string;
  subtitle: string;
  totalVolumes: number;
  /** 0 = 하단, 1 = 중앙, 2 = 상단 선반 */
  shelfRow: number;
  bookWidth: number;
  bookHeight: number;
  bookDepth: number;
  editions: [EditionSpec, EditionSpec];
  baseMultiplier: number;
  unifiedMultiplier: number;
}

export interface BookSpec {
  id: string;
  title: string;
  setId: SetId | null;
  /** 세트는 1부터, 낱권은 0 */
  volume: number;
  totalVolumes: number;
  editionIndex: 0 | 1;
  editionId: string;
  editionLabel: string;
  regionLabel: string;
  width: number;
  height: number;
  depth: number;
  colorHex: string;
  secondaryHex: string;
  accentHex: string;
  symbol: BookSymbol;
  colorGroup: ColorGroup;
  memoryNote: string;
}

export const SETS: Record<SetId, SetSpec> = {
  cafe: {
    id: 'cafe',
    title: '별이 내리는 심야 다방',
    subtitle: '4권 · 포켓 수필 · 초반 완성 세트',
    totalVolumes: 4,
    shelfRow: 0,
    bookWidth: 0.14,
    bookHeight: 0.3,
    bookDepth: 0.21,
    baseMultiplier: 1.35,
    unifiedMultiplier: 1.75,
    editions: [
      {
        id: 'record',
        label: '레코드 판본',
        regionLabel: '종로 골목 다방',
        primaryHex: '#9c522b',
        secondaryHex: '#422019',
        accentHex: '#f6c86e',
        symbol: 'lp',
      },
      {
        id: 'rain',
        label: '빗방울 판본',
        regionLabel: '비 오는 창가 서점',
        primaryHex: '#3c5a74',
        secondaryHex: '#1f3042',
        accentHex: '#9be7f2',
        symbol: 'coffee',
      },
    ],
  },
  post: {
    id: 'post',
    title: '달빛 우체국',
    subtitle: '6권 · 중형 문고 · 서간 소설',
    totalVolumes: 6,
    shelfRow: 1,
    bookWidth: 0.125,
    bookHeight: 0.33,
    bookDepth: 0.22,
    baseMultiplier: 1.5,
    unifiedMultiplier: 2.1,
    editions: [
      {
        id: 'harbor',
        label: '항구 판본',
        regionLabel: '부산 영도 항구',
        primaryHex: '#254a7c',
        secondaryHex: '#132744',
        accentHex: '#ffd978',
        symbol: 'lighthouse',
      },
      {
        id: 'forest',
        label: '산림 판본',
        regionLabel: '평창 침엽수 숲',
        primaryHex: '#2c5c45',
        secondaryHex: '#173226',
        accentHex: '#c8f593',
        symbol: 'pine',
      },
    ],
  },
  seorak: {
    id: 'seorak',
    title: '설악산 사계',
    subtitle: '8권 · 대형 양장 · 기행 도감',
    totalVolumes: 8,
    shelfRow: 2,
    bookWidth: 0.11,
    bookHeight: 0.36,
    bookDepth: 0.235,
    baseMultiplier: 1.8,
    unifiedMultiplier: 2.6,
    editions: [
      {
        id: 'autumn',
        label: '단풍 판본',
        regionLabel: '강원 설악동 산장',
        primaryHex: '#b8462a',
        secondaryHex: '#592015',
        accentHex: '#ffba52',
        symbol: 'maple',
      },
      {
        id: 'snow',
        label: '설경 판본',
        regionLabel: '대청봉 겨울 능선',
        primaryHex: '#6c8ea8',
        secondaryHex: '#2f4558',
        accentHex: '#eef8ff',
        symbol: 'snow',
      },
    ],
  },
};

export const SET_ORDER: SetId[] = ['cafe', 'post', 'seorak'];

interface StandaloneSeed {
  id: string;
  title: string;
  colorGroup: ColorGroup;
  colorHex: string;
  secondaryHex: string;
  accentHex: string;
  symbol: BookSymbol;
  width: number;
  height: number;
  memoryNote: string;
}

const STANDALONE: StandaloneSeed[] = [
  { id: 'std-sun-1', title: '오후 네 시의 유리창', colorGroup: 'red', colorHex: '#b94e48', secondaryHex: '#6d2a27', accentHex: '#f8d8a8', symbol: 'sun', width: 0.095, height: 0.27, memoryNote: '햇살이 길게 들던 동네 책방 창가에서 발견.' },
  { id: 'std-sun-2', title: '벽돌집 고양이 관찰기', colorGroup: 'red', colorHex: '#cc6452', secondaryHex: '#793529', accentHex: '#ffe3bd', symbol: 'sun', width: 0.115, height: 0.31, memoryNote: '책갈피 대신 고양이 털 한 올이 끼워져 있었다.' },
  { id: 'std-sun-3', title: '오래된 우체통 수집록', colorGroup: 'red', colorHex: '#9e3b38', secondaryHex: '#561f1d', accentHex: '#f5c78e', symbol: 'sun', width: 0.085, height: 0.24, memoryNote: '빨간 도장이 선명하게 찍힌 초판본.' },
  { id: 'std-wave-1', title: '방파제 끝의 등대 일지', colorGroup: 'blue', colorHex: '#3d6b94', secondaryHex: '#1f3b54', accentHex: '#cde9ff', symbol: 'wave', width: 0.105, height: 0.29, memoryNote: '바닷바람 냄새가 은은하게 배어 있다.' },
  { id: 'std-wave-2', title: '여객선 3등실 스케치', colorGroup: 'blue', colorHex: '#4b82a6', secondaryHex: '#23465e', accentHex: '#e3f4ff', symbol: 'wave', width: 0.09, height: 0.26, memoryNote: '항구 매표소 앞 헌책 좌판에서 데려왔다.' },
  { id: 'std-leaf-1', title: '세이지 그린 식물 도감', colorGroup: 'green', colorHex: '#4f7a5a', secondaryHex: '#284230', accentHex: '#d8f0c2', symbol: 'leaf', width: 0.12, height: 0.33, memoryNote: '압화 한 장이 72쪽에 조용히 잠들어 있다.' },
  { id: 'std-leaf-2', title: '온실 지붕의 빗방울', colorGroup: 'green', colorHex: '#68946e', secondaryHex: '#35523a', accentHex: '#eef7d5', symbol: 'leaf', width: 0.085, height: 0.25, memoryNote: '촉촉한 이끼 향기가 떠오르는 작은 에세이.' },
  { id: 'std-leaf-3', title: '숲길 이정표 모음집', colorGroup: 'green', colorHex: '#3a6349', secondaryHex: '#1e3827', accentHex: '#c4e6b5', symbol: 'leaf', width: 0.1, height: 0.3, memoryNote: '산장 나무 테이블 위에서 건네받은 책.' },
  { id: 'std-star-1', title: '황동 나침반과 별자리', colorGroup: 'amber', colorHex: '#c7963e', secondaryHex: '#73531b', accentHex: '#fff3c4', symbol: 'star', width: 0.11, height: 0.32, memoryNote: '밤하늘 지도가 접혀 들어 있는 애장판.' },
  { id: 'std-star-2', title: '자작나무 서재의 기록', colorGroup: 'amber', colorHex: '#d4a653', secondaryHex: '#7f5e24', accentHex: '#fff7d9', symbol: 'star', width: 0.095, height: 0.28, memoryNote: '서재 첫 주인의 정갈한 손글씨가 남아 있다.' },
  { id: 'std-butt-1', title: '새벽 첫차의 엽서들', colorGroup: 'violet', colorHex: '#77588c', secondaryHex: '#412d50', accentHex: '#f2d9ff', symbol: 'butterfly', width: 0.09, height: 0.27, memoryNote: '기차표 펀치 자국이 표지 귀퉁이에 남아 있다.' },
  { id: 'std-butt-2', title: '라벤더 우표 수첩', colorGroup: 'violet', colorHex: '#8d6ea3', secondaryHex: '#4e395e', accentHex: '#fae8ff', symbol: 'butterfly', width: 0.115, height: 0.31, memoryNote: '어느 먼 도시의 책방에서 우편으로 도착했다.' },
];

function colorGroupForSet(setId: SetId, editionIndex: number): ColorGroup {
  if (setId === 'cafe') return editionIndex === 0 ? 'amber' : 'blue';
  if (setId === 'post') return editionIndex === 0 ? 'blue' : 'green';
  return editionIndex === 0 ? 'red' : 'blue';
}

function makeSetSpec(setId: SetId, volume: number, editionIndex: 0 | 1): BookSpec {
  const set = SETS[setId];
  const ed = set.editions[editionIndex];
  return {
    id: `${setId}-${volume}-${ed.id}`,
    title: `${set.title} ${volume}권`,
    setId,
    volume,
    totalVolumes: set.totalVolumes,
    editionIndex,
    editionId: ed.id,
    editionLabel: ed.label,
    regionLabel: ed.regionLabel,
    width: set.bookWidth,
    height: set.bookHeight,
    depth: set.bookDepth,
    colorHex: ed.primaryHex,
    secondaryHex: ed.secondaryHex,
    accentHex: ed.accentHex,
    symbol: ed.symbol,
    colorGroup: colorGroupForSet(setId, editionIndex),
    memoryNote: `${ed.regionLabel}에서 만난 ${ed.label} (${volume}/${set.totalVolumes}권)`,
  };
}

/** 모든 책 디자인. 엔티티의 design 컴포넌트가 이 배열의 인덱스다. */
export const DESIGNS: BookSpec[] = [];
const setDesignIndex = new Map<string, number>();

for (const setId of SET_ORDER) {
  const set = SETS[setId];
  for (let v = 1; v <= set.totalVolumes; v++) {
    for (const ed of [0, 1] as const) {
      setDesignIndex.set(`${setId}:${v}:${ed}`, DESIGNS.length);
      DESIGNS.push(makeSetSpec(setId, v, ed));
    }
  }
}

export const STANDALONE_START = DESIGNS.length;
for (const item of STANDALONE) {
  DESIGNS.push({
    id: item.id,
    title: item.title,
    setId: null,
    volume: 0,
    totalVolumes: 0,
    editionIndex: 0,
    editionId: 'classic',
    editionLabel: '기본 판본',
    regionLabel: '동네 헌책방',
    width: item.width,
    height: item.height,
    depth: 0.21,
    colorHex: item.colorHex,
    secondaryHex: item.secondaryHex,
    accentHex: item.accentHex,
    symbol: item.symbol,
    colorGroup: item.colorGroup,
    memoryNote: item.memoryNote,
  });
}
export const STANDALONE_COUNT = STANDALONE.length;

/** 도감 기준 총 종수: 세트 18권 + 낱권 12권 = 30 */
export const CATALOG_TOTAL = 18 + STANDALONE_COUNT;

export function designOf(setId: SetId, volume: number, editionIndex: 0 | 1): number {
  return setDesignIndex.get(`${setId}:${volume}:${editionIndex}`) ?? 0;
}

/** 도감 키: 판본이 달라도 같은 권이면 한 종으로 센다. */
export function catalogKey(spec: BookSpec): string {
  return spec.setId ? `${spec.setId}:${spec.volume}` : spec.id;
}

export interface BookcaseMeta {
  index: number;
  setId: SetId | null;
  title: string;
  subtitle: string;
  row: number;
}

export const COLOR_CASE = 3;
export const COLOR_SLOTS = 12;

export const BOOKCASES: BookcaseMeta[] = [
  { index: 0, setId: 'cafe', title: '① 심야 다방 책장', subtitle: SETS.cafe.subtitle, row: SETS.cafe.shelfRow },
  { index: 1, setId: 'post', title: '② 달빛 우체국 책장', subtitle: SETS.post.subtitle, row: SETS.post.shelfRow },
  { index: 2, setId: 'seorak', title: '③ 설악산 사계 책장', subtitle: SETS.seorak.subtitle, row: SETS.seorak.shelfRow },
  { index: 3, setId: null, title: '④ 색·크기 정리 책장', subtitle: '같은 색·키순 정렬 보너스 · 판매', row: 1 },
];

export function caseIndexFor(spec: BookSpec): number {
  return spec.setId ? SET_ORDER.indexOf(spec.setId) : COLOR_CASE;
}

export interface ToolInfo {
  tier: 1 | 2 | 3 | 4 | 5;
  name: string;
  description: string;
  cost: number;
}

export const TOOLS: ToolInfo[] = [
  { tier: 1, name: '포근한 손 정리', description: '기본 수동 정리 · 한 번에 5권까지 든다', cost: 0 },
  { tier: 2, name: '10권 팔뚝 스택', description: '손에 드는 양 10권 + 색·크기 정리 수익 +40%', cost: 60 },
  { tier: 3, name: '연속 줍기', description: '[가까운 책 줍기] 한 번에 3권씩 줍는다', cost: 140 },
  { tier: 4, name: '판본 교체 집게', description: '꽂힌 책을 다른 판본으로 바꿀 때마다 보너스 수익', cost: 280 },
  { tier: 5, name: '책장 일괄 정리', description: '[책 꽂기] 한 번에 이 책장 책을 전부 꽂는다', cost: 520 },
];

export interface RegionInfo {
  name: string;
  setId: SetId;
  editionIndex: 0 | 1;
}

export const REGIONS: RegionInfo[] = [
  { name: '설악산 중단 계곡', setId: 'seorak', editionIndex: 0 },
  { name: '설악산 겨울 능선', setId: 'seorak', editionIndex: 1 },
  { name: '부산 영도 항구', setId: 'post', editionIndex: 0 },
  { name: '평창 침엽수 숲', setId: 'post', editionIndex: 1 },
  { name: '비 오는 골목 서점', setId: 'cafe', editionIndex: 1 },
];
