/**
 * secrets.js — 숨은 연출(이스터에그) 3종의 상태와 판정.
 *
 *  ① 하늘 톡 다섯 번  → 무대 조명이 금빛·오로라로 물들고, 한 판에 한 번 운 +1
 *  ② 타이틀 로고 톡 일곱 번 → '어느 평행세계의 쪽지' 비밀 쪽지
 *  ③ 특정 소지품·운명과 함께 엔딩 → 결과 화면에 비밀 인장 + 한 줄 후일담
 *
 * 공식 UI 어디에도 조건을 적지 않는다(스포일러 금지). 찾은 사람만 브라우저 기록에 남는다.
 * 판정 함수는 DOM 없이 돌아가므로 검사·재현에 그대로 쓸 수 있다.
 */

export const SECRET_KEY = 'sb.secrets.v1';

/** ① 하늘 연출이 주는 운. */
export const SKY_SECRET_LUCK = 1;

/** ③ 엔딩 비밀 인장 — 위에서부터 먼저 맞는 하나. */
export const STAMPS = [
  { id: 'lantern', glyph: '燈', has: ({ items }) => items.some((it) => it && it.id === 'mk-lantern') },
  { id: 'ledger', glyph: '記', has: ({ items }) => items.some((it) => it && it.id === 'mk-notebook') },
  { id: 'fate', glyph: '運', has: ({ traits }) => traits.some((tr) => tr && tr.id === 'child-of-fate') },
  { id: 'bag', glyph: '三', has: ({ items }) => items.length >= 3 },
];

/** 저장된 숨은 기록. 깨져 있어도 게임은 그대로 돈다. */
export function readSecrets(store = null) {
  const box = store || (typeof localStorage !== 'undefined' ? localStorage : null);
  const empty = { v: 1, sky: 0, note: 0, stamps: {}, total: 0 };
  if (!box) return empty;
  try {
    const raw = box.getItem(SECRET_KEY);
    if (!raw) return empty;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return empty;
    return {
      v: 1,
      sky: Number(data.sky) || 0,
      note: Number(data.note) || 0,
      stamps: data.stamps && typeof data.stamps === 'object' ? data.stamps : {},
      total: Number(data.total) || 0,
    };
  } catch {
    return empty;
  }
}

/**
 * 숨은 기록 하나를 남긴다.
 * @returns {{count:number, first:boolean, total:number}}
 */
export function noteSecret(id, store = null) {
  const box = store || (typeof localStorage !== 'undefined' ? localStorage : null);
  const data = readSecrets(box);
  const before = id === 'note' ? data.note : id === 'sky' ? data.sky : Number(data.stamps[id]) || 0;
  if (id === 'note') data.note = before + 1;
  else if (id === 'sky') data.sky = before + 1;
  else data.stamps[id] = before + 1;
  data.total = (data.sky || 0) + (data.note || 0) + Object.values(data.stamps).reduce((n, v) => n + (Number(v) || 0), 0);
  try { box?.setItem(SECRET_KEY, JSON.stringify(data)); } catch { /* 저장소 차단 */ }
  return { count: before + 1, first: before === 0, total: data.total };
}

/**
 * 이번 판이 비밀 인장을 받을 자격이 있는가.
 * @param {{survived?:boolean, endingKey?:string, items?:Array, traits?:Array}} run
 * @returns {{id:string, glyph:string}|null}
 */
export function secretStampFor({ survived = true, items = [], traits = [] } = {}) {
  if (!survived) return null;
  const run = { items: Array.isArray(items) ? items : [], traits: Array.isArray(traits) ? traits : [] };
  const hit = STAMPS.find((s) => {
    try { return s.has(run); } catch { return false; }
  });
  return hit ? { id: hit.id, glyph: hit.glyph } : null;
}
