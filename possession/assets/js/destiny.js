/**
 * destiny.js — 운명(특성) · 주사위 판정 · 소지품/인연 · 엔딩 희귀도의 단일 구현.
 *
 * 브라우저(app.js)와 Node(scripts/simulate-balance.mjs)가 같은 규칙을 쓴다. DOM 의존 없음.
 * 모든 기능은 데이터에 없어도 동작한다(기존·미래의 게임 JSON 무수정 호환).
 *   · 특성 풀·소지품 풀: 이 파일에 내장 (게임 JSON 은 era 만 알면 된다)
 *   · 게임 JSON 이 선택적으로 줄 수 있는 것: choice.check, choice.outcomes, game_data.hidden_ending
 */
import {
  STAT_KEYS, clamp, hash01, applyChange, evaluateCondition, pickEnding, isDead,
} from './match-core.js';

export const STAT_LABEL = { health: '체력', wealth: '재산', luck: '운', reputation: '평판' };

/* ------------------------------- 희귀도 등급 ------------------------------- */
export const RARITY = {
  common: { key: 'common', label: '일반', color: '#6b6456', rank: 1 },
  rare: { key: 'rare', label: '희귀', color: '#3f6b60', rank: 2 },
  epic: { key: 'epic', label: '영웅', color: '#44507f', rank: 3 },
  mythic: { key: 'mythic', label: '신화', color: '#a4402c', rank: 4 },
};

/* -------------------------------- 특성 풀 --------------------------------- */
/**
 * weight 는 뽑기 가중치(합 1000). 실제 확률은 weight/1000 이며 화면에 그대로 표시한다.
 * stat: 시작 수치 보정 / roll: 판정 성공률 +%p / guard: 매 턴 손실 감소
 * items: 시작 인연 수 / mid: 5턴 결산 보정 / great: 대성공 구간 +%p
 */
export const TRAITS = [
  // ---- 일반 (합 78%) ----
  {
    id: 'sharp-eye', name: '천재적 눈치', rarity: 'common', weight: 200,
    desc: '사람의 속을 먼저 읽는다.', stat: { luck: 4 }, roll: 2,
  },
  {
    id: 'iron-body', name: '타고난 건강', rarity: 'common', weight: 150,
    desc: '잠을 줄여도 몸이 버틴다.', stat: { health: 6 },
  },
  {
    id: 'thrifty', name: '알뜰한 살림', rarity: 'common', weight: 120,
    desc: '쓰는 곳과 아끼는 곳을 안다.', stat: { wealth: 5 },
  },
  {
    id: 'soft-tongue', name: '부드러운 말투', rarity: 'common', weight: 100,
    desc: '한마디로 사람을 편하게 만든다.', stat: { reputation: 5 },
  },
  {
    id: 'stubborn', name: '고집 센 사람', rarity: 'common', weight: 80,
    desc: '한번 정하면 쉽게 돌아서지 않는다.', stat: { health: 4, reputation: -2 }, roll: 2,
  },
  {
    id: 'empty-pockets', name: '빈털터리', rarity: 'common', weight: 70,
    desc: '가진 건 없지만 잃을 것도 없다.', stat: { wealth: -6, luck: 8 }, roll: 3,
  },
  {
    id: 'light-step', name: '가벼운 발걸음', rarity: 'common', weight: 60,
    desc: '먼 길도 지루하지 않다.', stat: { health: 3, luck: 2 },
  },

  // ---- 희귀 (합 16%) ----
  {
    id: 'merchant-nose', name: '값을 아는 코', rarity: 'rare', weight: 40,
    desc: '값이 오르내릴 자리를 먼저 맡는다.', stat: { wealth: 7 }, roll: 3,
  },
  {
    id: 'ledger-memory', name: '장부 같은 기억', rarity: 'rare', weight: 36,
    desc: '얼굴과 숫자를 한 번에 외운다.', stat: { reputation: 5, luck: 3 },
  },
  {
    id: 'cold-reader', name: '사람 읽는 눈', rarity: 'rare', weight: 32,
    desc: '거짓말이 시작되는 순간을 안다.', stat: { reputation: 4 }, roll: 5,
  },
  {
    id: 'street-smart', name: '골목의 요령', rarity: 'rare', weight: 28,
    desc: '위험한 길은 미리 돌아간다.', stat: { luck: 5 }, guard: { health: 1 },
  },
  {
    id: 'late-bloomer', name: '늦게 피는 사람', rarity: 'rare', weight: 24,
    desc: '절반을 지나야 진짜 힘이 붙는다.', stat: { health: 2 }, mid: { luck: 8 },
  },

  // ---- 영웅 (합 4.2%) ----
  {
    id: 'golden-spoon', name: '금수저 보부상', rarity: 'epic', weight: 16,
    desc: '시작부터 등짐이 남들보다 가볍다.', stat: { wealth: 10, reputation: 3 },
  },
  {
    id: 'iron-will', name: '꺾이지 않는 의지', rarity: 'epic', weight: 14,
    desc: '맞아도 자리에서 일어난다.', stat: { health: 5 }, guard: { health: 1 }, roll: 2,
  },
  {
    id: 'silver-tongue', name: '사람을 모으는 말', rarity: 'epic', weight: 12,
    desc: '한 번 만난 사람이 편이 되어 돌아온다.', stat: { reputation: 9 }, items: 1,
  },

  // ---- 신화 (합 1.8%) ----
  {
    id: 'child-of-fate', name: '운명의 총아', rarity: 'mythic', weight: 12,
    desc: '주사위가 유난히 당신 편에 선다.', stat: { luck: 5 }, roll: 10, great: 8,
  },
  {
    id: 'nameless-prodigy', name: '이름 없는 천재', rarity: 'mythic', weight: 6,
    desc: '아무도 가르치지 않았는데 다 할 줄 안다.', stat: { wealth: 5, reputation: 5 }, roll: 6, great: 4,
  },
];

