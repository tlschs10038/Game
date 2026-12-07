/**
 * v4.js — 자물쇠 선택지 · 유물 계승 · 과잉 리스크 · 이모지 궤적의 단일 구현.
 *
 * DOM 의존 없음. 브라우저(app.js)와 검증 스크립트가 같은 규칙을 본다.
 *   · 조건부 3번째 선택지: choice.requires (min_stats · items_all · traits_any)
 *   · 유물 계승: localStorage['sb.heirloom'] — 한 판에 하나, 다음 판 1턴부터 소지품
 *   · 과잉 리스크: 재산·평판이 92 이상이면 표적이 되고, 처음 넘는 순간 패널티
 *   · 이모지 궤적: 10턴의 손익·획득을 한 줄 블록으로
 * 모든 기능은 데이터에 없어도 동작한다(기존 게임 JSON 무수정 호환).
 */
import { evaluateCondition, STAT_KEYS } from './match-core.js';
import { itemById, traitById } from './destiny.js';
import { conditionSummary } from './codex.js';

export const STAT_LABEL = { health: '체력', wealth: '재산', luck: '운', reputation: '평판' };

/* ----------------------------- 자물쇠 선택지 ----------------------------- */

/**
 * 선택지의 해금 조건. choice.requires 가 없으면 그냥 열린 선택지다.
 * @returns {{gated:boolean, open:boolean, label:string, summary:string}}
 */
export function choiceRequirement(choice, ctx = {}) {
  const cond = choice?.requires;
  if (!cond || typeof cond !== 'object') {
    return { gated: false, open: true, label: '', summary: '' };
  }
  return {
    gated: true,
    open: evaluateCondition(cond, ctx),
    label: requirementLabel(cond),
    summary: conditionSummary(cond),
  };
}

/** 잠금 표시에 쓰는 짧은 이름. 특성·소지품 이름 → 없으면 수치 조건. */
export function requirementLabel(cond) {
  if (!cond) return '조건';
  const names = [
    ...(cond.items_all || []).map((id) => itemById(id)?.name || id),
    ...(cond.traits_any || []).map((id) => traitById(id)?.name || id),
  ];
  if (names.length) return names.join(' 또는 ');
  const stats = Object.entries(cond.min_stats || {}).map(([k, v]) => `${STAT_LABEL[k] || k} ${v}`);
  return stats.join(' · ') || '조건';
}

/** 해금 선택지를 지금 쓸 수 있는지 (시뮬레이터·검증기가 같은 함수를 쓴다). */
export const choiceAvailable = (choice, ctx = {}) => choiceRequirement(choice, ctx).open;

/* ------------------------------- 유물 계승 ------------------------------- */

export const HEIRLOOM_KEY = 'sb.heirloom';

/**
 * 저장된 계승 유물. id 로 지금의 소지품 정의를 다시 찾아 쓰고,
 * 정의가 사라졌으면 저장 당시의 이름만으로 복원한다.
 * @returns {null | {id,name,kind,tags?,roll?,guard?,final?,desc?,date?,at?,heirloom:true}}
 */
