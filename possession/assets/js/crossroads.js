/**
 * crossroads.js — 엔딩 뒤 '만약 그때 다른 선택을 했다면' 미리보기와 2회차 수집 힌트.
 *
 * DOM 의존 없음(Node 검증 가능). 확률·수치·엔딩 판정은 건드리지 않고,
 * 이미 지나온 판(state.turns · state.path)과 그날의 JSON 만 다시 읽는다.
 *   · 갈림길 = 자물쇠가 있던 턴 · 주사위가 어긋난 턴 · 수치가 크게 움직인 턴
 *   · 힌트는 고르지 않은 쪽의 '무게중심'(가장 크게 움직이는 수치)으로 고른다.
 * 스포일러를 피하려고 결과 문장(outcome_text)은 절대 쓰지 않는다.
 */
import { STAT_KEYS } from './match-core.js';

export const MAX_CROSSROADS = 3;

const STAT_KO = { health: '체력', wealth: '재산', luck: '운', reputation: '평판' };
const STAT_EN = { health: 'health', wealth: 'wealth', luck: 'luck', reputation: 'standing' };

const TAG_EN = {
  계산: 'counting', 정직: 'honesty', 과감: 'nerve', 안전: 'safety', 의리: 'loyalty',
  탐욕: 'greed', 순응: 'compliance', 책임: 'duty', 자립: 'independence', 이기: 'self-interest', 검소: 'frugality',
};

const PHRASES = {
  ko: {
    locked: (turn) => `${turn}턴에 닫혀 있던 문이다. 이번 생에는 열리지 않았지만, 다른 생에는 그 길로 걸었을 것이다.`,
    opened: (turn) => `${turn}턴에 당신은 열린 문을 골랐다. 그 문이 닫혀 있었다면 이 생은 다른 문장이 되었을 것이다.`,
    door: (turn) => `${turn}턴에는 다른 문도 있었다. 고르지 않은 쪽에도 나름의 하루가 있었다.`,
    dice: (turn) => `${turn}턴의 주사위가 반대로 나왔다면, 같은 선택도 다른 문장이 되었을 것이다.`,
    wealth: '그 길은 주머니를 먼저 보았다. 무게는 늘고, 묻는 말은 줄었을 것이다.',
    reputation: '그 길은 이름을 남겼다. 잃는 것도 있었지만, 사람들이 그 이름을 불렀을 것이다.',
    health: '그 길은 몸을 아꼈다. 다음 날 걸음이 조금 가벼웠을 것이다.',
    luck: '그 길은 운에 맡겼다. 주사위가 다른 얼굴을 보여 줬을지도 모른다.',
    quiet: '그 길도 조용했다. 다만 손에 남는 것이 조금 달랐을 것이다.',
  },
  en: {
    locked: (turn) => `A door that stayed shut at turn ${turn}. Not in this life — but in another, that was the road you walked.`,
    opened: (turn) => `At turn ${turn} you took the door that was open. Had it stayed shut, this life would read differently.`,
    door: (turn) => `Turn ${turn} had another door. The road you did not take had a day of its own.`,
    dice: (turn) => `If the dice at turn ${turn} had fallen the other way, the same choice would be another sentence.`,
    wealth: 'That road looked at the purse first. Heavier, and it asked fewer questions.',
    reputation: 'That road kept a name. It would have cost you, and people would have said it aloud.',
    health: 'That road spared the body. You would have walked lighter into the next day.',
    luck: 'That road left it to chance. The dice might have shown another face.',
    quiet: 'That road was quiet too. Only what stayed in your hands would have been different.',
  },
};

const sumAbs = (change = {}) => STAT_KEYS.reduce((a, k) => a + Math.abs(Number(change[k]) || 0), 0);
const sum = (change = {}) => STAT_KEYS.reduce((a, k) => a + (Number(change[k]) || 0), 0);

/** 고르지 않은 쪽의 무게중심 — 가장 크게 움직이는 수치. */
export function weightOf(choice) {
  let key = 'quiet';
  let best = 0;
  for (const k of STAT_KEYS) {
    const v = Math.abs(Number(choice?.stat_change?.[k]) || 0);
    if (v > best) { best = v; key = k; }
  }
  return best >= 2 ? key : 'quiet';
}

function difference(alt, chosen) {
  let diff = 0;
  for (const k of STAT_KEYS) diff += Math.abs((Number(alt.stat_change?.[k]) || 0) - (Number(chosen.stat_change?.[k]) || 0));
  return diff;
}

/**
 * 이번 생의 갈림길 2~3개.
 * @param {object} gameData  그날의 game_data
 * @param {{turns:Array, path?:string[]}} run  state.turns (turn·tier·change·item·id·label)
 * @param {{lang?:'ko'|'en', needOf?:(choice:object)=>string}} opts
 */
