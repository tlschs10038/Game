/**
 * flavor.js — 엔딩의 '한 줄 야사 평', '인생 유형 진단', 시대별 랜덤 NPC 조우.
 *
 * 모두 게임 데이터(수치·태그·특성·소지품)에서 결정적으로 뽑는다. DOM 의존 없음.
 * 같은 판이면 같은 평이 나오고, 판이 다르면 다른 평이 나온다(날짜+엔딩 키 시드).
 */
import { hash01 } from './match-core.js';

const pick = (list, seed) => list[Math.floor(hash01(seed) * list.length) % list.length];

/* ------------------------------- 야사 평 ------------------------------- */
/**
 * 각 규칙은 { when(ctx) , lines: [...] }. 위에서부터 처음 맞는 규칙을 쓴다.
 * 마지막 규칙은 항상 맞으므로 빈 값이 나오지 않는다.
 */
const EPITAPH_RULES = [
  {
    when: (c) => c.endingKey === 'hidden',
    lines: [
      '아무도 모르게 큰일을 했다. 아무도 모르는 것이 이 시대의 완성이다.',
      '이름을 남기지 않았는데, 남긴 것들이 먼저 소문이 되었다.',
    ],
  },
  {
    when: (c) => c.stats.reputation >= 70 && c.stats.wealth <= 34,
    lines: [
      '등짐은 가벼웠지만 이름 하나는 세 고을에 남겼다.',
      '주머니는 비었고 명함은 두꺼웠다. 세상에 이런 계산법도 있다.',
    ],
  },
  {
    when: (c) => c.stats.wealth >= 65 && c.stats.reputation <= 34,
    lines: [
      '돈은 남겼으나 장터에 술친구가 하나도 없다.',
      '금고는 두꺼웠고 인사는 짧았다. 그것도 하나의 거래였다.',
    ],
  },
  {
    when: (c) => c.stats.health <= 22,
    lines: [
      '마지막에 남은 것은 이름과 기침 소리였다. 둘 다 값은 없었다.',
      '몸을 담보로 하루하루를 샀다. 마지막 잔금은 끝내 못 냈다.',
    ],
  },
  {
    when: (c) => c.stats.luck >= 72,
    lines: [
      '주사위가 유난히 손을 들어 준 나날. 실력이라 우기기엔 너무 자주였다.',
      '재수로 시작해 재수로 끝났다. 본인은 끝까지 실력이라고 말했다.',
    ],
  },
  {
    when: (c) => c.stats.luck <= 26,
    lines: [
      '재수 없는 날이 며칠 내리 이어졌다. 그래도 밥은 먹었다.',
      '하늘이 세 번 졸았고, 그 세 번이 전부 내 차례였다.',
    ],
  },
  {
    when: (c) => (c.tags['과감'] || 0) >= 3,
    lines: [
      '위험한 쪽으로 세 번 걸었고 세 번 다 돌아왔다. 네 번째는 세지 않는다.',
      '한 번 걸면 끝까지 가는 사람. 계산서는 남이 대신 내 줬다.',
    ],
  },
  {
    when: (c) => (c.tags['계산'] || 0) >= 3,
    lines: [
      '모든 값을 계산했고, 마지막에 계산되지 않는 것 하나를 남겼다.',
      '장부는 늘 맞았다. 맞지 않던 것은 장부 밖의 하루였다.',
    ],
  },
  {
    when: (c) => (c.tags['의리'] || 0) >= 2,
    lines: [
      '의리로 시작해 의리로 끝났다. 통장은 얇고 명함은 두꺼웠다.',
      '값을 깎지 않았더니 사람이 남았다. 그게 전부였다.',
    ],
  },
  {
    when: (c) => (c.tags['정직'] || 0) >= 2,
    lines: [
      '한 번도 거짓말을 하지 않았다. 그래서 가끔 손해를 봤고, 그게 자랑이 되었다.',
      '장부에 지운 줄이 없다. 대신 지운 사람도 없다.',
    ],
  },
  {
    when: (c) => (c.traits || []).some((t) => t.rarity === 'mythic'),
    lines: [
      '신화 같은 운명을 타고났는데, 정작 쓴 곳은 값 흥정이었다.',
      '태어날 때부터 주사위가 기울어 있었다. 본인은 그걸 몰랐다.',
    ],
  },
  {
    when: (c) => (c.items || []).length >= 3,
    lines: [
      '가진 것 세 가지, 그중 둘은 남이 준 것. 인생도 그렇게 굴러갔다.',
      '소지품은 늘었고 등짐은 가벼워졌다. 팔지 않았기 때문이다.',
    ],
  },
  {
    when: (c) => c.stats.wealth <= 18 && c.stats.health >= 60,
    lines: [
      '주머니는 비었고 몸은 멀쩡하다. 이 조합이면 아직 할 일이 남았다.',
      '돈은 없지만 걸을 힘은 있다. 이 시대엔 그게 사치다.',
    ],
  },
  {
    when: (c) => c.endingKey === 'legendary',
    lines: [
      '전설이라 적혔지만, 정작 본인은 그날 저녁 메뉴를 고민했다.',
      '이름이 노래가 되었다. 노래는 유행이 지나면 잊히지만, 이름은 아니었다.',
    ],
  },
  {
    when: (c) => c.endingKey === 'bad',
    lines: [
      '몰락이라 적혔지만, 당사자는 끝까지 다음 장을 기다리고 있었다.',
      '가진 것을 다 잃고도 걸음은 남았다. 그것만으로 다음 판이 열린다.',
    ],
  },
  {
    when: () => true,
    lines: [
      '평범한 결말. 세상은 그런 사람들로 굴러간다. 오늘도.',
      '크게 남기지도 잃지도 않았다. 장부의 숫자는 작고, 지우고 싶은 이름은 없다.',
      '여러 번의 선택, 한 줄의 평. 나머지는 장부에 적히지 않는다.',
    ],
  },
];

