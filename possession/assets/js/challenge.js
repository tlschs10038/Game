/**
 * challenge.js — 오늘의 챌린지 한 가지.
 *
 * 날짜(KST)로 고정된 미션 하나를 골라 시작 화면·HUD 에 보여 주고,
 * 엔딩에서 달성 여부를 판정해 결과 카드에 금빛 배지로 찍는다.
 * 미션은 수치·모드·소지품·복선만 보므로 어떤 게임 JSON 에도 그대로 적용된다.
 */
const MISSIONS = [
  { id: 'wealth', key: 'challenge.wealth', test: (r) => (r.stats?.wealth ?? 0) >= 60 },
  { id: 'reputation', key: 'challenge.reputation', test: (r) => (r.stats?.reputation ?? 0) >= 65 },
  { id: 'luck', key: 'challenge.luck', test: (r) => (r.stats?.luck ?? 0) >= 70 },
  { id: 'health', key: 'challenge.health', test: (r) => (r.stats?.health ?? 0) >= 45 },
  { id: 'wild', key: 'challenge.wild', test: (r) => !!r.wild },
  { id: 'items', key: 'challenge.items', test: (r) => (r.items || 0) >= 3 },
  { id: 'ending', key: 'challenge.ending', test: (r) => ['normal', 'legendary', 'hidden'].includes(r.endingKey) },
  { id: 'echo', key: 'challenge.echo', test: (r) => (r.echoes || 0) >= 1 },
];

const STORE = 'sb.challenge.v1';

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i++) {
    h ^= String(str).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 그 날의 미션. 날짜가 같으면 언제 열어도 같은 미션이다. */
export function challengeFor(dateKey) {
  const m = MISSIONS[hash(`challenge@${dateKey}`) % MISSIONS.length];
  return { ...m, date: dateKey };
}

/**
 * 달성 판정. 10턴을 끝까지 간 판에서만 true 가 될 수 있다.
 * @param {{survived:boolean, stats:object, wild:boolean, items:number, endingKey:string, echoes:number}} run
 */
export function challengePassed(mission, run = {}) {
  if (!mission || !run.survived) return false;
  try { return !!mission.test(run); } catch { return false; }
}

/** 오늘 이미 깬 기록 — 시작 화면에 조용히 표시한다. */
export function readCleared(storage, dateKey) {
  try {
    const raw = storage?.getItem(STORE);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return v && v.date === dateKey ? v : null;
  } catch { return null; }
}

export function markCleared(storage, dateKey, id) {
  try { storage?.setItem(STORE, JSON.stringify({ date: dateKey, id, at: Date.now() })); } catch { /* noop */ }
}

export const challenges = MISSIONS;