const TRAIT_TOTAL = TRAITS.reduce((n, t) => n + t.weight, 0);

/* ------------------------------- 야생 모드 ------------------------------- */
/**
 * 야생(하드) 모드: 위기 손실이 커지고, 희귀·영웅·신화 특성이 두 배로 나온다.
 * 게임 JSON 은 그대로 두고 클라이언트·시뮬레이터만 이 값을 함께 본다.
 */
export const WILD = { loss: 1.25, rareWeight: 2, commonScale: 0.718 };

/**
 * 야생 가중치: 희귀·영웅·신화는 두 배, 일반은 0.718배.
 * 일반 합(780)×0.718 + 나머지(220)×2 = 1000 이 되어, 희귀 이상의 절대 확률이 정확히 두 배가 된다.
 */
export const wildWeight = (trait, wild = false) => {
  const w = trait?.weight || 0;
  if (!wild) return w;
  return trait.rarity !== 'common' ? w * WILD.rareWeight : w * WILD.commonScale;
};

const traitTotalFor = (wild = false) => TRAITS.reduce((n, t) => n + wildWeight(t, wild), 0);

export const traitOdds = (trait, { wild = false } = {}) => wildWeight(trait, wild) / traitTotalFor(wild);
export const traitById = (id) => TRAITS.find((t) => t.id === id) || null;
export const traitRarity = (trait) => RARITY[trait?.rarity] || RARITY.common;

/* -------------------------------- 소지품 풀 -------------------------------- */
/**
 * 시대별 소지품/인연. choice.tags 와 item.tags 가 맞으면 그 선택에서 얻는다(최대 3개).
 * roll: 맞는 태그의 판정에서 +%p (+3) / final: 엔딩 수치 보정 / guard: 매 턴 손실 감소
 */
