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

export type PanoramaSetId = 'cafe' | 'post' | 'seorak';

export interface EditionSpec {
  id: string;
  label: string;
  regionLabel: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  symbol: BookSymbol;
  ambienceName: string;
}

export interface PanoramaSetSpec {
  id: PanoramaSetId;
  title: string;
  subtitle: string;
  totalVolumes: number;
  shelfRow: number; // 0 = bottom (tutorial), 1 = middle, 2 = top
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
  setId: PanoramaSetId | null;
  volume: number; // 1-based for sets, 0 for standalone
  totalVolumes: number;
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
  colorGroup: 'red' | 'blue' | 'green' | 'amber' | 'violet';
  memoryNote: string;
  isRegional: boolean;
}

export const PANORAMA_SETS: Record<PanoramaSetId, PanoramaSetSpec> = {
  cafe: {
    id: 'cafe',
    title: '별이 내리는 심야 다방',
    subtitle: '4권 · 포켓 수필 · 초반 완성 세트',
    totalVolumes: 4,
    shelfRow: 0,
    bookWidth: 0.14,
    bookHeight: 0.30,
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
        ambienceName: '따뜻한 LP 재즈 균열음',
      },
      {
        id: 'rain',
        label: '빗방울 판본',
        regionLabel: '비 오는 창가 서점',
        primaryHex: '#3c5a74',
        secondaryHex: '#1f3042',
        accentHex: '#9be7f2',
        symbol: 'coffee',
        ambienceName: '창가 빗소리와 커피 내림음',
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
        ambienceName: '잔잔한 밤바다 파도 소리',
      },
      {
        id: 'forest',
        label: '산림 판본',
        regionLabel: '평창 침엽수 숲',
        primaryHex: '#2c5c45',
        secondaryHex: '#173226',
        accentHex: '#c8f593',
        symbol: 'pine',
        ambienceName: '깊은 밤 소나무 숲 바람',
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
        ambienceName: '설악 계곡 물소리와 낙엽',
      },
      {
        id: 'snow',
        label: '설경 판본',
        regionLabel: '대청봉 겨울 능선',
        primaryHex: '#6c8ea8',
        secondaryHex: '#2f4558',
        accentHex: '#eef8ff',
        symbol: 'snow',
        ambienceName: '맑은 겨울 능선 바람소리',
      },
    ],
  },
};

export const PANORAMA_SET_ORDER: PanoramaSetId[] = ['cafe', 'post', 'seorak'];

