/**
 * foreshadow.js — 나비효과 복선.
 *
 * 데이터 계약(모두 선택):
 *   choice.flag            : 이 선택을 기억한다. (예: "leaflet-deal")
 *   event.echoes[]         : { flag, line, choice? }
 *     · flag 가 앞 턴에서 켜졌을 때만 line 이 상황문 뒤에 붙고,
 *       choice 가 있으면 그 턴에 네 번째 선택지로 열린다.
 *   그 외에는 아무것도 하지 않는다 — 복선이 없는 기존 JSON 도 그대로 돈다.
 */
export const FLAGS_KEY = 'sb.flags';

/** 선택이 남기는 표식. choice.flag 가 없으면 태그로도 찾을 수 있게 둔다. */
export function flagOf(choice) {
  return typeof choice?.flag === 'string' && choice.flag ? choice.flag : null;
}

/** 이 턴에 회수되는 복선들. */
export function echoesFor(event, flags = {}) {
  const list = Array.isArray(event?.echoes) ? event.echoes : [];
  return list.filter((e) => e && typeof e.flag === 'string' && flags[e.flag]);
}

/** 회수된 복선이 여는 추가 선택지. index 는 기존 선택지 뒤에 붙는다. */
export function echoChoices(event, flags = {}) {
  return echoesFor(event, flags)
    .filter((e) => e.choice && typeof e.choice === 'object')
    .map((e) => ({ ...e.choice, echo: e.flag, echoLabel: e.label || e.line || '' }));
}

/** 엔딩·카드에 남길 한 줄들. */
export function echoLines(flags = {}, game = null) {
  const out = [];
  for (const ev of game?.game_data?.events || []) {
    for (const e of echoesFor(ev, flags)) {
      if (e.line) out.push({ turn: ev.turn, text: e.line, flag: e.flag });
    }
  }
  return out;
}

/** 이번 판에 회수한 복선 수 — 화면에 조용한 배지로만 쓴다. */
export const echoCount = (owner) => (owner?.echoes?.length || 0);
