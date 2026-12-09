/**
 * clues.js — 3D 조사 단서 · 손전등 탐색 · 증거 제시 · 수집 세트의 데이터.
 *
 *  · 장면(날짜+턴)마다 3D 공간 좌표를 가진 단서 핫스팟을 둔다.
 *    좌표는 디오라마 월드 좌표(x 좌우, y 상하, z 깊이). 화면 중앙에서 조금 벗어나
 *    드래그로 시점을 돌려야 잘 보이는 자리도 섞어 둔다.
 *  · 어두운 장면(밤·창고)에는 손전등으로 비춰야 보이는 흔적을 둔다.
 *  · 핵심 장면에서는 소지품/단서를 '증거'로 내미는 선택을 연다.
 *  · 데이터는 전부 이 파일에 모아 두고, 게임 JSON 스키마는 건드리지 않는다.
 *
 * 수치 보너스는 판정·자물쇠 조건(min_stats)에 그대로 쓰인다 — 조사가 곧 전략이 된다.
 */

/** 단서 세트 — 날짜별 · 턴별. at 은 디오라마 월드 좌표. kind: core(이야기 단서) | look(그냥 관찰) */
export const CLUE_SETS = {
  '2026-12-07': {
    1: [
      { id: 'dp-ham', at: [-15, 5, -38], glyph: '🗄', stat: { luck: 2 }, flag: 'clue-ham', kind: 'core' },
      { id: 'dp-stove', at: [15, -7, -34], glyph: '🔥', stat: { luck: 1 }, kind: 'look' },
    ],
    2: [
      { id: 'dp-envelope', at: [-16, 8, -38], glyph: '✉', stat: { luck: 2 }, flag: 'clue-envelope', kind: 'core' },
      { id: 'dp-stamp', at: [15, -4, -32], glyph: '🔖', stat: { reputation: 2 }, flag: 'clue-stamp', kind: 'core' },
    ],
    3: [
      { id: 'dp-tracks', at: [-14, -8, -36], glyph: '👣', stat: { luck: 2 }, flag: 'clue-tracks', kind: 'core' },
      { id: 'dp-bike', at: [14, 4, -34], glyph: '🚲', stat: { luck: 1 }, kind: 'look' },
    ],
    4: [
      { id: 'dp-card', at: [-15, 6, -38], glyph: '🗂', stat: { reputation: 2 }, flag: 'clue-card', kind: 'core' },
      { id: 'dp-lamp', at: [15, -5, -32], glyph: '🪔', stat: { luck: 1 }, kind: 'look' },
    ],
    5: [
      { id: 'dp-bowl', at: [-14, -8, -36], glyph: '🍚', stat: { health: 2 }, flag: 'clue-bowl', kind: 'core' },
      { id: 'dp-photo', at: [14, 7, -40], glyph: '📷', stat: { reputation: 2 }, flag: 'clue-photo', kind: 'core' },
    ],
    6: [
      { id: 'dp-keys', at: [-14, 2, -34], glyph: '🗝', stat: { luck: 2 }, flag: 'clue-keys', kind: 'core' },
      { id: 'dp-coat', at: [15, 7, -38], glyph: '🧥', stat: { luck: 1 }, kind: 'look' },
    ],
    7: [
      { id: 'dp-registered', at: [-15, 4, -34], glyph: '📮', stat: { reputation: 2 }, flag: 'clue-registered', kind: 'core' },
      { id: 'dp-snow', at: [15, -6, -38], glyph: '❄', stat: { luck: 1 }, kind: 'look' },
    ],
    8: [
      { id: 'dp-gate', at: [-15, -2, -36], glyph: '🪵', stat: { luck: 2 }, flag: 'clue-gate', kind: 'core' },
      { id: 'dp-kettle', at: [15, -7, -32], glyph: '🫖', stat: { health: 1 }, kind: 'look' },
    ],
    9: [
      { id: 'dp-ridge', at: [-14, 9, -40], glyph: '🔥', stat: { luck: 2 }, flag: 'clue-ridge', kind: 'core' },
      { id: 'dp-cup', at: [15, -6, -34], glyph: '🍵', stat: { health: 1 }, kind: 'look' },
    ],
    10: [
      { id: 'dp-contract', at: [-15, 5, -38], glyph: '📜', stat: { reputation: 2 }, flag: 'clue-contract', kind: 'core' },
      { id: 'dp-ash', at: [16, -8, -32], glyph: '🪨', stat: { luck: 1 }, kind: 'look' },
    ],
    11: [
      { id: 'dp-stone', at: [-16, -6, -34], glyph: '🪨', stat: { health: 2 }, flag: 'clue-stone', kind: 'core' },
      { id: 'dp-scarf', at: [15, 6, -38], glyph: '🧣', stat: { luck: 1 }, kind: 'look' },
    ],
    12: [
      { id: 'dp-lock', at: [-12, -3, -30], glyph: '🔐', stat: { luck: 3 }, flag: 'clue-lock', kind: 'core' },
      { id: 'dp-note', at: [16, 10, -38], glyph: '📝', stat: { reputation: 2 }, flag: 'clue-note', kind: 'core' },
    ],
    13: [
      { id: 'dp-kiln', at: [-15, 3, -38], glyph: '🔥', stat: { health: 2 }, flag: 'clue-kiln', kind: 'core' },
      { id: 'dp-cane', at: [15, -7, -34], glyph: '🦯', stat: { luck: 1 }, kind: 'look' },
    ],
    14: [
      { id: 'dp-debtroll', at: [-15, 6, -36], glyph: '📃', stat: { reputation: 2 }, flag: 'clue-debtroll', kind: 'core' },
      { id: 'dp-seal', at: [16, -5, -32], glyph: '🔴', stat: { luck: 1 }, kind: 'look' },
    ],
    15: [
      { id: 'dp-letters', at: [-14, 4, -34], glyph: '✉', stat: { luck: 2 }, flag: 'clue-letters', kind: 'core' },
      { id: 'dp-roofs', at: [16, -8, -40], glyph: '🏘', stat: { reputation: 1 }, kind: 'look' },
    ],
  },
  '2026-12-08': {
    1: [
      { id: 'st-gauge', at: [-15, 6, -38], glyph: '📟', stat: { luck: 2 }, flag: 'clue-gauge', kind: 'core' },
      { id: 'st-murmur', at: [15, -6, -34], glyph: '🔊', stat: { luck: 1 }, kind: 'look' },
    ],
    2: [
      { id: 'st-capsule', at: [-16, 6, -38], glyph: '❄', stat: { luck: 3 }, flag: 'clue-capsule', kind: 'core' },
      { id: 'st-manifest', at: [17, 9, -34], glyph: '📋', stat: { reputation: 2 }, flag: 'clue-manifest', kind: 'core' },
    ],
    3: [
      { id: 'st-coffee', at: [-15, -3, -36], glyph: '☕', stat: { luck: 2 }, flag: 'clue-coffee', kind: 'core' },
      { id: 'st-tag', at: [15, 7, -32], glyph: '🏷', stat: { luck: 1 }, kind: 'look' },
    ],
    4: [
      { id: 'st-ring', at: [-15, -7, -36], glyph: '💍', stat: { luck: 2 }, flag: 'clue-ring', kind: 'core' },
      { id: 'st-bars', at: [15, 5, -34], glyph: '🖐', stat: { luck: 1 }, kind: 'look' },
    ],
    5: [
      { id: 'st-video', at: [16, 3, -36], glyph: '📺', stat: { luck: 2 }, flag: 'clue-video', kind: 'core' },
      { id: 'st-wrist', at: [-15, -6, -40], glyph: '⌚', stat: { reputation: 2 }, flag: 'clue-wrist', kind: 'core' },
    ],
    6: [
      { id: 'st-dust', at: [-15, 4, -38], glyph: '✍', stat: { luck: 2 }, flag: 'clue-dust', kind: 'core' },
      { id: 'st-pod', at: [15, -7, -34], glyph: '🛰', stat: { luck: 1 }, kind: 'look' },
    ],
    7: [
      { id: 'st-mirror', at: [-15, 6, -38], glyph: '🪞', stat: { luck: 2 }, flag: 'clue-mirror', kind: 'core' },
      { id: 'st-scar', at: [15, -5, -34], glyph: '🩹', stat: { health: 1 }, kind: 'look' },
    ],
    8: [
      { id: 'st-terminal', at: [-15, 4, -36], glyph: '🖥', stat: { luck: 2 }, flag: 'clue-terminal', kind: 'core' },
      { id: 'st-seven', at: [16, -6, -40], glyph: '7', stat: { reputation: 1 }, kind: 'look' },
    ],
    9: [
      { id: 'st-papers', at: [-14, 5, -38], glyph: '📄', stat: { reputation: 2 }, flag: 'clue-papers', kind: 'core' },
      { id: 'st-stamp', at: [15, -7, -32], glyph: '🔴', stat: { luck: 1 }, kind: 'look' },
    ],
    10: [
      { id: 'st-form', at: [-15, 6, -38], glyph: '📝', stat: { reputation: 2 }, flag: 'clue-form', kind: 'core' },
      { id: 'st-clock', at: [16, -5, -34], glyph: '⏱', stat: { luck: 1 }, kind: 'look' },
    ],
    11: [
      { id: 'st-original', at: [-14, 4, -34], glyph: '🧊', stat: { reputation: 3 }, flag: 'clue-original', kind: 'core' },
      { id: 'st-plate', at: [15, -8, -38], glyph: '🔖', stat: { health: 2 }, flag: 'clue-plate', kind: 'core' },
    ],
    12: [
      { id: 'st-voice', at: [-15, 6, -36], glyph: '📡', stat: { reputation: 2 }, flag: 'clue-voice', kind: 'core' },
      { id: 'st-two', at: [15, -6, -34], glyph: '2', stat: { luck: 1 }, kind: 'look' },
    ],
    13: [
      { id: 'st-kid', at: [-14, -4, -34], glyph: '🧒', stat: { luck: 3 }, flag: 'clue-kid', kind: 'core' },
      { id: 'st-tube', at: [15, 5, -38], glyph: '🧷', stat: { health: 1 }, kind: 'look' },
    ],
    14: [
      { id: 'st-cutter', at: [-15, 2, -36], glyph: '🔧', stat: { health: 2 }, flag: 'clue-cutter', kind: 'core' },
      { id: 'st-seat', at: [15, -7, -34], glyph: '💺', stat: { luck: 1 }, kind: 'look' },
    ],
    15: [
      { id: 'st-log', at: [-15, 5, -38], glyph: '📈', stat: { luck: 2 }, flag: 'clue-log', kind: 'core' },
      { id: 'st-comm', at: [16, -6, -34], glyph: '📨', stat: { reputation: 1 }, kind: 'look' },
    ],
  },
  '2026-12-10': {
    1: [
      { id: 'pt-knock', at: [-15, 5, -38], glyph: '🚪', stat: { luck: 2 }, flag: 'clue-knock', kind: 'core' },
      { id: 'pt-seal', at: [15, -6, -34], glyph: '🔴', stat: { luck: 1 }, flag: 'clue-seal', kind: 'look' },
    ],
    2: [
      { id: 'pt-sealpair', at: [-15, 5, -38], glyph: '🔴', stat: { luck: 2 }, flag: 'clue-sealpair', kind: 'core' },
      { id: 'pt-stove', at: [15, -6, -34], glyph: '🪵', stat: { luck: 1 }, flag: 'clue-stove', kind: 'look' },
    ],
    3: [
      { id: 'pt-lantern', at: [-15, 5, -38], glyph: '🔥', stat: { luck: 2 }, flag: 'clue-lantern', kind: 'core' },
      { id: 'pt-straw', at: [15, -6, -34], glyph: '🌾', stat: { health: 1 }, flag: 'clue-straw', kind: 'look' },
    ],
    4: [
      { id: 'pt-bundle', at: [-15, 5, -38], glyph: '🎒', stat: { luck: 2 }, flag: 'clue-bundle', kind: 'core' },
      { id: 'pt-shoes', at: [15, -6, -34], glyph: '👟', stat: { luck: 1 }, flag: 'clue-shoes', kind: 'look' },
    ],
    5: [
      { id: 'pt-pencil', at: [-15, 5, -38], glyph: '✍', stat: { luck: 2 }, flag: 'clue-pencil', kind: 'core' },
      { id: 'pt-news', at: [15, -6, -34], glyph: '📰', stat: { reputation: 1 }, flag: 'clue-news', kind: 'look' },
    ],
    6: [
      { id: 'pt-envelope', at: [-15, 5, -38], glyph: '✉', stat: { reputation: 2 }, flag: 'clue-envelope', kind: 'core' },
      { id: 'pt-nails', at: [15, -6, -34], glyph: '🖐', stat: { luck: 1 }, flag: 'clue-nails', kind: 'look' },
    ],
    7: [
      { id: 'pt-stamp', at: [-15, 5, -38], glyph: '🔴', stat: { reputation: 2 }, flag: 'clue-stamp', kind: 'core' },
      { id: 'pt-circle', at: [15, -6, -34], glyph: '⭕', stat: { luck: 1 }, flag: 'clue-circle', kind: 'look' },
    ],
    8: [
      { id: 'pt-lighter', at: [-15, 5, -38], glyph: '🔥', stat: { luck: 2 }, flag: 'clue-lighter', kind: 'core' },
      { id: 'pt-freshlead', at: [15, -6, -34], glyph: '🔴', stat: { luck: 1 }, flag: 'clue-freshlead', kind: 'look' },
    ],
    9: [
      { id: 'pt-ring', at: [-15, 5, -38], glyph: '🗝', stat: { luck: 2 }, flag: 'clue-ring', kind: 'core' },
      { id: 'pt-locker', at: [15, -6, -34], glyph: '🔒', stat: { luck: 1 }, flag: 'clue-locker', kind: 'look' },
    ],
    10: [
      { id: 'pt-photo', at: [-15, 5, -38], glyph: '📷', stat: { reputation: 2 }, flag: 'clue-photo', kind: 'core' },
      { id: 'pt-letter', at: [15, -6, -34], glyph: '✉', stat: { luck: 2 }, flag: 'clue-letter', kind: 'core' },
    ],
    11: [
      { id: 'pt-count', at: [-15, 5, -38], glyph: '📋', stat: { reputation: 2 }, flag: 'clue-count', kind: 'core' },
      { id: 'pt-frost', at: [15, -6, -34], glyph: '❄', stat: { health: 1 }, flag: 'clue-frost', kind: 'look' },
    ],
    12: [
      { id: 'pt-breaker', at: [-15, 5, -38], glyph: '🔌', stat: { luck: 2 }, flag: 'clue-breaker', kind: 'core' },
      { id: 'pt-hand', at: [15, -6, -34], glyph: '🖐', stat: { health: 2 }, flag: 'clue-hand', kind: 'core' },
    ],
    13: [
      { id: 'pt-wall', at: [-15, 5, -38], glyph: '✍', stat: { reputation: 2 }, flag: 'clue-wall', kind: 'core' },
      { id: 'pt-ash', at: [15, -6, -34], glyph: '🔥', stat: { luck: 1 }, flag: 'clue-ash', kind: 'look' },
    ],
    14: [
      { id: 'pt-debt', at: [-15, 5, -38], glyph: '📃', stat: { reputation: 2 }, flag: 'clue-debt', kind: 'core' },
      { id: 'pt-voice', at: [15, -6, -34], glyph: '🔊', stat: { luck: 2 }, flag: 'clue-voice', kind: 'core' },
    ],
    15: [
      { id: 'pt-crane', at: [-15, 5, -38], glyph: '🏗', stat: { luck: 1 }, flag: 'clue-crane', kind: 'look' },
      { id: 'pt-tea', at: [15, -6, -34], glyph: '🍵', stat: { health: 2 }, flag: 'clue-tea', kind: 'core' },
    ],
  },
};