const STANDALONE_SEED: Array<{
  id: string;
  title: string;
  colorGroup: BookSpec['colorGroup'];
  colorHex: string;
  secondaryHex: string;
  accentHex: string;
  symbol: BookSymbol;
  width: number;
  height: number;
  memoryNote: string;
}> = [
  {
    id: 'std-sun-1',
    title: '오후 네 시의 유리창',
    colorGroup: 'red',
    colorHex: '#b94e48',
    secondaryHex: '#6d2a27',
    accentHex: '#f8d8a8',
    symbol: 'sun',
    width: 0.095,
    height: 0.27,
    memoryNote: '햇살이 길게 들던 동네 책방 창가에서 발견.',
  },
  {
    id: 'std-sun-2',
    title: '벽돌집 고양이 관찰기',
    colorGroup: 'red',
    colorHex: '#cc6452',
    secondaryHex: '#793529',
    accentHex: '#ffe3bd',
    symbol: 'sun',
    width: 0.115,
    height: 0.31,
    memoryNote: '책갈피 대신 고양이 털 한 올이 끼워져 있었다.',
  },
  {
    id: 'std-sun-3',
    title: '오래된 우체통 수집록',
    colorGroup: 'red',
    colorHex: '#9e3b38',
    secondaryHex: '#561f1d',
    accentHex: '#f5c78e',
    symbol: 'sun',
    width: 0.085,
    height: 0.24,
    memoryNote: '빨간 도장이 선명하게 찍힌 초판본.',
  },
  {
    id: 'std-wave-1',
    title: '방파제 끝의 등대 일지',
    colorGroup: 'blue',
    colorHex: '#3d6b94',
    secondaryHex: '#1f3b54',
    accentHex: '#cde9ff',
    symbol: 'wave',
    width: 0.105,
    height: 0.29,
    memoryNote: '바닷바람 냄새가 은은하게 배어 있다.',
  },
  {
    id: 'std-wave-2',
    title: '여객선 3등실 스케치',
    colorGroup: 'blue',
    colorHex: '#4b82a6',
    secondaryHex: '#23465e',
    accentHex: '#e3f4ff',
    symbol: 'wave',
    width: 0.09,
    height: 0.26,
    memoryNote: '항구 매표소 앞 헌책 좌판에서 데려왔다.',
  },
  {
    id: 'std-leaf-1',
    title: '세이지 그린 식물 도감',
    colorGroup: 'green',
    colorHex: '#4f7a5a',
    secondaryHex: '#284230',
    accentHex: '#d8f0c2',
    symbol: 'leaf',
    width: 0.12,
    height: 0.33,
    memoryNote: '압화 한 장이 72쪽에 조용히 잠들어 있다.',
  },
  {
    id: 'std-leaf-2',
    title: '온실 지붕의 빗방울',
    colorGroup: 'green',
    colorHex: '#68946e',
    secondaryHex: '#35523a',
    accentHex: '#eef7d5',
    symbol: 'leaf',
    width: 0.085,
    height: 0.25,
    memoryNote: '촉촉한 이끼 향기가 떠오르는 작은 에세이.',
  },
  {
    id: 'std-leaf-3',
    title: '숲길 이정표 모음집',
    colorGroup: 'green',
    colorHex: '#3a6349',
    secondaryHex: '#1e3827',
    accentHex: '#c4e6b5',
    symbol: 'leaf',
    width: 0.10,
    height: 0.30,
    memoryNote: '산장 나무 테이블 위에서 건네받은 책.',
  },
  {
    id: 'std-star-1',
    title: '황동 나침반과 별자리',
    colorGroup: 'amber',
    colorHex: '#c7963e',
    secondaryHex: '#73531b',
    accentHex: '#fff3c4',
    symbol: 'star',
    width: 0.11,
    height: 0.32,
    memoryNote: '밤하늘 지도가 접혀 들어 있는 애장판.',
  },
  {
    id: 'std-star-2',
    title: '자작나무 서재의 기록',
    colorGroup: 'amber',
    colorHex: '#d4a653',
    secondaryHex: '#7f5e24',
    accentHex: '#fff7d9',
    symbol: 'star',
    width: 0.095,
    height: 0.28,
    memoryNote: '서재 첫 주인의 정갈한 손글씨가 남아 있다.',
  },
  {
    id: 'std-butt-1',
    title: '새벽 첫차의 엽서들',
    colorGroup: 'violet',
    colorHex: '#77588c',
    secondaryHex: '#412d50',
    accentHex: '#f2d9ff',
    symbol: 'butterfly',
    width: 0.09,
    height: 0.27,
    memoryNote: '기차표 펀치 자국이 표지 귀퉁이에 남아 있다.',
  },
  {
    id: 'std-butt-2',
    title: '라벤더 우표 수첩',
    colorGroup: 'violet',
    colorHex: '#8d6ea3',
    secondaryHex: '#4e395e',
    accentHex: '#fae8ff',
    symbol: 'butterfly',
    width: 0.115,
    height: 0.31,
    memoryNote: '어느 먼 도시의 책방에서 우편으로 도착했다.',
  },
];

function colorGroupForSet(setId: PanoramaSetId, editionIndex: number): BookSpec['colorGroup'] {
  if (setId === 'cafe') return editionIndex === 0 ? 'amber' : 'blue';
  if (setId === 'post') return editionIndex === 0 ? 'blue' : 'green';
  return editionIndex === 0 ? 'red' : 'blue';
}

export function createBookSpecForSet(
  setId: PanoramaSetId,
  volume: number,
  editionIndex: 0 | 1,
): BookSpec {
  const set = PANORAMA_SETS[setId];
  const ed = set.editions[editionIndex];
  return {
    id: `${setId}-${volume}-${ed.id}`,
    title: `${set.title} ${volume}권`,
    setId,
    volume,
    totalVolumes: set.totalVolumes,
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
    isRegional: editionIndex === 1,
  };
}

/**
 * 30 unique base catalog entries (18 panorama volumes + 12 standalone volumes)
 * plus regional edition variants for panorama sets.
 */
export function buildBaseCatalog(): BookSpec[] {
  const catalog: BookSpec[] = [];
  for (const setId of PANORAMA_SET_ORDER) {
    const set = PANORAMA_SETS[setId];
    for (let v = 1; v <= set.totalVolumes; v++) {
      catalog.push(createBookSpecForSet(setId, v, 0));
    }
  }
  for (const item of STANDALONE_SEED) {
    catalog.push({
      id: item.id,
      title: item.title,
      setId: null,
      volume: 0,
      totalVolumes: 0,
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
      isRegional: false,
    });
  }
  return catalog;
}

export const BASE_CATALOG: BookSpec[] = buildBaseCatalog();
export const BASE_CATALOG_COUNT = BASE_CATALOG.length; // 30

export function getBookCatalogKey(book: Pick<BookSpec, 'setId' | 'volume' | 'id'>): string {
  if (book.setId) return `${book.setId}:${book.volume}`;
  return book.id;
}

export interface BookInstance {
  uid: string;
  spec: BookSpec;
  zone: 'box' | 'tray' | 'workbench' | 'shelf' | 'incoming';
  slotIndex: number;
  shelfRow: number;
}