export function readHeirloom(storage) {
  try {
    const raw = storage?.getItem(HEIRLOOM_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object' || !saved.id) return null;
    const found = itemById(saved.id);
    if (found) return { ...found, heirloom: true, date: saved.date || null };
    return {
      id: saved.id,
      name: saved.name || saved.id,
      kind: saved.kind === '인연' ? '인연' : '소지품',
      tags: Array.isArray(saved.tags) ? saved.tags : [],
      desc: saved.desc || '',
      heirloom: true,
      date: saved.date || null,
    };
  } catch {
    return null;
  }
}

export function writeHeirloom(storage, item, date = null) {
  if (!item?.id) return false;
  try {
    storage?.setItem(HEIRLOOM_KEY, JSON.stringify({
      version: 1,
      id: item.id,
      name: item.name || item.id,
      kind: item.kind || '소지품',
      date,
      at: new Date().toISOString(),
    }));
    return true;
  } catch {
    return false;
  }
}

export function clearHeirloom(storage) {
  try {
    storage?.removeItem(HEIRLOOM_KEY);
    return true;
  } catch {
    return false;
  }
}

/** 시작 화면·결과 화면에 쓰는 한 줄. */
export const heirloomBadge = (item) => (item ? `✨ 계승 유물: ${item.name}` : '');

/* ------------------------------ 과잉 리스크 ------------------------------ */

export const OVERFLOW_AT = 92;
export const OVERFLOW_REARM = 86;

const OVERFLOW_RULES = {
  wealth: {
    label: '재산 과잉',
    short: '표적이 되었습니다',
    lines: [
      '통이 무거워지자 시선이 모였다. 누가 세를 세기 시작했다.',
      '“그 사람 돈 좀 있는데”라는 말이 하루 만에 온 장에 퍼졌다.',
      '경쟁자가 값을 먼저 올렸다. 내 몫만 남아 털렸다.',
    ],
    change: { wealth: -9, luck: -3 },
  },
  reputation: {
    label: '평판 과잉',
    short: '시기가 붙었습니다',
    lines: [
      '칭찬이 너무 커지자 누군가 옛이야기를 꺼냈다. 그게 시작이었다.',
      '이름이 앞서가니 뒷말이 따라왔다. 소문은 값을 매기지 않았다.',
      '으뜸이라는 말이 돌자, 두 번째들이 손을 맞잡았다.',
    ],
    change: { reputation: -8, luck: -2 },
  },
};

/** 92 이상인 수치들. */
export function overflowRisks(stats = {}) {
  return Object.keys(OVERFLOW_RULES)
    .filter((key) => (stats?.[key] ?? 0) >= OVERFLOW_AT)
    .map((key) => ({
      key,
      value: stats[key],
      label: OVERFLOW_RULES[key].label,
      short: OVERFLOW_RULES[key].short,
    }));
}

/** 처음 넘는 순간의 돌발 패널티(한 판에 수치별 한 번). */
export function overflowPenalty(key, seed = '') {
  const rule = OVERFLOW_RULES[key];
  if (!rule) return null;
  const n = rule.lines.length;
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) % 100003;
  return { key, change: { ...rule.change }, line: rule.lines[h % n], label: rule.label };
}

/* -------------------------------- 사인(死因) ------------------------------ */

const CAUSE = {
  health: [
    '몸을 아끼지 않겠다고 했더니, 몸이 먼저 사표를 냈다.',
    '남의 짐을 대신 지다가 내 등짐이 먼저 내려놓았다.',
    '한 끼 거르는 걸 용기라고 불렀다. 계산은 몸이 했다.',
    '걷는 일이 전부였는데, 걷는 다리가 먼저 그만두었다.',
  ],
  wealth: [
    '통장이 텅 비었다. 마지막 지출은 남을 위한 것이었다.',
    '남의 장부를 대신 지다가 내 잔고가 먼저 닫혔다.',
    '값을 깎아 준 만큼 내 몫이 사라졌다. 장사는 그렇게 배운다.',
    '한 푼 아끼려다 마지막 한 끼를 아꼈다.',
  ],
  reputation: [
    '소문이 발이 빨라, 내가 듣기 전에 온 마을이 다 알았다.',
    '이름을 크게 남기려다 이름표만 남았다.',
    '칭찬이 커지자 누군가 옛이야기를 꺼냈다. 그게 끝이었다.',
    '한 번의 말실수가 열 번의 설명보다 오래 남았다.',
  ],
  general: [
    '크게 걸었고 크게 잃었다. 도박은 아니었는데 결과는 닮았다.',
    '운이 한 번 비켜서자 그동안의 셈이 한꺼번에 청구됐다.',
    '아무것도 아닌 하루가 마지막 날이 될 줄은 몰랐다.',
    '끝까지 가려면 한 번만 참으면 됐다. 그 한 번을 몰랐다.',
  ],
  tags: [
    { tags: ['과감'], lines: ['과감은 좋았지만, 몸이 그만큼 빠르지 않았다.', '크게 베팅한 쪽이 늘 이기지는 않는다. 이번엔 졌다.'] },
    { tags: ['계산'], lines: ['셈은 맞았는데 사람이 틀렸다.', '숫자는 정확했고, 마음은 계산에 없었다.'] },
    { tags: ['안전'], lines: ['피하는 법만 배워서, 마지막 한 걸음을 못 디뎠다.', '조심한 만큼 기회도 조심스럽게 지나갔다.'] },
    { tags: ['탐욕'], lines: ['욕심은 마지막에 이자를 붙여 돌아온다. 정확히 그랬다.', '한 번 더, 그 한 번이 없었으면 살았다.'] },
  ],
};