/** 손전등 탐색 — 어두운 장면에서만. spots 의 at 도 월드 좌표. */
export const SCAN_SETS = {
  '2026-12-07': {
    7: { spots: [{ id: 'sc-snow', at: [-14, -6, -34], glyph: '👣' }, { id: 'sc-wall', at: [14, 6, -38], glyph: '✍' }, { id: 'sc-lamp', at: [0, 12, -42], glyph: '🏮' }] },
  },
  '2026-12-08': {
    6: { spots: [{ id: 'sc-locker', at: [-15, -4, -36], glyph: '🔒' }, { id: 'sc-marks', at: [14, 8, -34], glyph: '✍' }, { id: 'sc-seat', at: [0, -9, -30], glyph: '🪑' }] },
    11: { spots: [{ id: 'sc-caps', at: [-14, 3, -34], glyph: '🧊' }, { id: 'sc-name', at: [15, -5, -38], glyph: '🏷' }, { id: 'sc-frost', at: [3, 11, -42], glyph: '❄' }] },
  },
  '2026-12-10': {
    3: { spots: [{ id: 'sc-pt-door', at: [-14, 2, -34], glyph: '🚪' }, { id: 'sc-pt-blanket', at: [14, -6, -36], glyph: '🛏' }, { id: 'sc-pt-wall', at: [2, 10, -42], glyph: '✍' }] },
    12: { spots: [{ id: 'sc-pt-breaker', at: [-15, 4, -34], glyph: '🔌' }, { id: 'sc-pt-frost', at: [15, -7, -38], glyph: '❄' }, { id: 'sc-pt-hook', at: [0, 12, -44], glyph: '🏗' }] },
  },
};

