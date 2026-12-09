/**
 * plates.js — v17 무대 그림(plate) 고르기.
 *
 *  · 시대마다 두 장을 둔다. A 는 실내·가까운 자리, B 는 바깥·먼 자리.
 *  · 장면 문장(장소 이름 + 상황문)의 낱말로 고르고, 걸리는 낱말이 없으면
 *    장 수의 홀짝으로 번갈아 쓴다 — 같은 그림이 두 장면 연속으로 나오지 않는다.
 *  · 파일 이름 규칙: 세로 images/stage/{key}.webp · images/stage/{key}-b.webp
 *                   가로 images/stage/wide/stage-{key}.webp · -b
 *    (`stage.js` 의 wideWebp() 가 `images/stage/x.webp` → `images/stage/wide/stage-x.webp`
 *     로 바꿔 주므로 이름을 바꾸면 안 된다)
 *
 *  그림은 직접 그린 것이 아니라 생성 파이프라인(work/v17)으로 만든 자체 아트다.
 */

const SETS = {
  ancient: {
    a: {
      tags: ['대장간', '화덕', '용광로', '쇠', '망치', '작업', '실내', '방', '집', '창고', 'forge', 'smith', 'workshop', 'indoors', 'hut'],
    },
    b: {
      tags: ['길', '고개', '마을', '들', '산', '능선', '숲', 'road', 'trail', 'village', 'field', 'ridge', 'hills'],
    },
  },
  goryeo: {
    a: {
      tags: ['시전', '시장', '거리', '좌판', '골목', '가게', '저잣', 'market', 'street', 'stall', 'shop'],
    },
    b: {
      tags: ['성', '성문', '개경', '언덕', '강', '물길', '멀리', 'gate', 'wall', 'hill', 'river', 'horizon'],
    },
  },
  joseon: {
    a: {
      tags: ['필방', '가게', '붓', '종이', '먹', '마루', '실내', '문', '방', 'shop', 'brush', 'paper', 'room', 'indoors'],
    },
    b: {
      tags: ['장시', '시장', '거리', '길', '마당', '산', '다리', 'market', 'street', 'road', 'yard', 'mountain'],
    },
  },
  'modern-post': {
    a: {
      tags: ['창고', '우체국', '실내', '사무', '등불', '책상', '방', 'post office', 'office', 'indoors', 'desk', 'counter'],
    },
    b: {
      tags: ['마을', '길', '눈', '산', '마당', '밖', 'village', 'road', 'snow', 'yard', 'outside', 'hill'],
    },
  },
  'modern-print': {
    a: {
      tags: ['인쇄', '사무', '작업장', '기계', '활자', '실내', '방', 'press', 'print', 'type', 'workshop', 'indoors'],
    },
    b: {
      tags: ['거리', '골목', '경성', '밤', '비', '전차', 'street', 'alley', 'city', 'night', 'rain', 'tram'],
    },
  },
  'modern-factory': {
    a: {
      tags: ['공장', '작업', '기계', '라인', '재봉', '실내', '안', 'factory', 'machine', 'line', 'floor', 'indoors'],
    },
    b: {
      tags: ['마당', '하역', '트럭', '굴뚝', '밖', 'yard', 'dock', 'truck', 'chimney', 'outside', 'gate'],
    },
  },
  'modern-port': {
    a: {
      tags: ['컨테이너', '상자', '창고', '사무', '검수', '실내', '안', '부두', '야드', 'container', 'warehouse', 'office', 'inside', 'yard'],
    },
    b: {
      tags: ['배', '바다', '방파제', '크레인', '먼', '밖', '새벽', 'ship', 'sea', 'breakwater', 'crane', 'dawn', 'outside'],
    },
  },
  'contemp-pc': {
    a: {
      tags: ['pc', '컴퓨터', '모니터', '방', '실내', '동호회', '책상', 'computer', 'monitor', 'room', 'desk', 'screen'],
    },
    b: {
      tags: ['거리', '골목', '밤', '비', '편의점', 'street', 'alley', 'night', 'rain', 'shop', 'outside'],
    },
  },
  'contemp-studio': {
    a: {
      tags: ['방', '집', '자취', '실내', '이불', '침대', 'room', 'flat', 'apartment', 'bed', 'indoors'],
    },
    b: {
      tags: ['옥상', '하늘', '도시', '밖', 'roof', 'rooftop', 'city', 'sky', 'outside'],
    },
  },
  sci: {
    a: {
      tags: ['격납고', '정거장', '창', '실내', '선실', '화물', 'cargo', 'bay', 'station', 'indoors', 'window', 'hold'],
    },
    b: {
      tags: ['복도', '도킹', '우주', '별', '밖', 'corridor', 'dock', 'space', 'stars', 'outside', 'airlock'],
    },
  },
  fantasy: {
    a: {
      tags: ['왕좌', '홀', '성', '실내', '폐허', 'throne', 'hall', 'castle', 'ruins', 'indoors'],
    },
    b: {
      tags: ['성벽', '들', '숲', '밤', '폐허', 'wall', 'field', 'forest', 'night', 'ruins', 'rampart'],
    },
  },
};

export const PLATE_KEYS = Object.keys(SETS);

/** 이 시대의 두 장. 없는 시대는 null(부르는 쪽이 기본 배경으로 되돌아간다). */
export function platesFor(key) {
  const set = SETS[key];
  if (!set) return null;
  return {
    a: { tall: `images/stage/${key}.webp`, wide: `images/stage/wide/stage-${key}.webp` },
    b: { tall: `images/stage/${key}-b.webp`, wide: `images/stage/wide/stage-${key}-b.webp` },
    keys: set,
  };
}

function scoreOf(tags, text, weight = 1) {
  const t = String(text || '').toLowerCase();
  if (!t) return 0;
  let n = 0;
  for (const tag of tags) if (t.includes(tag.toLowerCase())) n += weight;
  return n;
}

/**
 * 장면에 맞는 그림 한 장.
 *  @param key    시대 아트 키(era-art.js 의 값)
 *  @param scene  장면 이름("새벽 · 우체국 창고") — 여기 걸린 낱말을 더 무겁게 본다
 *  @param text   상황문
 *  @param turn   장 번호(동점일 때 홀짝으로 번갈아 쓴다)
 *  @param wide   데스크톱(16:9)이면 true
 *  @returns { src, side: 'a'|'b', score } | null
 */
export function plateFor(key, scene = '', text = '', turn = 1, wide = true) {
  const set = platesFor(key);
  if (!set) return null;
  const sa = scoreOf(set.keys.a.tags, scene, 3) + scoreOf(set.keys.a.tags, text, 1);
  const sb = scoreOf(set.keys.b.tags, scene, 3) + scoreOf(set.keys.b.tags, text, 1);
  let side;
  if (sa > sb) side = 'a';
  else if (sb > sa) side = 'b';
  else side = (Number(turn) || 1) % 2 ? 'a' : 'b';
  return { src: wide ? set[side].wide : set[side].tall, side, score: Math.max(sa, sb) };
}