export const ITEM_PACKS = {
  ancient: [
    { id: 'an-bronze', name: '청동 거울', kind: '소지품', tags: ['정직'], roll: 2, final: { reputation: 3 }, desc: '비추는 것은 얼굴이 아니라 흔적이라고 했다.' },
    { id: 'an-wooden-tag', name: '목간', kind: '소지품', tags: ['순응'], roll: 1, guard: { wealth: 1 }, desc: '이름과 곡식을 함께 적어 둔 나무 조각.' },
    { id: 'an-dagger', name: '청동 단검', kind: '소지품', tags: ['과감'], roll: 3, guard: { health: 1 }, desc: '날보다 손잡이가 반들반들하다.' },
    { id: 'an-shaman', name: '마을 제관', kind: '인연', tags: ['의리'], roll: 2, final: { reputation: 4 }, desc: '풍년을 빌어 주던 사람이 사람을 먼저 기억한다.' },
    { id: 'an-count-rope', name: '매듭 세는 줄', kind: '소지품', tags: ['계산'], final: { wealth: 3 }, desc: '곡식 섬을 매듭으로 세던 버릇.' },
    { id: 'an-straw', name: '짚신 한 켤레', kind: '소지품', tags: ['안전'], guard: { health: 1 }, desc: '먼 길을 걷는 사람의 유일한 신발.' },
  ],
  goryeo: [
    { id: 'gr-ledger', name: '세금 장부', kind: '소지품', tags: ['정직'], roll: 2, final: { reputation: 3 }, desc: '받은 것과 남긴 것이 같은 줄에 적혀 있다.' },
    { id: 'gr-tally', name: '궁중 패', kind: '소지품', tags: ['순응'], roll: 1, guard: { wealth: 1 }, desc: '성문 하나가 열리는 작은 증표.' },
    { id: 'gr-bow', name: '각궁', kind: '소지품', tags: ['과감'], roll: 3, guard: { health: 1 }, desc: '시위를 한 번 당기면 손끝이 기억한다.' },
    { id: 'gr-merchant', name: '개경의 상단', kind: '인연', tags: ['의리'], roll: 2, final: { wealth: 4 }, desc: '값을 붙이지 않아도 정해지는 거래.' },
    { id: 'gr-abacus', name: '주산', kind: '소지품', tags: ['계산'], final: { wealth: 3 }, desc: '솟을 세는 손이 가장 빠르다.' },
    { id: 'gr-oilcoat', name: '유지 우비', kind: '소지품', tags: ['안전'], guard: { health: 1 }, desc: '기름 먹인 천은 비를 밀어낸다.' },
  ],
  joseon: [
    { id: 'jo-ledger', name: '오래된 장부', kind: '소지품', tags: ['정직'], roll: 2, final: { reputation: 3 }, desc: '값과 이름을 적어 둔 장부. 잊지 않는다는 뜻이다.' },
    { id: 'jo-pass', name: '관아 통행패', kind: '소지품', tags: ['순응'], roll: 1, guard: { wealth: 1 }, desc: '길목마다 세를 묻지 않고 지나간다.' },
    { id: 'jo-sword', name: '은장도', kind: '소지품', tags: ['과감'], roll: 3, guard: { health: 1 }, desc: '쓸 일은 없어야 하지만, 있으면 다르다.' },
    { id: 'jo-regular', name: '단골 상인', kind: '인연', tags: ['의리'], roll: 2, final: { wealth: 4 }, desc: '값을 깎지 않아도 찾아오는 사람.' },
    { id: 'jo-abacus', name: '주판', kind: '소지품', tags: ['계산'], final: { wealth: 3 }, desc: '손끝으로 세는 숫자는 틀리지 않는다.' },
    { id: 'jo-raincoat', name: '도롱이', kind: '소지품', tags: ['안전'], guard: { health: 1 }, desc: '비를 막는 데는 이유가 필요 없다.' },
  ],
  modern_korea: [
    { id: 'mk-notebook', name: '낡은 수첩', kind: '소지품', tags: ['정직'], roll: 2, final: { reputation: 3 }, desc: '약속한 날짜가 빽빽이 적혀 있다.' },
    { id: 'mk-badge', name: '동호회 회원증', kind: '인연', tags: ['의리'], roll: 2, final: { reputation: 4 }, desc: '모뎀 소리가 나던 시절의 이름 하나.' },
    { id: 'mk-envelope', name: '비상금 봉투', kind: '소지품', tags: ['계산'], final: { wealth: 4 }, desc: '아무도 모르는 곳에 접어 둔 돈.' },
    { id: 'mk-pen', name: '만년필', kind: '소지품', tags: ['과감'], roll: 3, desc: '서명 한 번으로 판이 바뀌기도 한다.' },
    { id: 'mk-vest', name: '형광 조끼', kind: '소지품', tags: ['안전'], guard: { health: 1 }, desc: '밤길에 나를 먼저 보이게 하는 색.' },
    { id: 'mk-card', name: '사장님 명함', kind: '인연', tags: ['순응'], roll: 1, final: { wealth: 3 }, desc: '한 번 전화해 보라는 말이 붙어 있다.' },
    { id: 'mk-lantern', name: '호롱불', kind: '소지품', tags: ['의리'], roll: 2, guard: { health: 1 }, desc: '이십 년 묵은 등잔. 아직 기름이 남아 있다.' },
  ],
  contemporary: [
    { id: 'ct-receipt', name: '영수증 철', kind: '소지품', tags: ['정직'], roll: 2, final: { reputation: 3 }, desc: '쓴 돈과 받은 돈이 순서대로 꽂혀 있다.' },
    { id: 'ct-idcard', name: '사원증', kind: '소지품', tags: ['순응'], roll: 1, guard: { wealth: 1 }, desc: '문이 열리는 카드. 대신 나가는 문도 정해진다.' },
    { id: 'ct-barista', name: '단골 카페 사장', kind: '인연', tags: ['의리'], roll: 2, final: { reputation: 3 }, desc: '이름을 부르지 않아도 잔을 먼저 올린다.' },
    { id: 'ct-battery', name: '예비 배터리', kind: '소지품', tags: ['안전'], guard: { health: 1 }, desc: '연락이 끊기지 않게 하는 작은 무게.' },
    { id: 'ct-calc', name: '계산기 앱', kind: '소지품', tags: ['계산'], final: { wealth: 3 }, desc: '손익은 감이 아니라 숫자로 본다.' },
    { id: 'ct-helmet', name: '오래된 헬멧', kind: '소지품', tags: ['과감'], roll: 2, guard: { health: 1 }, desc: '한 번 크게 긁힌 자리가 있다.' },
  ],
  sci_future: [
    { id: 'sf-chip', name: '데이터 칩', kind: '소지품', tags: ['정직'], roll: 2, final: { reputation: 3 }, desc: '지워지지 않은 기록 한 조각.' },
    { id: 'sf-pass', name: '임시 출입 카드', kind: '소지품', tags: ['순응'], roll: 1, guard: { wealth: 1 }, desc: '오늘까지만 열리는 문.' },
    { id: 'sf-drone', name: '회수 드론', kind: '인연', tags: ['의리'], roll: 2, final: { wealth: 3 }, desc: '부르면 돌아오는 작은 기계.' },
    { id: 'sf-oxygen', name: '비상 산소통', kind: '소지품', tags: ['안전'], guard: { health: 2 }, desc: '숨이 막히는 구간을 위한 여유.' },
    { id: 'sf-orbital', name: '궤도 계산기', kind: '소지품', tags: ['계산'], final: { wealth: 4 }, desc: '궤도가 바뀔 때 손해를 피한다.' },
    { id: 'sf-hook', name: '자기 갈고리', kind: '소지품', tags: ['과감'], roll: 3, desc: '떨어지는 것을 붙잡는 도구.' },
  ],
  fantasy: [
    { id: 'fa-oath', name: '낡은 서약서', kind: '소지품', tags: ['정직'], roll: 2, final: { reputation: 3 }, desc: '지키지 못하면 이름이 먼저 타 버린다.' },
    { id: 'fa-token', name: '성문 통행증', kind: '소지품', tags: ['순응'], roll: 1, guard: { wealth: 1 }, desc: '관문마다 필요한 작은 증표.' },
    { id: 'fa-dagger', name: '은빛 단검', kind: '소지품', tags: ['과감'], roll: 3, guard: { health: 1 }, desc: '날이 아니라 손잡이가 닳아 있다.' },
    { id: 'fa-seal', name: '길드의 인장', kind: '인연', tags: ['의리'], roll: 2, final: { reputation: 4 }, desc: '이 도장 하나로 문이 열린다.' },
    { id: 'fa-dice', name: '점술가의 주사위', kind: '소지품', tags: ['계산'], roll: 3, desc: '숫자를 읽는 사람에게는 예언서다.' },
    { id: 'fa-cloak', name: '여행자의 망토', kind: '소지품', tags: ['안전'], guard: { health: 1 }, desc: '밤의 추위를 버티게 하는 두 겹.' },
  ],
  default: [
    { id: 'df-notebook', name: '기록 수첩', kind: '소지품', tags: ['정직'], roll: 2, final: { reputation: 3 }, desc: '말과 숫자를 같이 적어 두었다.' },
    { id: 'df-pass', name: '출입증', kind: '소지품', tags: ['순응'], roll: 1, guard: { wealth: 1 }, desc: '정해진 문을 정해진 시간에 지난다.' },
    { id: 'df-ally', name: '든든한 인연', kind: '인연', tags: ['의리'], roll: 2, final: { wealth: 3 }, desc: '연락하면 와 주는 사람.' },
    { id: 'df-tool', name: '호신 도구', kind: '소지품', tags: ['과감'], roll: 2, guard: { health: 1 }, desc: '무게보다 존재감이 큰 물건.' },
    { id: 'df-ledger', name: '셈 장부', kind: '소지품', tags: ['계산'], final: { wealth: 3 }, desc: '들어온 것과 나간 것의 차이.' },
    { id: 'df-cloth', name: '방수 천', kind: '소지품', tags: ['안전'], guard: { health: 1 }, desc: '접으면 주머니만 하다.' },
  ],
};