export function crossroadsFor(gameData, run, opts = {}) {
  const { lang = 'ko', needOf = () => '' } = opts;
  const P = PHRASES[lang] || PHRASES.ko;
  const turns = run?.turns || [];
  if (!gameData?.events) return [];

  const rows = [];
  for (const ev of gameData.events) {
    const rec = turns.find((t) => Number(t.turn) === Number(ev.turn));
    if (!rec) continue;
    const chosen = ev.choices.find((c) => c.id === rec.id)
      || ev.choices.find((c) => c.label === rec.label);
    if (!chosen) continue;
    const others = ev.choices.filter((c) => c !== chosen);
    if (!others.length) continue;

    // 다른 길 중 '가장 다른' 쪽 — 자물쇠가 있던 턴이면 그 문을 먼저 본다.
    const gated = others.filter((c) => c.requires);
    const pool = (!chosen.requires && gated.length) ? gated : others;
    const best = pool.slice().sort((a, b) => (
      (difference(b, chosen) + (b.requires ? 6 : 0) + sumAbs(b.stat_change) / 3)
      - (difference(a, chosen) + (a.requires ? 6 : 0) + sumAbs(a.stat_change) / 3)
    ))[0];

    const gatedTurn = ev.choices.some((c) => c.requires);
    const risked = others.some((c) => c.check) || !!chosen.check;
    const kind = gatedTurn ? 'door' : rec.tier === 'fail' ? 'dice' : 'swing';
    const score = sumAbs(chosen.stat_change) * 0.6
      + (gatedTurn ? 26 : 0)
      + (rec.tier === 'fail' ? 22 : 0)
      + (ev.is_issue_event ? 6 : 0)
      + (rec.item ? 8 : 0)
      + (chosen.flag || best.flag ? 10 : 0)
      + (risked ? 4 : 0);

    const need = best.requires ? needOf(best) : '';
    let hint;
    if (kind === 'door' && chosen.requires) hint = P.opened(ev.turn);
    else if (kind === 'door' && best.requires) hint = P.locked(ev.turn, need);
    else if (kind === 'door') hint = P.door(ev.turn);
    else if (kind === 'dice') hint = P.dice(ev.turn);
    else hint = P[weightOf(best)] || P.quiet;

    rows.push({
      turn: ev.turn,
      kind,
      score,
      chosen: { id: chosen.id, label: chosen.label },
      other: { id: best.id, label: best.label, locked: !!best.requires, need },
      hint,
    });
  }

  rows.sort((a, b) => b.score - a.score || a.turn - b.turn);
  const picked = [];
  for (const row of rows) {
    if (picked.length >= MAX_CROSSROADS) break;
    if (picked.some((p) => p.turn === row.turn)) continue;
    picked.push(row);
  }
  return picked.sort((a, b) => a.turn - b.turn).map(({ score, ...rest }) => rest);
}

/* ------------------------------ 조건 사람말 ------------------------------ */

/** 조건 객체 → 사람이 읽는 조각들. 예: ['평판 41', '재산 30', '정직 2회', '오래된 장부'] */
export function conditionBits(condition, opts = {}) {
  const { lang = 'ko', names = {} } = opts;
  if (!condition) return [];
  const STAT = lang === 'en' ? STAT_EN : STAT_KO;
  const bits = [];
  for (const [k, v] of Object.entries(condition.min_stats || {})) bits.push(`${STAT[k] || k} ${v}`);
  const tags = condition.tags_all || [];
  if (tags.length) {
    const need = condition.tags_min ?? tags.length;
    const shown = lang === 'en' ? tags.map((t) => TAG_EN[t] || t) : tags;
    bits.push(lang === 'en' ? `${shown.join('/')} ×${need}` : `${shown.join('/')} ${need}회`);
  }
  for (const id of condition.items_all || []) bits.push(names.item ? names.item(id) : id);
  for (const id of condition.traits_any || []) bits.push(names.trait ? names.trait(id) : id);
  return bits;
}

/**
 * 아직 못 본 것 중 다음 판에 노릴 만한 것 — 엔딩 종류 2~3개 + 이 시대의 자물쇠 문.
 * @param {object} gameData
 * @param {Iterable<string>} foundKinds 이미 발견한 엔딩 종류
 */
export function collectionTargets(gameData, foundKinds = [], opts = {}) {
  const found = new Set(foundKinds);
  const endings = [];
  for (const kind of ['hidden', 'legendary', 'normal', 'bad']) {
    if (found.has(kind)) continue;
    const e = kind === 'hidden' ? gameData?.hidden_ending : gameData?.endings?.[kind];
    if (!e) continue;
    endings.push({
      kind,
      title: e.title || '',
      bits: conditionBits(e.condition, opts),
    });
  }
  const doors = [];
  for (const ev of gameData?.events || []) {
    for (const c of ev.choices) {
      if (!c.requires) continue;
      doors.push({ turn: ev.turn, need: opts.needOf ? opts.needOf(c) : '' });
    }
  }
  return { endings: endings.slice(0, 3), doors: doors.slice(0, 2) };
}