/**
 * 증거 제시 — 상대에게 내 소지품·단서를 들이미는 장면.
 * accept.any 에는 소지품 id 또는 단서 flag 를 넣는다.
 */
export const EVIDENCE = {
  '2026-12-07': {
    12: {
      any: ['clue-lock', 'mk-lantern', 'clue-envelope'],
      stat: { reputation: 4, luck: 2 },
      flag: 'parcel-open',
    },
  },
  '2026-12-08': {
    9: { any: ['clue-manifest', 'clue-capsule', 'sf-chip'], stat: { reputation: 5 }, flag: 'confronted' },
    14: { any: ['clue-original', 'clue-plate', 'sf-chip'], stat: { reputation: 4, health: 2 } },
  },
  '2026-12-10': {
    13: { any: ['clue-photo', 'clue-letter', 'clue-wall', 'mk-notebook'], stat: { reputation: 5, luck: 2 }, flag: 'showed-proof' },
    14: { any: ['clue-wall', 'clue-letter', 'clue-debt'], stat: { reputation: 4, health: 2 } },
  },
};

/** 수집 세트 — 모으면 배경 로어가 열리고 시작 보너스가 붙는다. */
export const SETS = [
  { id: 'postman', ids: ['mk-notebook', 'mk-lantern', 'mk-badge'], bonus: { luck: 2 } },
  { id: 'orbit', ids: ['sf-chip', 'sf-orbital', 'sf-oxygen'], bonus: { reputation: 2 } },
  { id: 'joseon', ids: ['jo-ledger', 'jo-sword', 'jo-abacus'], bonus: { luck: 1 } },
];

