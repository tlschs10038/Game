/**
 * codex.js — 운명 도감의 수집률·마일스톤·잠금 힌트.
 *
 * localStorage['sb.codex.v1'] 의 모양({version,traits,items,endings})은 그대로 두고,
 * 그 위에서 "얼마나 모았는지"를 하나의 규칙으로 계산한다. DOM 의존 없음(Node 검증 가능).
 *
 * 수집률 = (모은 특성 + 모은 소지품·인연 + 발견한 엔딩 종류) / (17 + 48 + 4)
 *   · 엔딩은 날짜별 제목이 아니라 '전설·현실·몰락·히든' 네 종류를 기준으로 센다.
 *     날짜가 늘어나도 100%가 영원히 멀어지지 않게 하기 위해서다.
 */
import { TRAITS, ITEM_PACKS, traitOdds, totalItemCount, itemById } from './destiny.js';

export const CODEX_KEY = 'sb.codex.v1';
export const ENDING_KINDS = ['legendary', 'normal', 'bad', 'hidden'];
export const ENDING_KIND_LABEL = { legendary: '전설', normal: '현실', bad: '몰락', hidden: '히든' };
export const ERA_LABEL = {
  ancient: '삼국·고대',
  goryeo: '고려',
  joseon: '조선',
  modern_korea: '근대·개화기',
  contemporary: '현대',
  sci_future: '미래',
  fantasy: '판타지',
  default: '기타',
};

/** 15 / 40 / 70 / 100% 마일스톤. 칭호는 화면·카드·도감 헤더에 함께 쓰인다. */
export const MILESTONES = [
  { pct: 15, title: '견습 기록자', glyph: 'Ⅰ', color: '#7c7466', perk: '시작 화면에 칭호가 붙습니다' },
  { pct: 40, title: '운명 수집가', glyph: 'Ⅱ', color: '#3f6b60', perk: '결과 카드에 칭호가 함께 인쇄됩니다' },
  { pct: 70, title: '시대의 목격자', glyph: 'Ⅲ', color: '#44507f', perk: '도감 수집률 바가 금빛으로 물듭니다' },
  { pct: 100, title: '전생의 지배자', glyph: 'Ⅳ', color: '#a4402c', perk: '모든 칸이 채워지고 Ⅳ 칭호가 남습니다' },
];

export const emptyCodex = () => ({ version: 1, traits: {}, items: {}, endings: {} });

export function normalizeCodex(raw) {
  if (!raw || typeof raw !== 'object') return emptyCodex();
  if (raw.version !== 1) return emptyCodex();
  return {
    version: 1,
    traits: raw.traits && typeof raw.traits === 'object' ? raw.traits : {},
    items: raw.items && typeof raw.items === 'object' ? raw.items : {},
    endings: raw.endings && typeof raw.endings === 'object' ? raw.endings : {},
  };
}

/** 'YYYY-MM-DD:key' 저장 키에서 엔딩 종류만 뽑는다. 예전 기록도 그대로 읽힌다. */
export function endingKindOf(storageKey) {
  const key = String(storageKey || '');
  const tail = key.slice(key.lastIndexOf(':') + 1);
  return ENDING_KINDS.includes(tail) ? tail : null;
}

export function endingKinds(codex) {
  const found = new Set();
  for (const k of Object.keys(codex?.endings || {})) {
    const kind = endingKindOf(k);
    if (kind) found.add(kind);
  }
  return found;
}

/**
 * 도감 집계 + 수집률.
 * @returns {{traits,traitsTotal,items,itemsTotal,endings,endingKinds,endingKindsTotal,got,total,pct}}
 */
export function codexCounts(codex) {
  const c = normalizeCodex(codex);
  const traits = Object.keys(c.traits).length;
  const items = Object.keys(c.items).length;
  const kinds = endingKinds(c);
  const traitsTotal = TRAITS.length;
  const itemsTotal = totalItemCount();
  const endingKindsTotal = ENDING_KINDS.length;
  const got = traits + items + kinds.size;
  const total = traitsTotal + itemsTotal + endingKindsTotal;
  const pct = got >= total ? 100 : Math.floor((got / total) * 100);
  return {
    traits,
    traitsTotal,
    items,
    itemsTotal,
    endings: Object.keys(c.endings).length,
    endingKinds: kinds.size,
    endingKindsTotal,
    got,
    total,
    pct,
  };
}

export const completionPct = (codex) => codexCounts(codex).pct;

/** 지금 수집률로 얻은 가장 높은 칭호(없으면 null). */
export function milestoneFor(pct) {
  let out = null;
  for (const m of MILESTONES) if (pct >= m.pct) out = m;
  return out;
}