function pickLine(list, seed) {
  let h = 0;
  for (const ch of String(seed)) h = (h * 33 + ch.charCodeAt(0)) % 100003;
  return list[h % list.length];
}

/**
 * 웃기고 밈이 되는 실패 사인 한 줄. 살아서 좋은 엔딩이면 null.
 * @returns {string|null}
 */
export function funnyCause({ survived = false, endingKey = 'bad', stats = {}, tags = {}, turn = 0, date = '' } = {}) {
  if (survived && endingKey !== 'bad') return null;
  const seed = `${date}:${endingKey}:${turn}:${Math.round(stats.health ?? 0)}:${Math.round(stats.wealth ?? 0)}`;

  // 태그가 뚜렷하면 그 이야기를 먼저 한다.
  const tagHit = CAUSE.tags
    .map((row) => ({ row, n: row.tags.reduce((acc, t) => acc + (tags?.[t] || 0), 0) }))
    .sort((a, b) => b.n - a.n)[0];
  const dominant = STAT_KEYS
    .map((k) => ({ k, v: stats[k] ?? 100 }))
    .filter(({ k }) => k === 'health' || k === 'wealth' || k === 'reputation')
    .sort((a, b) => a.v - b.v)[0];

  if (turn && turn <= 4 && dominant && dominant.v <= 12) return pickLine(CAUSE[dominant.k] || CAUSE.general, seed);
  if (dominant && dominant.v <= 20) return pickLine(CAUSE[dominant.k] || CAUSE.general, seed);
  if (tagHit && tagHit.n >= 3) return pickLine(tagHit.row.lines, seed);
  if (dominant && dominant.v <= 40) return pickLine(CAUSE[dominant.k] || CAUSE.general, seed);
  return pickLine(CAUSE.general, seed);
}

/* ------------------------------ 이모지 궤적 ------------------------------ */

export const EMOJI_LEGEND = [
  ['🟩', '크게 나아간 턴'],
  ['🟨', '조금 나아갔거나 오르내린 턴'],
  ['🟥', '손해 본 턴'],
  ['🟦', '소지품·인연을 얻은 턴'],
  ['⭐', '전설·히든 엔딩'],
  ['💀', '중도 탈락'],
  ['⬛', '끝난 뒤의 턴'],
];

const gainOf = (change = {}) => (change.health || 0) + (change.wealth || 0);

function cellFor(record) {
  if (!record) return '⬜';
  if (record.dead) return '💀';
  if (record.item) return '🟦';
  const gain = gainOf(record.change);
  if (record.tier === 'fail') return '🟥';
  if (gain >= 5) return '🟩';
  if (gain <= -1) return '🟥';
  return '🟨';
}

/**
 * 10턴 궤적 한 줄. 10칸 뒤에 전설·히든이면 ⭐ 를 붙인다.
 * @returns {{cells:string[], text:string}}
 */
export function journeyEmojis(records = [], { survived = true, endingKey = 'bad' } = {}) {
  const byTurn = new Map((records || []).map((r) => [r.turn, r]));
  // 장면 수는 이야기가 정한다 — 기록된 마지막 장면까지 궤적을 그린다(최소 10칸).
  const last = Math.max(10, ...(records || []).map((r) => Number(r.turn) || 0));
  const cells = [];
  for (let turn = 1; turn <= last; turn++) {
    const rec = byTurn.get(turn);
    cells.push(rec ? cellFor(rec) : '⬛');
  }
  const top = survived && (endingKey === 'legendary' || endingKey === 'hidden');
  const text = `${cells.join('')}${top ? '⭐' : ''}`;
  return { cells, text };
}

/** 화면·공유 문구에 쓰는 한 줄 설명. */
export const emojiLegendText = () => EMOJI_LEGEND.map(([e, t]) => `${e} ${t}`).join(' · ');
