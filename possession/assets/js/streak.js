/**
 * streak.js — 연속 플레이(스트릭)의 단일 구현.
 *
 * 데일리 아케이드(/Game/)와 살아본 적 없는 오늘(/Game/possession/)가 같은 origin·같은 키를 쓴다.
 *   localStorage['da.streak.v1'] = { v:1, days:['YYYY-MM-DD', ...], best:n }
 *
 * 규칙
 *  - 오늘(KST) 한 판을 끝내면 mark() 로 오늘을 적는다.
 *  - 연속 일수는 오늘(아직 안 했으면 어제)부터 하루씩 거슬러 올라가며 센다.
 *  - 3일부터 칭호가 붙고, 살아본 적 없는 오늘 시작 운에 부적 보정(+3, 7일부터 +4)이 붙는다.
 * 저장소를 못 쓰면 조용히 0일로 동작한다.
 */

export const STREAK_KEY = 'da.streak.v1';

export const STREAK_TIERS = [
  { days: 30, title: '한 달의 손', bonus: 5 },
  { days: 14, title: '보름의 손', bonus: 4 },
  { days: 7, title: '일주일의 손', bonus: 4 },
  { days: 3, title: '사흘의 손', bonus: 3 },
];

/** YYYY-MM-DD 에 일수를 더한 날짜 키. */
export function addDays(dateKey, delta) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  const t = Date.UTC(y, (m || 1) - 1, d || 1) + delta * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

function emptyState() {
  return { v: 1, days: [], best: 0 };
}

function read(storage) {
  try {
    const raw = storage?.getItem(STREAK_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.days)) return emptyState();
    return {
      v: 1,
      days: parsed.days.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)),
      best: Number(parsed.best) || 0,
    };
  } catch {
    return emptyState();
  }
}

function write(storage, state) {
  try {
    storage?.setItem(STREAK_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** 오늘(또는 어제)부터 이어진 연속 일수와 칭호. */
export function streakInfo(state, today) {
  const set = new Set(state.days);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (set.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  const tier = STREAK_TIERS.find((t) => count >= t.days) || null;
  return {
    count,
    best: Math.max(state.best || 0, count),
    todayMarked: set.has(today),
    title: tier ? tier.title : '',
    bonus: tier ? tier.bonus : 0,
    nextAt: nextTier(count)?.days || null,
  };
}

export function nextTier(count) {
  const rest = STREAK_TIERS.filter((t) => t.days > count).sort((a, b) => a.days - b.days);
  return rest[0] || null;
}

/** 오늘을 기록하고 최신 정보를 돌려준다. 같은 날 여러 번 불러도 하루로 센다. */
export function markToday(storage, today) {
  const state = read(storage);
  if (!state.days.includes(today)) {
    state.days.push(today);
    state.days.sort();
    if (state.days.length > 120) state.days = state.days.slice(-120);
    const info = streakInfo(state, today);
    state.best = Math.max(state.best || 0, info.count);
    write(storage, state);
  }
  return streakInfo(read(storage), today);
}

export function readStreak(storage, today) {
  return streakInfo(read(storage), today);
}

/** 화면에 쓰는 한 줄. 0일이면 빈 문자열. */
export function streakLine(info) {
  if (!info || !info.count) return '';
  const tail = info.title ? ` · ${info.title}` : '';
  return `🔥 ${info.count}일 연속${tail}`;
}
