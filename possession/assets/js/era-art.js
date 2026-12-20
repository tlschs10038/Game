/**
 * era-art.js — 시대별 키 아트 키.
 *
 * 무대 배경(images/stage), 타이틀 포스터(images/poster), 아카이브·공략 썸네일이
 * 모두 같은 키를 쓴다. 시나리오 제목의 낱말로 가장 가까운 시대를 고르고,
 * 없으면 visual_era 기본값으로 내려간다.
 */

/** 무대 배경을 가진 시대 키 (images/stage/{key}.webp). */
export const ART_KEYS = [
  'ancient', 'goryeo', 'joseon', 'modern-post', 'modern-print',
  'modern-factory', 'modern-port', 'contemp-pc', 'contemp-studio', 'sci', 'fantasy',
];

/**
 * 게임·인덱스 항목 → 키 아트 키.
 * @param {{era_title?: string, era_visual_style?: string, visual_era?: string}} game
 */
export function artKeyFor(game) {
  const t = `${game?.era_title || ''} ${game?.era_visual_style || ''}`;
  if (/부두|항구|하역|검수|컨테이너|밀항|선원/.test(t)) return 'modern-port';
  // 2026-12-21 전등소 편 — 따뜻한 전구와 기와 골목이 보이는 키 아트가 분위기에 가장 맞는다.
  if (/전등|전기|발전|화부|electric|power station|power plant|stoker|fireman/i.test(t)) return 'modern-print';
  if (/우체국|편지|집배원/.test(t)) return 'modern-post';
  if (/인쇄|활판|활자/.test(t)) return 'modern-print';
  if (/공장|야간 반장|수출/.test(t)) return 'modern-factory';
  if (/PC통신|모뎀|동호회/.test(t)) return 'contemp-pc';
  if (/자취|인턴|원룸/.test(t)) return 'contemp-studio';
  if (/궤도|데이터|2086/.test(t)) return 'sci';
  if (/폐허|왕국|기사/.test(t)) return 'fantasy';
  if (/개경|고려|시전/.test(t)) return 'goryeo';
  if (/삼국|낙랑|철 장수/.test(t)) return 'ancient';
  if (/장시|보부상|필방|조선/.test(t)) return 'joseon';
  const era = game?.visual_era;
  if (era === 'sci_future') return 'sci';
  if (era === 'modern_korea') return 'modern-post';
  if (era === 'contemporary') return 'contemp-studio';
  return era && ART_KEYS.includes(era) ? era : 'joseon';
}

/**
 * 키 아트 이미지 경로. tall=true 이면 4:5 모바일 포스터.
 * @param {object} game
 * @param {{tall?: boolean}} [opts]
 */
export function posterFor(game, { tall = false } = {}) {
  return `images/poster/${artKeyFor(game)}${tall ? '-m' : ''}.webp`;
}