/**
 * @param {{stats:object,tags:object,traits:Array,items:Array,endingKey:string,date?:string}} ctx
 */
export function epitaphFor(ctx = {}) {
  const stats = ctx.stats || {};
  const rule = EPITAPH_RULES.find((r) => r.when({ ...ctx, stats }));
  const seed = `${ctx.date || ''}:${ctx.endingKey || ''}:${stats.health}:${stats.wealth}:${stats.luck}:${stats.reputation}`;
  return pick(rule.lines, seed);
}

/* ----------------------------- 인생 유형 진단 ----------------------------- */
/** 태그·수치·특성·소지품으로 성향을 하나 고른다. 위에서부터 처음 맞는 유형. */
const LIFE_TYPES = [
  {
    key: 'loyal',
    when: (c) => (c.tags['의리'] || 0) >= 2 || (c.tags['정직'] || 0) >= 3,
    name: '의리에 죽고 사는 호걸',
    note: '값을 깎지 않아도 사람이 남는 쪽을 고른 삶',
  },
  {
    key: 'opportunist',
    when: (c) => (c.tags['계산'] || 0) >= 2 || (c.tags['검소'] || 0) >= 2,
    name: '눈치 100단 기회주의 보부상',
    note: '값이 오를 자리를 먼저 맡고, 손해는 남에게 남기지 않는다',
  },
  {
    key: 'gambler',
    when: (c) => (c.tags['과감'] || 0) >= 2,
    name: '한 번 걸면 끝까지 가는 승부사',
    note: '확률이 반반이면 던지고, 반반보다 낮으면 더 크게 던진다',
  },
  {
    key: 'survivor',
    when: (c) => (c.tags['안전'] || 0) >= 2 || (c.tags['순응'] || 0) >= 2,
    name: '뒷문부터 확인하는 생존자',
    note: '큰돈보다 큰 사고를 피하는 데 재능이 있다',
  },
  {
    key: 'noble',
    when: (c) => c.stats.reputation >= 72,
    name: '이름값 하는 사람',
    note: '평판이 곧 신용, 신용이 곧 현금이 된 드문 사례',
  },
  {
    key: 'rich',
    when: (c) => c.stats.wealth >= 72,
    name: '주머니가 곧 명함',
    note: '인사 대신 숫자를 내미는 방식으로도 존경은 받는다',
  },
  {
    key: 'lucky',
    when: (c) => c.stats.luck >= 76,
    name: '주사위가 사랑한 사람',
    note: '노력 3할, 운 7할로 이루어진 이력서',
  },
  {
    key: 'frail',
    when: (c) => c.stats.health <= 22,
    name: '몸을 담보로 산 사람',
    note: '체력은 숫자였고, 숫자는 끝내 모자랐다',
  },
  {
    key: 'hoarder',
    when: (c) => (c.items || []).length >= 3,
    name: '주머니가 곧 도감인 수집가',
    note: '쓸 줄은 몰라도 버리지 않는 재주가 있다',
  },
  {
    key: 'ordinary',
    when: () => true,
    name: '평범해서 더 수상한 사람',
    note: '어디에나 있을 것 같은데, 막상 같은 사람은 없다',
  },
];