/** 다음 목표까지 남은 %p (다 모았으면 null). */
export function nextMilestone(pct) {
  return MILESTONES.find((m) => pct < m.pct) || null;
}

export function milestoneLevel(pct) {
  return MILESTONES.filter((m) => pct >= m.pct).length;
}

export const titleOf = (pct) => milestoneFor(pct)?.title || null;

/* ------------------------------- 잠금 힌트 ------------------------------- */

const TRAIT_FLAVOR = [
  ['roll', '판정 성공률을 밀어 올린다'],
  ['great', '대성공 구간을 넓힌다'],
  ['guard', '잃는 수치를 줄여 준다'],
  ['items', '인연 한 사람과 함께 시작한다'],
  ['mid', '5턴 결산에서 힘이 붙는다'],
];

/** 잠긴 특성 한 줄 힌트: 등급 · 확률 · 무엇을 해 주는지. */
export function traitHint(trait, { wild = false } = {}) {
  const pct = traitOdds(trait, { wild }) * 100;
  const odds = pct >= 10 ? String(Math.round(pct)) : pct.toFixed(1);
  const rarity = { common: '일반', rare: '희귀', epic: '영웅', mythic: '신화' }[trait?.rarity] || '일반';
  const flavor = TRAIT_FLAVOR.filter(([k]) => trait?.[k]).map(([, text]) => text).slice(0, 2);
  const how = trait?.rarity === 'common' ? '다시 뽑기에서 흔히 나온다' : '다시 뽑기에서 드물게 나온다';
  return `${rarity} · 약 ${odds}% — ${flavor.length ? flavor.join(', ') : '시작 수치를 바꾼다'} (${how})`;
}

/** 잠긴 소지품 힌트: 어느 시대의 어떤 선택에서 나오는지. */
export function itemHint(item, era) {
  const eraLabel = ERA_LABEL[era] || era || '어느 시대';
  const tag = (item?.tags || [])[0];
  if (!tag) return `${eraLabel} 시대의 선택에서 획득`;
  if (item?.kind === '인연') return `${eraLabel} · '${tag}' 태그 선택에서 인연으로 획득`;
  return `${eraLabel} · '${tag}' 태그 선택에서 획득`;
}

const STAT_KO = { health: '체력', wealth: '재산', luck: '운', reputation: '평판' };

/** 조건 객체를 사람이 읽는 한 줄로. 예: "평판 70 · 운 55 · 의리 2회 · 오래된 장부". */
export function conditionSummary(condition) {
  if (!condition) return '조건 없음';
  const bits = [];
  for (const [k, v] of Object.entries(condition.min_stats || {})) bits.push(`${STAT_KO[k] || k} ${v}`);
  const tags = condition.tags_all || [];
  if (tags.length) {
    const need = condition.tags_min ?? tags.length;
    bits.push(`${tags.join('/')} ${need}회`);
  }
  for (const it of condition.items_all || []) bits.push(itemById(it)?.name || it);
  for (const t of condition.traits_any || []) {
    const hit = TRAITS.find((x) => x.id === t || x.name === t);
    bits.push(hit?.name || t);
  }
  return bits.length ? bits.join(' · ') : '조건 없음';
}

/**
 * 잠긴 엔딩 종류의 힌트. 지금 열려 있는 시대(gameData)의 조건을 그대로 요약하므로
 * 새 시대 JSON 이 들어와도 자동으로 맞는 힌트가 된다.
 */
export function endingHint(kind, gameData) {
  if (!gameData) return '한 판을 끝까지 넘겨 보세요';
  if (kind === 'hidden') {
    if (!gameData.hidden_ending) return '이 시대에는 히든 엔딩이 없습니다';
    return `특별 조건 — ${conditionSummary(gameData.hidden_ending.condition)}`;
  }
  const e = gameData.endings?.[kind];
  if (!e) return '이 시대에는 없는 엔딩';
  return `${e.title} — ${conditionSummary(e.condition)}`;
}

/* ------------------------------ 읽기/쓰기 ------------------------------ */
export function readCodex(storage) {
  try {
    const raw = storage?.getItem(CODEX_KEY);
    if (!raw) return emptyCodex();
    return normalizeCodex(JSON.parse(raw));
  } catch {
    return emptyCodex();
  }
}

export function writeCodex(storage, codex) {
  try {
    storage?.setItem(CODEX_KEY, JSON.stringify(codex));
    return true;
  } catch {
    return false;
  }
}

/** 아이템 팩 전체를 시대 라벨과 함께. 잠금 힌트에 쓴다. */
export function itemsByEra() {
  return ITEM_PACKS;
}
