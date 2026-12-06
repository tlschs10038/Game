/**
 * match-core.js — 이미지 매칭과 조건 판정의 단일 구현.
 * 브라우저(클라이언트)와 Node(스크립트)가 같은 함수를 쓴다. DOM 의존 없음.
 */

export const STAT_KEYS = ['health', 'wealth', 'luck', 'reputation'];

/** 이미지 풀이 시대별로 나뉘는 축. 새 시대를 넣으면 여기에도 함께 넣는다. */
export const IMAGE_ERAS = ['ancient', 'goryeo', 'joseon', 'modern_korea', 'contemporary', 'sci_future', 'fantasy'];

export const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

/** 32-bit 문자열 해시 → 0..1 */
export function hash01(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h / 4294967296;
}

/**
 * { min_stats, tags_all, tags_min, items_all, traits_any } 조건 판정
 * items_all / traits_any 는 id 또는 이름으로 대조한다(둘 다 허용).
 */
export function evaluateCondition(condition, { stats = {}, tags = {}, items = [], traits = [] } = {}) {
  if (!condition) return true;
  const min = condition.min_stats || {};
  for (const [k, v] of Object.entries(min)) {
    if ((stats[k] ?? 0) < v) return false;
  }
  const list = condition.tags_all || [];
  if (list.length) {
    const need = condition.tags_min ?? list.length;
    for (const t of list) {
      if ((tags[t] || 0) < need) return false;
    }
  }
  const itemsAll = condition.items_all || [];
  if (itemsAll.length) {
    const have = new Set();
    for (const it of items) { have.add(it.id); have.add(it.name); }
    for (const want of itemsAll) if (!have.has(want)) return false;
  }
  const traitsAny = condition.traits_any || [];
  if (traitsAny.length) {
    const have = new Set();
    for (const t of traits) { have.add(t.id); have.add(t.name); }
    if (!traitsAny.some((want) => have.has(want))) return false;
  }
  return true;
}

/** 엔딩 판정: legendary → normal → bad 순서로 처음 만족하는 것 */
export function pickEnding(endings, ctx) {
  for (const key of ['legendary', 'normal', 'bad']) {
    const e = endings?.[key];
    if (e && evaluateCondition(e.condition, ctx)) return key;
  }
  return 'bad';
}

/** stat_change 적용 + 0..100 클램프 */
export function applyChange(stats, change) {
  const next = {};
  for (const k of STAT_KEYS) {
    next[k] = clamp((stats[k] ?? 0) + (change?.[k] ?? 0));
  }
  return next;
}

export const isDead = (stats) => stats.health <= 0 || stats.wealth <= 0;

/** 이미지 후보 점수 */
function scoreEntry(entry, ev, gameData) {
  let s = 0;
  const wantCat = ev.visual_category || 'event';
  if (entry.category === wantCat) s += 4;
  if (ev.visual_group && entry.group === ev.visual_group) s += 5;
  if (gameData.visual_era && entry.tags?.includes(gameData.visual_era)) s += 3;
  for (const t of ev.visual_tags || []) {
    if (entry.tags?.includes(t)) s += 1.25;
  }
  // 다른 시대 전용 그림은 감점 (조선 게임에 사무실 창가가 나오지 않게)
  for (const era of IMAGE_ERAS) {
    if (era !== gameData.visual_era && entry.tags?.includes(era)) s -= 10;
  }
  const gid = gameData.meta?.game_id || 'game';
  s += hash01(`${gid}:${ev.turn}:${entry.id}`) * 0.9;
  return s;
}

/**
 * 10턴 비중복 이미지 배정.
 * @returns {{turns: Array, endings: Object, era: Object}}
 */
export function assignImages(gameData, manifest) {
  if (!gameData || !manifest?.entries?.length) return { turns: [], endings: {}, era: null };
  const base = manifest.base_path || 'images/pool/';
  const all = manifest.entries;
  const nonEnding = all.filter((e) => e.category !== 'ending');
  const used = new Set();

  // 시작 화면 히어로: 시대 이미지 중 첫 장
  const eraPool = nonEnding.filter((e) => e.category === 'era');
  const eraEntry = eraPool.find((e) => gameData.visual_era && e.group === gameData.visual_era) || eraPool[0] || null;
  const era = eraEntry ? { id: eraEntry.id, path: base + eraEntry.file, alt: eraEntry.alt_ko } : null;

  const events = [...(gameData.events || [])].sort((a, b) => a.turn - b.turn);
  const turns = events.map((ev) => {
    const wantCat = ev.visual_category || 'event';
    let pool = nonEnding.filter((e) => e.category === wantCat && !used.has(e.id));
    if (!pool.length) pool = nonEnding.filter((e) => !used.has(e.id));
    if (!pool.length) pool = nonEnding; // 극단적 폴백(중복 허용)
    let best = pool[0];
    let bestScore = -Infinity;
    for (const e of pool) {
      const s = scoreEntry(e, ev, gameData);
      if (s > bestScore) { bestScore = s; best = e; }
    }
    used.add(best.id);
    return {
      turn: ev.turn,
      id: best.id,
      path: base + best.file,
      alt: best.alt_ko || '',
      category: best.category,
    };
  });

  const endings = {};
  for (const kind of ['legendary', 'normal', 'bad', 'hidden']) {
    const pool = all.filter((e) => e.category === 'ending' && e.group === kind);
    const fallback = all.filter((e) => e.category === 'ending' && e.group === 'legendary');
    const usable = pool.length ? pool : (kind === 'hidden' ? fallback : []);
    if (!usable.length) continue;
    const pick = usable[Math.floor(hash01(`${gameData.meta?.game_id || ''}:ending:${kind}`) * usable.length) % usable.length];
    endings[kind] = { id: pick.id, path: base + pick.file, alt: pick.alt_ko || '' };
  }

  return { turns, endings, era };
}