const has = (row, id) => !!row && Object.prototype.hasOwnProperty.call(row, id);

/** 이 장면의 3D 단서 목록. */
export function cluesFor(date, turn) {
  const set = CLUE_SETS[date];
  if (!set) return [];
  return (set[turn] || []).map((c) => ({ ...c }));
}

/** 이 장면의 손전등 탐색 설정(없으면 null). */
export function scanFor(date, turn) {
  const set = SCAN_SETS[date];
  if (!set || !set[turn]) return null;
  return { spots: set[turn].spots.map((s) => ({ ...s })) };
}

/** 이 장면의 증거 제시 설정(없으면 null). */
export function evidenceFor(date, turn) {
  const set = EVIDENCE[date];
  if (!set || !set[turn]) return null;
  return { ...set[turn], turn, date };
}

/** 제시한 것이 정답인가 — 소지품 id 또는 단서 flag 로 맞춘다. */
export function evidenceMatches(cfg, pick) {
  if (!cfg || !pick) return false;
  return (cfg.accept = cfg.accept || cfg.any || []).includes(pick);
}

/**
 * 지금까지 모은 코드스로 완성된 세트.
 * @param {{items?:object, traits?:object}} codex
 */
export function completedSets(codex) {
  const items = codex?.items || {};
  return SETS.filter((s) => s.ids.every((id) => has(items, id)));
}

/** 완성된 세트의 시작 보너스 합. */
export function setBonus(codex) {
  const out = { health: 0, wealth: 0, luck: 0, reputation: 0 };
  for (const s of completedSets(codex)) {
    for (const [k, v] of Object.entries(s.bonus || {})) out[k] = (out[k] || 0) + v;
  }
  return out;
}

/** 세트 진행도 — 도감 화면 표시용. */
export function setProgress(codex) {
  const items = codex?.items || {};
  return SETS.map((s) => ({
    id: s.id,
    have: s.ids.filter((id) => has(items, id)).length,
    total: s.ids.length,
    done: s.ids.every((id) => has(items, id)),
  }));
}