export function lifeTypeFor(ctx = {}) {
  const c = { ...ctx, stats: ctx.stats || {}, tags: ctx.tags || {} };
  const hit = LIFE_TYPES.find((t) => t.when(c)) || LIFE_TYPES[LIFE_TYPES.length - 1];
  return { key: hit.key, name: hit.name, note: hit.note };
}

/* ------------------------------ 랜덤 NPC 조우 ------------------------------ */
/**
 * 4~7턴 사이 한 번, 시대에 맞는 낭인·상인·아이를 만난다.
 * help(돕기) / ignore(외면) / trade(거래) 셋 중 하나를 고르면
 * 그 선택이 엔딩 하단의 '후일담'으로 돌아온다.
 */
const NPC_COMMON = {
  help: { label: '돕는다', change: { health: -4, reputation: 7, luck: 2 } },
  trade: { label: '거래한다', change: { wealth: 6, reputation: 1, luck: -2 } },
  ignore: { label: '모른 척한다', change: { luck: 3, reputation: -3 } },
};

const NPC_PACKS = {
  ancient: [
    {
      id: 'an-child',
      name: '굶주린 아이',
      role: '마을 끝',
      situation: '성 밖에서 굶주린 아이가 곡식 자루를 붙잡는다. 등 뒤로 병든 누이가 보인다.',
      epilogues: {
        help: '그날 곡식을 나눠 준 아이가 훗날 성의 곡식 창고를 맡았다. 이름은 아직도 당신을 먼저 부른다.',
        trade: '곡식을 반값에 사 간 아이는 끝내 돌아오지 않았다. 장부에는 손해 한 줄만 남았다.',
        ignore: '아이는 다음 성문으로 갔다. 그 겨울, 성 안의 곡식 값은 두 배가 되었다.',
      },
    },
    {
      id: 'an-shaman',
      name: '늙은 제관',
      role: '제단 앞',
      situation: '제단 앞 노인이 올해 풍년을 빌어 달라며 빈 그릇을 내민다. 손때가 두껍다.',
      epilogues: {
        help: '노인이 빌어 준 덕인지, 그해 장터에는 비가 제때 왔다. 아무도 이유는 몰랐다.',
        trade: '제단에 올린 곡식은 사라졌다. 노인은 다음 마을로 갔고, 비는 오지 않았다.',
        ignore: '제단은 그대로였다. 당신의 등짐만 조금 무거워졌다.',
      },
    },
  ],
  goryeo: [
    {
      id: 'gr-scribe',
      name: '개경의 서리',
      role: '관청 뒤',
      situation: '관청 서리가 장부 한 장을 조용히 내민다. 세금을 줄여 줄 테니 이름을 하나 지우자고 한다.',
      epilogues: {
        help: '당신이 지워 달라 한 이름은 남의 이름이었다. 그 사람은 끝까지 이유를 몰랐다.',
        trade: '장부의 숫자는 줄었고, 뒷주머니는 가벼워졌다. 다음 결산 때 서리는 웃지 않았다.',
        ignore: '장부는 그대로 남았다. 대신 서리의 눈에 당신 이름이 남았다.',
      },
    },
    {
      id: 'gr-monk',
      name: '떠도는 승려',
      role: '성문 밖',
      situation: '성문 밖 승려가 해진 가사를 여미고 하룻밤 자리를 청한다.',
      epilogues: {
        help: '승려는 떠나며 당신 이름을 세 번 외웠다. 그 소문이 개경까지 갔다.',
        trade: '승려가 남긴 염주는 값이 매겨지지 않았다. 대신 당신의 주머니가 가벼워졌다.',
        ignore: '승려는 다음 성문으로 걸어갔다. 그 밤, 성문은 유난히 추웠다.',
      },
    },
  ],
  joseon: [
    {
      id: 'jo-child',
      name: '장터 아이',
      role: '장시 끝',
      situation: '장터 끝에서 아이가 떨어진 엽전 두 닢을 줍는다. 주인을 찾는 눈치다.',
      epilogues: {
        help: '그날 엽전 주인을 찾아 준 아이가 훗날 장시의 좌판을 맡았다. 값을 깎지 않는 상인으로.',
        trade: '아이와 엽전을 반씩 나눴다. 훗날 아이는 당신에게 값을 깎아 주지 않았다.',
        ignore: '아이는 엽전을 주머니에 넣고 사라졌다. 그날 장은 유난히 조용했다.',
      },
    },
    {
      id: 'jo-hunter',
      name: '산길 사냥꾼',
      role: '고갯길',
      situation: '고갯길에서 사냥꾼이 다리를 다쳐 앉아 있다. 짐을 대신 옮겨 달라고 한다.',
      epilogues: {
        help: '짐을 옮겨 준 사냥꾼이 그 겨울 고기 한 덩이를 등짐에 넣어 두고 갔다.',
        trade: '짐을 옮겨 주고 값을 받았다. 다음 고갯길에서 사냥꾼은 인사만 했다.',
        ignore: '사냥꾼은 해가 지기 전에 혼자 일어났다. 등 뒤로 욕이 들렸다.',
      },
    },
  ],
  modern_korea: [
    {
      id: 'mk-runner',
      name: '신문 배달 소년',
      role: '골목 어귀',
      situation: '골목에서 배달 소년이 바퀴가 빠진 자전거를 끌고 있다. 신문은 아직 절반이 남았다.',
      epilogues: {
        help: '대신 몇 집을 돌아 준 덕에 그날 신문이 늦지 않았다. 소년은 훗날 당신 집 앞에서만 인사를 크게 했다.',
        trade: '배달 한 번에 값 몇 닢. 소년은 다음 주에 사장이 되겠다고 했다.',
        ignore: '소년은 자전거를 끌고 걸어갔다. 그날 신문은 한 시간 늦게 도착했다.',
      },
    },
    {
      id: 'mk-teacher',
      name: '야간학교 선생',
      role: '셋방 아래',
      situation: '셋방 아래에서 야간학교 선생이 책 보따리를 들고 서 있다. 교재 값을 아직 못 냈다.',
      epilogues: {
        help: '교재 값을 대신 냈다. 훗날 그 학교 이름이 신문에 났을 때, 당신 이름은 없었다.',
        trade: '책을 몇 권 사서 되팔았다. 선생은 그 뒤로 웃으며 인사만 했다.',
        ignore: '선생은 책 보따리를 다시 들고 계단을 내려갔다.',
      },
    },
  ],
  contemporary: [
    {
      id: 'ct-rider',
      name: '배달 기사',
      role: '엘리베이터 앞',
      situation: '엘리베이터 앞에서 배달 기사가 넘어진 상자를 붙잡고 있다. 주소가 번졌다.',
      epilogues: {
        help: '상자를 같이 옮겨 준 덕에 배달은 늦지 않았다. 그 기사는 이후 당신 건만 먼저 받았다.',
        trade: '대신 배달을 마쳐 주고 수고비를 받았다. 다음 주엔 그 기사가 값을 불렀다.',
        ignore: '기사는 혼자 상자를 다시 쌓았다. 그 집 리뷰에 별 하나가 빠졌다.',
      },
    },
    {
      id: 'ct-intern',
      name: '막내 인턴',
      role: '회의실 복도',
      situation: '복도에서 인턴이 잘못 보낸 메일을 붙잡고 있다. 회신 기한은 오늘까지다.',
      epilogues: {
        help: '메일을 함께 고쳤다. 몇 년 뒤 인턴은 당신의 이력서를 먼저 읽는 사람이 되었다.',
        trade: '대신 고쳐 주고 커피를 받았다. 인턴은 그 뒤로 당신 앞에서만 말이 빨라졌다.',
        ignore: '메일은 그대로 나갔다. 다음 날 회의실 분위기는 조용했다.',
      },
    },
  ],
  sci_future: [
    {
      id: 'sf-drone',
      name: '길 잃은 배송 드론',
      role: '궤도 정거장',
      situation: '정거장 구석에서 배송 드론이 같은 자리를 맴돈다. 수신인 주소가 손상됐다.',
      epilogues: {
        help: '드론의 주소를 복원해 줬다. 그 드론은 이후 당신의 짐만 정확히 찾아왔다.',
        trade: '드론의 부품을 떼어 팔았다. 다음 정거장에서 같은 드론을 다시 만났다.',
        ignore: '드론은 계속 맴돌았다. 정거장 안내 방송이 세 번이나 같은 말을 했다.',
      },
    },
    {
      id: 'sf-tech',
      name: '정비 기술자',
      role: '하역장',
      situation: '하역장 기술자가 산소 배관을 붙잡고 있다. 교체 부품이 오늘 도착하지 않았다.',
      epilogues: {
        help: '부품을 대신 구해 왔다. 기술자는 그 뒤로 당신의 장비만 먼저 손봤다.',
        trade: '부품을 웃돈에 넘겼다. 다음 달 하역장 요금이 올랐다.',
        ignore: '기술자는 배관을 테이프로 감았다. 그날 밤 경보가 두 번 울렸다.',
      },
    },
  ],
  fantasy: [
    {
      id: 'fa-orphan',
      name: '문 앞의 아이',
      role: '길드 앞',
      situation: '길드 문 앞에 아이가 서 있다. 손에는 아무것도 없고, 발에는 상처가 있다.',
      epilogues: {
        help: '아이를 길드에 맡겼다. 몇 해 뒤 그 아이가 당신의 이름을 먼저 부르는 사람이 되었다.',
        trade: '아이의 신발을 팔았다. 값은 몇 닢이었고, 그 겨울은 길었다.',
        ignore: '아이는 다음 문 앞으로 갔다. 그 문은 열리지 않았다.',
      },
    },
    {
      id: 'fa-herbalist',
      name: '약초꾼',
      role: '폐허 길',
      situation: '폐허 길에서 약초꾼이 약초 바구니를 붙잡고 있다. 누군가 먼저 가져갔다고 한다.',
      epilogues: {
        help: '약초를 되찾아 줬다. 약초꾼은 훗날 당신에게만 값을 받지 않았다.',
        trade: '되찾은 약초를 나눠 가졌다. 약초꾼은 다음 길에서 다른 길로 샜다.',
        ignore: '약초꾼은 빈 바구니를 들고 돌아갔다.',
      },
    },
  ],
  default: [
    {
      id: 'df-traveler',
      name: '길 잃은 나그네',
      role: '갈림길',
      situation: '갈림길에서 나그네가 지도를 펴고 있다. 표시가 전부 지워져 있다.',
      epilogues: {
        help: '길을 알려 줬다. 나그네는 훗날 당신이 모르는 곳에서 당신 이름을 자랑했다.',
        trade: '길 안내 값을 받았다. 나그네는 반대 방향으로 걸어갔다.',
        ignore: '나그네는 지도를 접고 아무 길이나 골랐다.',
      },
    },
  ],
};

export const npcForEra = (era) => NPC_PACKS[era] || NPC_PACKS.default;

/** 시대 팩에서 NPC 하나를 뽑는다. */
export function rollNpc(era, rng = Math.random) {
  const pack = npcForEra(era);
  return pack[Math.floor(rng() * pack.length) % pack.length];
}

/** NPC 선택지 3개(돕기·거래·외면)를 수치 변화와 함께. */
export function npcChoices() {
  return ['help', 'trade', 'ignore'].map((key) => ({
    key,
    label: NPC_COMMON[key].label,
    change: { ...NPC_COMMON[key].change },
  }));
}

/** 엔딩 하단에 붙는 1~2줄 후일담. */
export function npcEpilogue(npc, action) {
  const line = npc?.epilogues?.[action];
  if (!line) return null;
  const tail = {
    help: '그날의 선택은 장부에 적히지 않았지만, 사람에게는 적혔다.',
    trade: '거래는 끝났고, 관계는 계산서에 남았다.',
    ignore: '외면도 하나의 선택이다. 세상은 그렇게 조용히 기억한다.',
  }[action];
  return [line, tail].filter(Boolean);
}