export const itemsForEra = (era) => ITEM_PACKS[era] || ITEM_PACKS.default;
export const totalItemCount = () => {
  const seen = new Set();
  for (const pack of Object.values(ITEM_PACKS)) for (const it of pack) seen.add(it.id);
  return seen.size;
};
export const itemById = (id) => {
  for (const pack of Object.values(ITEM_PACKS)) {
    const hit = pack.find((it) => it.id === id);
    if (hit) return hit;
  }
  return null;
};

/* --------------------------------- 난수 --------------------------------- */
/** 문자열 시드 → 재현 가능한 난수. 시드가 없으면 Math.random. */
export function makeRng(seed) {
  if (seed === undefined || seed === null || seed === '') return Math.random;
  let h = 1779033703 ^ String(seed).length;
  for (let i = 0; i < String(seed).length; i++) {
    h = Math.imul(h ^ String(seed).charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted(list, rng, wild = false) {
  const total = list.reduce((n, t) => n + wildWeight(t, wild), 0);
  let r = rng() * total;
  for (const t of list) {
    r -= wildWeight(t, wild);
    if (r <= 0) return t;
  }
  return list[list.length - 1];
}

/** 두 특성을 중복 없이 뽑는다. 야생 모드면 희귀 이상이 두 배 가중된다. */
export function rollTraitPair(rng = Math.random, { wild = false } = {}) {
  const first = pickWeighted(TRAITS, rng, wild);
  const rest = TRAITS.filter((t) => t.id !== first.id);
  return [first, pickWeighted(rest, rng, wild)];
}

/* ------------------------------- 특성 집계 ------------------------------- */
export function traitBundle(traits = []) {
  const out = { stat: {}, roll: 0, guard: {}, items: 0, great: 0, mid: {} };
  for (const t of traits) {
    for (const [k, v] of Object.entries(t.stat || {})) out.stat[k] = (out.stat[k] || 0) + v;
    for (const [k, v] of Object.entries(t.guard || {})) out.guard[k] = (out.guard[k] || 0) + v;
    for (const [k, v] of Object.entries(t.mid || {})) out.mid[k] = (out.mid[k] || 0) + v;
    out.roll += t.roll || 0;
    out.items += t.items || 0;
    out.great += t.great || 0;
  }
  return out;
}

/** 특성을 반영한 시작 수치 (1..100). */
export function startingStats(gameData, traits = []) {
  const base = { ...(gameData?.starting_stats || {}) };
  const b = traitBundle(traits);
  const out = {};
  for (const k of STAT_KEYS) out[k] = clamp(Math.round((base[k] ?? 40) + (b.stat[k] || 0)), 1, 100);
  return out;
}

/** 시작 인연(특성 items 보유 시). */
export function startingItem(gameData, traits = []) {
  const b = traitBundle(traits);
  if (!b.items) return null;
  const pack = itemsForEra(gameData?.visual_era);
  return pack.find((it) => it.kind === '인연') || null;
}

/* ------------------------------- 주사위 판정 ------------------------------- */
/**
 * 위험한 선택에만 판정이 붙는다.
 * 게임 데이터가 check 를 주면 그대로, 없으면 stat_change 의 변동 폭으로 유도한다.
 */
export function deriveCheck(choice) {
  const sc = choice?.stat_change || {};
  if (choice?.check && typeof choice.check === 'object') {
    const base = clamp(Math.round(choice.check.base ?? 60), 20, 85);
    const stat = STAT_KEYS.includes(choice.check.stat) ? choice.check.stat : 'luck';
    return { base, stat, explicit: true };
  }
  const down = Math.max(0, -(sc.health || 0), -(sc.wealth || 0), -(sc.reputation || 0));
  const up = Math.max(0, sc.health || 0, sc.wealth || 0);
  if (down < 6 && up < 12) return null;
  let stat = 'luck';
  let best = 0;
  for (const k of ['health', 'wealth', 'reputation']) {
    const v = Math.abs(sc[k] || 0);
    if (v > best) { best = v; stat = k; }
  }
  const base = clamp(64 - Math.round(down * 0.7 + up * 0.35), 36, 64);
  return { base, stat, explicit: false };
}

/**
 * 성공 확률과 보정 근거.
 * @returns {{p:number, greatAt:number, parts:Array<{label:string,value:number,match?:boolean}>, check:object, stat:string}}
 */
export function successChance(choice, { stats = {}, traits = [], items = [] } = {}) {
  const check = deriveCheck(choice);
  if (!check) return null;

  const parts = [];
  // label 은 화면·도구가 그대로 쓰는 한국어 원문이다. kind/id 를 함께 실어
  // 영어 화면이 특성·소지품 이름을 i18n 으로 바꿔 쓸 수 있게 한다(v10).
  const luckBonus = Math.round(((stats.luck ?? 50) - 50) * 0.4);
  if (luckBonus) parts.push({ label: '운', value: luckBonus, kind: 'stat', id: 'luck' });
  if (check.stat !== 'luck') {
    const statBonus = Math.round(((stats[check.stat] ?? 50) - 50) * 0.3);
    if (statBonus) parts.push({ label: STAT_LABEL[check.stat], value: statBonus, kind: 'stat', id: check.stat });
  }
  for (const t of traits) {
    if (t.roll) parts.push({ label: t.name, value: t.roll, kind: 'trait', id: t.id });
  }
  for (const it of items) {
    const match = (it.tags || []).some((tag) => (choice.tags || []).includes(tag));
    if (!match) continue;
    const value = (it.roll || 0) + 3;
    if (value) parts.push({ label: it.name, value, kind: 'item', id: it.id, match: true });
  }

  const bonus = parts.reduce((n, x) => n + x.value, 0);
  const p = clamp(Math.round(check.base + bonus), 12, 92);
  const great = traitBundle(traits).great;
  const greatAt = clamp(Math.round(p * 0.25) + great, 4, 45);
  return { p, greatAt, parts, check, stat: check.stat };
}

const GREAT_PREFIX = [
  '생각보다 훨씬 잘 풀렸다. ',
  '뜻밖의 행운이 겹쳤다. ',
  '상대도 예상하지 못한 판이었다. ',
];
const FAIL_TEXT = {
  health: [
    '몸이 먼저 굴복했다. 걷던 길이 거기서 끊겼다.',
    '무리한 탓인지 손끝이 떨렸다. 오늘은 여기까지였다.',
  ],
  wealth: [
    '주머니가 가벼워진 것을 뒤늦게 알았다. 되돌릴 방법은 없었다.',
    '값을 잘못 짚었다. 남은 것보다 나간 것이 많았다.',
  ],
  reputation: [
    '나쁜 소문은 발이 빠르다. 하루가 끝날 무렵 모두가 알고 있었다.',
    '한 번의 판단이 오래 남을 이름을 만들었다. 좋은 쪽은 아니었다.',
  ],
  luck: [
    '일은 뜻대로 풀리지 않았다. 다시 기회를 기다릴 수밖에.',
    '손에 쥐려던 것이 미끄러졌다. 아직 끝난 것은 아니지만.',
  ],
};

const dominant = (change) => {
  let k = 'luck';
  let best = 0;
  for (const s of ['health', 'wealth', 'reputation']) {
    const v = Math.abs(change?.[s] || 0);
    if (v > best) { best = v; k = s; }
  }
  return k;
};

const pickFrom = (list, seed) => list[Math.floor(hash01(seed) * list.length) % list.length];

/** 판정 등급별 수치 변화. guard(특성·소지품)는 손실만 줄이며 한 턴에 최대 2까지다. */
export function statChangeFor(choice, tier, { traits = [], items = [], wild = false } = {}) {
  const base = choice?.stat_change || {};
  const up = tier === 'great' ? 1.6 : tier === 'fail' ? 0.4 : 1;
  const down = tier === 'great' ? 0.5 : tier === 'fail' ? 1.3 : 1;
  const lossScale = wild ? WILD.loss : 1;
  const tb = traitBundle(traits);
  const guard = {};
  for (const k of STAT_KEYS) {
    guard[k] = Math.min(1, (tb.guard[k] || 0) + items.reduce((n, it) => n + (it.guard?.[k] || 0), 0));
  }
  const out = {};
  for (const k of STAT_KEYS) {
    const v = base[k] || 0;
    let next = v > 0 ? Math.round(v * up) : -Math.round(-v * down * lossScale);
    if (next < 0) next = Math.min(0, next + (guard[k] || 0));
    out[k] = next;
  }
  return out;
}

/** 주사위 눈(roll) → 등급·수치 변화·결과 문장. */
export function resolveOutcome(choice, roll, ctx = {}) {
  const chance = successChance(choice, ctx);
  if (!chance) {
    return { tier: 'plain', change: { ...choice.stat_change }, text: choice.outcome_text, chance: null };
  }
  const tier = roll <= chance.greatAt ? 'great' : roll <= chance.p ? 'success' : 'fail';
  const change = statChangeFor(choice, tier, ctx);
  const authored = choice.outcomes?.[tier];
  let text;
  if (authored?.text) text = authored.text;
  else if (tier === 'great') text = pickFrom(GREAT_PREFIX, `${choice.id}:great`) + choice.outcome_text;
  else if (tier === 'fail') text = pickFrom(FAIL_TEXT[dominant(choice.stat_change)] || FAIL_TEXT.luck, `${choice.id}:fail`);
  else text = choice.outcome_text;
  if (authored?.stat_change) {
    for (const k of STAT_KEYS) if (Number.isFinite(authored.stat_change[k])) change[k] = authored.stat_change[k];
  }
  return { tier, change, text, chance, roll };
}

/** 판정이 없는 선택(안전)의 기대 수치 변화. */
export function outcomeChange(choice, ctx = {}) {
  const chance = successChance(choice, ctx);
  if (!chance) return statChangeFor(choice, 'plain', ctx);
  const pg = chance.greatAt / 100;
  const ps = Math.max(0, (chance.p - chance.greatAt) / 100);
  const pf = Math.max(0, 1 - chance.p / 100);
  const g = statChangeFor(choice, 'great', ctx);
  const s = statChangeFor(choice, 'success', ctx);
  const f = statChangeFor(choice, 'fail', ctx);
  const out = {};
  for (const k of STAT_KEYS) {
    out[k] = Math.round((g[k] || 0) * pg + (s[k] || 0) * ps + (f[k] || 0) * pf);
  }
  return out;
}

/* ------------------------------- 소지품 획득 ------------------------------- */
export const MAX_ITEMS = 3;

/** 이 선택으로 얻을 소지품/인연(없으면 null). */
export function acquireItemFor(choice, { era, owned = [] } = {}) {
  if (!choice || owned.length >= MAX_ITEMS) return null;
  const pack = itemsForEra(era);
  for (const tag of choice.tags || []) {
    const hit = pack.find((it) => it.tags.includes(tag) && !owned.some((o) => o.id === it.id));
    if (hit) return hit;
  }
  return null;
}

/** 소지품·특성의 엔딩 수치 보정. */
export function finalBonuses({ traits = [], items = [] } = {}) {
  const out = {};
  for (const k of STAT_KEYS) out[k] = 0;
  for (const it of items) for (const [k, v] of Object.entries(it.final || {})) out[k] += v;
  return out;
}

/* --------------------------------- 엔딩 --------------------------------- */
/**
 * 조건부(자물쇠) 선택지 choice.requires 를 지금 고를 수 있는지.
 * 요구 조건은 min_stats · items_all · traits_any 만 쓴다(tags 는 고른 뒤에나 쌓이므로 제외).
 */
export const choiceOpen = (choice, ctx = {}) => (
  !choice?.requires ? true : evaluateCondition(choice.requires, ctx)
);

/** game_data.hidden_ending 이 조건을 만족하면 그 엔딩을 쓴다. */
export function hiddenEnding(gameData, ctx) {
  const h = gameData?.hidden_ending;
  if (!h || !evaluateCondition(h.condition, ctx)) return null;
  return h;
}

/** hidden → legendary → normal → bad 순서. */
export function pickEndingKey(gameData, ctx) {
  if (hiddenEnding(gameData, ctx)) return 'hidden';
  return pickEnding(gameData?.endings, ctx);
}

/* ------------------------------ 희귀도·도감 ------------------------------ */
export const GRADE_TIERS = [
  { key: 'mythic', label: '신화', max: 2, color: '#a4402c' },
  { key: 'legendary', label: '전설', max: 6, color: '#a4402c' },
  { key: 'epic', label: '영웅', max: 15, color: '#44507f' },
  { key: 'rare', label: '희귀', max: 35, color: '#3f6b60' },
  { key: 'common', label: '일반', max: 100, color: '#6b6456' },
];

export function gradeForPercentile(pct) {
  const v = clamp(Number(pct) || 100, 0.1, 100);
  const tier = GRADE_TIERS.find((t) => v <= t.max) || GRADE_TIERS[GRADE_TIERS.length - 1];
  return { key: tier.key, label: tier.label, color: tier.color, pct: Math.round(v * 10) / 10 };
}

/**
 * 희귀도 점수에 더하는 엔딩 보정.
 * 같은 최종 수치라도 히든·전설 엔딩이 더 높은 자리에 서게 한다.
 */
export const ENDING_BONUS = { hidden: 48, legendary: 30, normal: 12, bad: 0 };

/**
 * 오늘 시대의 가능한 인생(선택 조합)을 기대값으로 훑어
 * 살아난 경로들의 '희귀도 점수' 분포를 만든다. 특성·소지품이 경로에 반영된다.
 */
export function scoreTable(gameData, traits = [], { max = 200000, wild = false } = {}) {
  const events = [...(gameData?.events || [])].sort((a, b) => a.turn - b.turn);
  if (!events.length) return null;
  const rad = events.map((e) => e.choices.length);
  const total = rad.reduce((n, r) => n * r, 1);
  if (total > max) return null;

  const start = startingStats(gameData, traits);
  const seedItem = startingItem(gameData, traits);
  const table = [];

  for (let idx = 0; idx < total; idx++) {
    const digits = new Array(rad.length);
    let rest = idx;
    for (let i = rad.length - 1; i >= 0; i--) {
      digits[i] = rest % rad[i];
      rest = Math.floor(rest / rad[i]);
    }
    let stats = { ...start };
    let items = seedItem ? [seedItem] : [];
    const tags = {};
    let dead = false;
    let blocked = false;
    for (let t = 0; t < events.length; t++) {
      const ch = events[t].choices[digits[t]];
      // 잠긴 선택지는 그 자리에서 고를 수 없다 — 이 경로는 세지 않는다.
      if (!choiceOpen(ch, { stats, tags, items, traits })) { blocked = true; break; }
      const change = outcomeChange(ch, { stats, traits, items, wild });
      stats = applyChange(stats, change);
      for (const tag of ch.tags || []) tags[tag] = (tags[tag] || 0) + 1;
      const got = acquireItemFor(ch, { era: gameData.visual_era, owned: items });
      if (got) items = [...items, got];
      if (isDead(stats)) { dead = true; break; }
    }
    if (dead || blocked) continue;
    const bonus = finalBonuses({ traits, items });
    if (STAT_KEYS.some((k) => bonus[k])) stats = applyChange(stats, bonus);
    const key = pickEndingKey(gameData, { stats, tags, items, traits });
    const sum = STAT_KEYS.reduce((n, k) => n + stats[k], 0);
    table.push(sum + (ENDING_BONUS[key] || 0));
  }
  return table.sort((a, b) => a - b);
}

/** 최종 수치 합 → 상위 몇 %인지. */
export function percentileOf(table, score) {
  if (!table?.length) return null;
  let below = 0;
  for (const v of table) if (v < score) below++;
  const pct = ((below + 0.5) / table.length) * 100;
  return Math.round(Math.max(0.1, Math.min(100, 100 - pct)) * 10) / 10;
}

/** 표가 없을 때(경로 폭발) 쓰는 어림값. */
export function estimatePercentile(score) {
  const pct = 100 - ((score - 120) / 2.6);
  return Math.round(clamp(pct, 0.5, 100) * 10) / 10;
}

export function endingGrade({ table, score, key }) {
  const composite = score + (ENDING_BONUS[key] || 0);
  const pct = table?.length ? percentileOf(table, composite) : estimatePercentile(composite);
  const RANK = { common: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };
  if (key === 'hidden') return { key: 'mythic', label: '신화', color: '#a4402c', pct };

  let rank = RANK[gradeForPercentile(pct).key] ?? 1;
  if (key === 'legendary') rank = Math.max(rank, 4); // 전설 엔딩은 최소 전설
  const tier = GRADE_TIERS.find((t) => RANK[t.key] === rank) || GRADE_TIERS[GRADE_TIERS.length - 1];
  return { key: tier.key, label: tier.label, color: tier.color, pct };
}
