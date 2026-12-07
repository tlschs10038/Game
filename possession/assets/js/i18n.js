/**
 * i18n.js — 한국어/영어 이중 언어.
 *
 *  · 한국어 페이지는 지금까지의 문구를 그대로 쓰고, 영어 페이지(/en/)는 이 표를 거친다.
 *  · 게임 데이터는 data/games/*.en.json 을 따로 두고, 없는 날짜는 한국어판으로 안내한다.
 *  · 특성·소지품 이름/설명은 destiny.js 의 id 로 찾는다(데이터는 하나, 이름만 둘).
 */
const html = typeof document !== 'undefined' ? document.documentElement : null;
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const forced = params.get('lang');

export const LANG = forced === 'en' || forced === 'ko'
  ? forced
  : (html && html.getAttribute('lang') === 'en') ? 'en' : 'ko';
export const isEN = LANG === 'en';

const KO = {
  'site.name': '살아본 적 없는 오늘',
  'site.tagline': '매일 바뀌는 인터랙티브 스토리',
  'mode.today': '오늘의 시대',
  'mode.past': '지난 인생',
  'mode.wild': '야생 모드',
  'mode.normal': '일반',
  'mode.wildShort': '야생',
  'stat.health': '체력',
  'stat.wealth': '재산',
  'stat.luck': '운',
  'stat.reputation': '평판',
  'stat.short.health': '체력',
  'stat.short.wealth': '재산',
  'stat.short.luck': '운',
  'stat.short.reputation': '평판',
  'ending.legendary': '전설 엔딩',
  'ending.normal': '현실 엔딩',
  'ending.bad': '몰락 엔딩',
  'ending.hidden': '히든 엔딩',
  'ending.gameover': '중도 탈락',
  'tier.great': '대성공',
  'tier.success': '성공',
  'tier.fail': '실패',
  'kind.item': '소지품',
  'kind.bond': '인연',
  'rarity.common': '일반',
  'rarity.rare': '희귀',
  'rarity.epic': '영웅',
  'rarity.mythic': '신화',

  // 시작
  'start.play': '이 시대에 살아보기',
  'start.destiny': '초기 운명',
  'start.codex': '도감 보기',
  'start.reroll': '운명 다시 뽑기',
  'start.rerollNote': '마음에 들지 않으면 다시 뽑으세요',
  'start.rerollCount': '{n}번 다시 뽑음',
  'start.traitLine': '초기 운명',
  'start.codexNote': '도감 — 특성 {traits}/{traitsTotal} · 소지품 {items}/{itemsTotal} · 엔딩 {kinds}/{kindsTotal}종',
  'start.achNote': '해금한 히든 업적 {n}개',
  'start.fast': '⚡ 쾌속 재생',
  'start.fastOn': '⚡ 쾌속 재생 켜짐 — 대사와 판정이 즉시 넘어갑니다',
  'start.fastHint': '한 번 끝까지 가면 다음 판부터 켤 수 있습니다.',
  'start.normalSpeed': '보통 속도로 보기',
  'start.challenge': '오늘의 챌린지',
  'start.challengeDone': '오늘의 챌린지 달성',
  'start.start': '이 시대에 살아보기',
  'start.arcadeCharm': '아케이드 승리 부적',
  'start.arcadeNote': '오늘의 아케이드 1판을 끝냈습니다 — 시작 운 +{n}',

  // 진행
  'play.narration': '내레이션',
  'play.result': '결과',
  'play.fullHint': '전문 펼침 · 스크롤해서 읽기',
  'play.continue': '계속',
  'play.next': '다음',
  'play.resultView': '결과 보기',
  'play.exit': '‹ 나가기',
  'play.exitConfirm': '오늘의 시대 화면으로 돌아갈까요? 이번 판의 진행은 저장되지 않습니다.',
  'play.lockOpen': '✨ 자물쇠 열림 — {label}',
  'play.lockNeed': '🔒 [{label}] 필요',
  'play.lockAria': '{label} — 잠김, {need} 필요',
  'play.lockCond': '{summary} 조건이면 열립니다',
  'play.lockToast': '자물쇠가 열렸습니다',
  'play.lockToastTitle': '{label} — 해금',
  'play.success': '성공 {p}%',
  'play.chanceAria': '{label} — 성공 확률 {p}%',
  'play.rollOf': '{p} 이하 성공 · 대성공 {great} 이하',
  'play.itemGained': '<b>{name}</b>을(를) 얻었습니다',
  'play.itemToast': '{kind} 획득 — {name}',
  'play.itemToastTitle': '쥔 것이 늘었습니다',
  'play.bigUp': '형세가 기울었습니다',
  'play.bigDown': '대가를 치렀습니다',
  'play.riskBadge': '⚠ {stat} {value} — {short}',
  'play.riskTitle': '💥 {label} — 표적이 되었습니다',
  'play.riskToast': '{label} — 돌발 패널티',
  'play.echoTag': '복선 회수',
  'play.echoToast': '앞의 선택이 여기서 돌아왔습니다',
  'play.echoToastTitle': '나비효과',
  'play.synergyItem': '『{name}』이(가) 이 판단에 힘을 보탰습니다.',
  'play.synergyRoll': '『{name}』 덕에 성공 확률 +{sum}%p.',
  'play.synergyGuard': '『{name}』이(가) 빠져나갈 힘을 붙잡아 줬습니다.',
  'play.actTag': '손끝',

  // 참여형 인터랙션 (v10)
  'act.kicker': '참여형',
  'act.skip': '건너뛰기',
  'act.attempts': '{n}개 남음',
  'act.tier.great': '대성공',
  'act.tier.success': '성공',
  'act.tier.fail': '실패',
  'act.tier.skip': '건너뜀',
  'act.unsupported': '지금 화면에서는 이 동작을 쓸 수 없습니다.',
  'act.selected': '‘{label}’을(를) 골랐습니다. 넣을 곳을 누르세요.',
  'act.right': '제자리에 들어갔다.',
  'act.wrong': '다른 칸이다. 다시 골라 보자.',
  'act.sortHint': '카드를 끌어다 놓거나, 눌러서 고른 뒤 칸을 누르세요.',
  'act.clueLabel': '단서 —',
  'act.tryOpen': '자물쇠 돌리기',
  'act.cipherWrong': '자물쇠가 걸렸다.',
  'act.cipherJammed': '자물쇠가 잠겨 버렸다.',
  'act.cipherHint': '숫자를 맞추고 자물쇠를 돌려 보세요. (키보드 ↑↓)',
  'act.digitUp': '한 칸 올리기',
  'act.digitDown': '한 칸 내리기',
  'act.tapStop': '지금 눌러 멈추기',
  'act.tapAgain': '아슬아슬했다. 한 번 더.',
  'act.stampHint': '도장을 끌어 자리로 옮긴 뒤, 꾹 눌러 힘을 맞춰 찍으세요.',
  'act.pressHold': '꾹 눌러 찍기',
  'act.stampLabel': '관인',
  'act.scaleHint': '추를 눌러 오른쪽 접시에 올리고, 저울이 수평이 되면 확인하세요.',
  'act.scaleWrong': '아직 기울어 있다.',
  'act.scaleOut': '쓸 수 있는 추가 없다.',
  'act.confirm': '확인',
  'act.leftLabel': '왼쪽',
  'act.rightLabel': '오른쪽',
  'act.seqWatch': '불이 켜지는 순서를 보세요.',
  'act.seqNow': '같은 순서로 누르세요. (1~4)',
  'act.seqWrong': '순서가 틀렸다. 다시 보여 준다.',
  'act.seqLonger': '한 칸 더 길어졌다.',
  'act.fireHint': '성냥을 꾹 누르고 있어 불을 붙이세요. 바람이 불면 놓치지 마세요.',
  'act.fireOut': '불이 꺼졌다.',
  'act.matchLabel': '성냥',
  'act.keyHint': '열쇠를 자물쇠 구멍으로 끌어다 놓으세요.',
  'act.keyIn': '열쇠가 들어갔다. 돌려 보자.',
  'act.keyTurn': '열쇠 돌리기',
  'act.keySlow': '한참 걸렸다.',
  'act.keyLabel': '열쇠',
  'act.wipeHint': '손가락으로 문질러 덮인 것을 지우세요. (키보드: 방향키 + Enter)',
  'act.wipeLabel': '덮인 부분을 문질러 지우기',
  'act.fastSkip': '⚡ 쾌속 재생 — 참여형 인터랙션은 건너뜁니다.',
  'act.kind.mail_sort': '우편 분류',
  'act.kind.drop_slot': '우편함 넣기',
  'act.kind.key_turn': '열쇠 돌리기',
  'act.kind.wipe_reveal': '문질러 확인',
  'act.kind.balance_timing': '균형 잡기',
  'act.kind.cipher_dial': '자물쇠 맞추기',
  'act.kind.stamp_press': '관인 찍기',
  'act.kind.scale_balance': '무게 맞추기',
  'act.kind.sequence_tap': '신호 잇기',
  'act.kind.ignite_hold': '불 붙이기',
  'act.kind.unknown': '손끝 쓰기',

  // NPC · 결산
  'npc.eyebrow': '길에서 만난 사람 · {turn}',
  'npc.after': '{n}장면 뒤',
  'npc.meet': '길에서 {name}을(를) 만났습니다. {situation}',
  'npc.help': '손을 내밀었습니다. 값은 매기지 않았습니다.',
  'npc.trade': '거래로 정리했습니다. 숫자는 남고 마음은 남지 않았습니다.',
  'npc.ignore': '모른 척 지나갔습니다. 뒤에서 바람이 불었습니다.',
  'mid.eyebrow': '막간',
  'mid.title': '여기서 한 번, 숨을 고릅니다',
  'mid.line': '{era} — {n}번째 장면까지 왔습니다.',
  'mid.noChange': '아직 아무것도 잃지 않았습니다',
  'mid.trait': '그동안 쌓인 것이 지금 힘이 되었습니다 — {list}',
  'mid.held': '지금까지 쥔 것',
  'mid.hintHealth': '몸이 성한 편이 아닙니다. 남은 길은 몸을 먼저 보세요.',
  'mid.hintWealth': '주머니가 거의 비었습니다. 큰 지출은 피하는 편이 낫습니다.',
  'mid.hintOk': '아직 버틸 만합니다. 이제 무엇을 남길지가 남았습니다.',
  'mid.next': '이어서 걷기',

  // 엔딩
  'end.gameoverTitle': '여기서 끝났습니다',
  'end.wildSuffix': ' · 야생',
  'end.cause': '사인 — {cause}',
  'end.gradeUpper': '상위 {pct}%',
  'end.gradeHint': '오늘 끝까지 간 {n}가지 중',
  'end.here': '여기서 끝',
  'end.turnCount': '{n}장면',
  'end.notFinished': '끝까지 가지 못했습니다',
  'end.held': '쥔 것',
  'end.lifeType': '인생 유형',
  'end.epilogue': '그날의 후일담',
  'end.milestone': '칭호 획득 — {title}',
  'end.achUnlocked': '히든 업적 해금',
  'end.achNote': '다음 판에도 기록에 남습니다.',
  'end.achMissed': '히든 업적',
  'end.achBefore': '도전 전',
  'end.achHint': '힌트 — {hint}',
  'end.turnDone': '{n}장면 완주',
  'end.turnStop': '{n}장면에서 멈춤',
  'end.challengeClear': '오늘의 챌린지 클리어',
  'end.challengeMissed': '오늘의 챌린지',
  'end.echoLine': '그때의 선택이 여기까지 왔습니다 — {label}',
  'end.crossLabel': '만약 다른 선택을 했다면',
  'end.crossChosen': '고른 것 — {label}',
  'end.crossOther': '다른 길 — {label}',
  'end.crossOtherLocked': '다른 길 — {label} (자물쇠: {need})',
  'end.crossNote': '결과는 적어 두지 않습니다. 그 길이 궁금하면 다음 생에 한 번 걸어 보세요.',
  'end.collectLabel': '다음 생의 수집 힌트',
  'end.collectEnding': '{kind} 《{title}》',
  'end.collectCond': '조건 — {bits}',
  'end.collectDoor': '{n}턴의 자물쇠 — {need}',
  'end.collectFoot': '2회차부터 도감이 한 칸씩 채워집니다. 조건은 이 시대 기준입니다.',

  // 카드 · 공유
  'card.save': '카드 저장',
  'card.saveOk': '카드를 저장했습니다',
  'card.saveFail': '저장하지 못했습니다. 길게 눌러 저장해 주세요.',
  'card.share': '공유하기',
  'card.copy': '문구 복사',
  'card.emoji': '궤적 복사',
  'card.shareOk': '공유 문구를 복사했습니다',
  'card.shareFail': '공유할 수 없습니다. 카드를 저장해 주세요.',
  'card.copyOk': '복사했습니다',
  'card.copyFail': '복사하지 못했습니다',
  'card.challenge': '친구 도발 링크 복사',
  'card.challengeOk': '도발 링크를 복사했습니다. 붙여넣기만 하면 끝.',
  'card.challengeFail': '복사하지 못했습니다. 문구 복사를 이용해 주세요.',
  'card.challengeTitle': '친구 도발 링크',
  'card.copyFailTitle': '복사 실패',
  'card.emojiOk': '이모지 궤적을 복사했습니다',
  'card.emojiFail': '복사하지 못했습니다',
  'card.milestoneTitle': '칭호 획득',
  'card.retry': '다시 하기',
  'card.reroll': '운명 새로 뽑기',
  'card.codex': '운명 도감',
  'card.archive': '지난 인생',
  'card.feedback': '의견 보내기',
  'card.tagline': '너도 열 번 살아봐',
  'card.journey': '이번 생의 궤적',
  'card.fate': '운명',
  'card.choices': '선택',
  'card.codexLabel': '도감 {pct}%',
  'card.challenge': '챌린지 클리어',

  // 유물
  'heir.title': '✨ 유물 계승',
  'heir.empty': '이번 생에는 남길 만한 물건이 없었습니다. 다음 생은 빈손으로 시작합니다.',
  'heir.desc': '이번 생이 끝나면 쥔 것은 사라집니다. <b>1개</b>를 골라 다음 생 1턴부터 들고 시작하세요.',
  'heir.none': '아직 고르지 않았습니다.',
  'heir.picked': '지금 지정된 유물 — {name}',
  'heir.next': '다음 생은 『{name}』과(와) 함께 시작합니다.',
  'heir.saveFail': '저장하지 못했습니다(시크릿 모드일 수 있습니다).',
  'heir.toast': '계승 유물 지정 — {name}',
  'heir.keeping': '계승 중',
  'heir.sub': '1턴부터 {kind}으로 들고 시작합니다. 이번 생이 끝나면 소모됩니다.',

  // 도감 · 칭호
  'codex.title': '모은 운명',
  'codex.close': '닫기',
  'codex.rate': '수집률',
  'codex.next': '다음 칭호 「{title}」까지 {left}%p · {got}/{total}칸',
  'codex.all': '모든 칸을 모았습니다 · {got}/{total}칸',
  'codex.traits': '특성',
  'codex.items': '소지품 · 인연',
  'codex.endings': '발견한 엔딩',
  'codex.foot': '잠근 칸을 누르면 힌트가 한 줄 더 열립니다. 기록은 이 브라우저에만 남습니다.',
  'codex.counts': '특성 {traits}/{traitsTotal} · 소지품 {items}/{itemsTotal} · 엔딩 {kinds}/{kindsTotal}종',
  'codex.other': '외 {n}개 기록',
  'codex.tags': '태그 {tags} · 판정 +{roll}%p',
  'codex.locked': '???',
  'codex.saveNote': '도감·유물·기록은 현재 브라우저에 자동 저장되며, 기기 변경이나 시크릿 모드에서는 초기화됩니다.',
  'codex.targets': '다음 생 표적',
  'codex.targetsFoot': '이 시대에서 아직 못 본 것들입니다.',

  // 소리 · 기타
  'sound.on': '소리 켜짐',
  'sound.off': '소리 꺼짐',
  'bgm.on': '음악 켜짐',
  'bgm.off': '음악 꺼짐',
  'bgm.label': '배경 음악',
  'bgm.volume': '볼륨',
  'narr.on': '나레이션 켜짐',
  'narr.off': '나레이션 꺼짐',
  'narr.no': '나레이션 불가',
  'narr.unsupported': '이 브라우저는 나레이션을 지원하지 않습니다',
  'narr.welcome': '나레이션을 켰습니다. 오늘의 시대와 선택의 결과를 읽어 드립니다.',
  'narr.onToast': '나레이션 켜짐',
  'narr.offToast': '나레이션 꺼짐',
  'wild.on': '야생 모드 — 손실이 커지고 희귀 운명이 두 배로 나옵니다',
  'wild.off': '일반 모드 — 손실과 확률이 원래대로 돌아갑니다',
  'streak.today': '오늘 한 판을 마쳤습니다.',
  'streak.tomorrow': '오늘 한 판이면 {n}일째{title}.',
  'streak.bonus': ' 시작 운 +{n}',
  'streak.line': '🔥 {n}일 연속{title}',
  'boot.notFoundTitle': '그 날짜의 게임이 없습니다',
  'boot.notFoundBody': '{date} 은(는) 아카이브에 없습니다.',
  'boot.today': '오늘의 게임으로',
  'boot.archive': '지난 인생 보기',
  'boot.failTitle': '게임을 불러오지 못했습니다',
  'boot.failBody': '잠시 뒤 다시 열어 주세요. 계속되면 {email} 로 알려 주세요.',
  'boot.retry': '다시 열기',
  'boot.enMissing': 'This date has no English edition yet. Playing the Korean original — the interface stays in English.',
  'challenge.wealth': '재산 60 이상으로 끝까지 살아남기',
  'challenge.reputation': '평판 65 이상으로 끝까지 살아남기',
  'challenge.luck': '운 70 이상으로 끝까지 살아남기',
  'challenge.wild': '야생 모드로 끝까지 완주하기',
  'challenge.items': '소지품·인연 3개 이상 쥐고 끝까지 완주하기',
  'challenge.health': '체력 45 이상으로 끝까지 살아남기',
  'challenge.ending': '현실 이상의 엔딩 보기',
  'challenge.echo': '복선을 회수하고 끝까지 완주하기',
  'challenge.clear': '챌린지 클리어',
  'challenge.fail': '오늘의 챌린지는 다음 판에',
};

const EN = {
  'site.name': 'An Unlived Today',
  'site.tagline': 'An interactive story that changes every midnight',
  'mode.today': "Today's era",
  'mode.past': 'Past lives',
  'mode.wild': 'Wild mode',
  'mode.normal': 'Normal',
  'mode.wildShort': 'WILD',
  'stat.health': 'Health',
  'stat.wealth': 'Wealth',
  'stat.luck': 'Luck',
  'stat.reputation': 'Standing',
  'stat.short.health': 'HP',
  'stat.short.wealth': 'Wealth',
  'stat.short.luck': 'Luck',
  'stat.short.reputation': 'Standing',
  'ending.legendary': 'Legendary ending',
  'ending.normal': 'Realistic ending',
  'ending.bad': 'Downfall ending',
  'ending.hidden': 'Hidden ending',
  'ending.gameover': 'Life cut short',
  'tier.great': 'Critical',
  'tier.success': 'Success',
  'tier.fail': 'Failure',
  'kind.item': 'Item',
  'kind.bond': 'Bond',
  'rarity.common': 'Common',
  'rarity.rare': 'Rare',
  'rarity.epic': 'Heroic',
  'rarity.mythic': 'Mythic',

  'start.play': 'Live this era',
  'start.destiny': 'Starting fate',
  'start.codex': 'Open the codex',
  'start.reroll': 'Reroll fate',
  'start.rerollNote': 'Reroll if it does not fit',
  'start.rerollCount': 'Rerolled {n}×',
  'start.traitLine': 'Starting fate',
  'start.codexNote': 'Codex — fates {traits}/{traitsTotal} · items {items}/{itemsTotal} · endings {kinds}/{kindsTotal}',
  'start.achNote': 'Hidden achievements unlocked: {n}',
  'start.fast': '⚡ Fast replay',
  'start.fastOn': '⚡ Fast replay on — dialogue and rolls resolve instantly',
  'start.fastHint': 'Finish one run to unlock this.',
  'start.normalSpeed': 'Watch at normal speed',
  'start.challenge': "Today's challenge",
  'start.challengeDone': "Today's challenge cleared",
  'start.start': 'Live this era',
  'start.arcadeCharm': 'Arcade charm',
  'start.arcadeNote': 'You cleared one arcade game today — starting Luck +{n}',

  'play.narration': 'Narration',
  'play.result': 'Outcome',
  'play.fullHint': 'Full scene · scroll to read',
  'play.continue': 'Continue',
  'play.next': 'Next',
  'play.resultView': 'See the ending',
  'play.exit': '‹ Leave',
  'play.exitConfirm': 'Return to the era screen? This run will not be saved.',
  'play.lockOpen': '✨ Unlocked — {label}',
  'play.lockNeed': '🔒 Requires [{label}]',
  'play.lockAria': '{label} — locked, requires {need}',
  'play.lockCond': 'Opens with {summary}',
  'play.lockToast': 'A locked choice has opened',
  'play.lockToastTitle': '{label} — unlocked',
  'play.success': 'Success {p}%',
  'play.chanceAria': '{label} — {p}% success chance',
  'play.rollOf': 'Roll {p} or less to succeed · critical at {great}',
  'play.itemGained': 'You gained <b>{name}</b>',
  'play.itemToast': '{kind} gained — {name}',
  'play.itemToastTitle': 'Something new in your hands',
  'play.bigUp': 'The tide turned',
  'play.bigDown': 'You paid the price',
  'play.riskBadge': '⚠ {stat} {value} — {short}',
  'play.riskTitle': '💥 {label} — you became a target',
  'play.riskToast': '{label} — sudden penalty',
  'play.echoTag': 'Echo',
  'play.echoToast': 'An earlier choice just came back',
  'play.echoToastTitle': 'Butterfly effect',
  'play.synergyItem': '“{name}” helped with this judgment.',
  'play.synergyRoll': '“{name}” added +{sum}%p to your success chance.',
  'play.synergyGuard': '“{name}” held you up when you were about to lose strength.',
  'play.actTag': 'By hand',

  // 참여형 인터랙션 (v10)
  'act.kicker': 'Hands-on',
  'act.skip': 'Skip',
  'act.attempts': '{n} left',
  'act.tier.great': 'Perfect',
  'act.tier.success': 'Done',
  'act.tier.fail': 'Missed',
  'act.tier.skip': 'Skipped',
  'act.unsupported': 'This motion could not open on this screen.',
  'act.selected': '“{label}” selected. Tap where it goes.',
  'act.right': 'It landed where it belongs.',
  'act.wrong': 'Wrong slot. Try again.',
  'act.sortHint': 'Drag a card, or tap it and then tap a slot.',
  'act.clueLabel': 'Clue —',
  'act.tryOpen': 'Turn the lock',
  'act.cipherWrong': 'The lock catches.',
  'act.cipherJammed': 'The lock has jammed.',
  'act.cipherHint': 'Set the numbers and turn the lock. (Keyboard ↑↓)',
  'act.digitUp': 'One up',
  'act.digitDown': 'One down',
  'act.tapStop': 'Tap to stop it now',
  'act.tapAgain': 'Too close. Once more.',
  'act.stampHint': 'Drag the seal into place, then hold to land the right pressure.',
  'act.pressHold': 'Hold to press',
  'act.stampLabel': 'Seal',
  'act.scaleHint': 'Tap weights onto the right pan. When the beam levels, check it.',
  'act.scaleWrong': 'Still off balance.',
  'act.scaleOut': 'No weights left.',
  'act.confirm': 'Check',
  'act.leftLabel': 'Left',
  'act.rightLabel': 'Right',
  'act.seqWatch': 'Watch the order the lights come on.',
  'act.seqNow': 'Tap the same order. (1–4)',
  'act.seqWrong': 'Wrong order. It will show again.',
  'act.seqLonger': 'One more light this time.',
  'act.fireHint': 'Hold the match to build the flame. Do not lose it when the wind comes.',
  'act.fireOut': 'The flame went out.',
  'act.matchLabel': 'Match',
  'act.keyHint': 'Drag the key into the keyhole.',
  'act.keyIn': 'The key is in. Now turn it.',
  'act.keyTurn': 'Turn the key',
  'act.keySlow': 'That took a while.',
  'act.keyLabel': 'Key',
  'act.wipeHint': 'Rub the covered part away. (Keyboard: arrows + Enter)',
  'act.wipeLabel': 'Rub away the cover',
  'act.fastSkip': '⚡ Fast play — hands-on moments are skipped.',
  'act.kind.mail_sort': 'Sorting the mail',
  'act.kind.drop_slot': 'Into the boxes',
  'act.kind.key_turn': 'Turning the key',
  'act.kind.wipe_reveal': 'Wiping it clear',
  'act.kind.balance_timing': 'Finding balance',
  'act.kind.cipher_dial': 'Cracking the lock',
  'act.kind.stamp_press': 'Pressing the seal',
  'act.kind.scale_balance': 'Weighing it out',
  'act.kind.sequence_tap': 'Following the signal',
  'act.kind.ignite_hold': 'Lighting the fire',
  'act.kind.unknown': 'By hand',

  'npc.eyebrow': 'Someone on the road · {turn}',
  'npc.after': '{n} scenes later',
  'npc.meet': 'You met {name} on the road. {situation}',
  'npc.help': 'You offered a hand. You did not name a price.',
  'npc.trade': 'You settled it as a trade. The numbers remained; the warmth did not.',
  'npc.ignore': 'You walked past. The wind rose behind you.',
  'mid.eyebrow': 'Interlude',
  'mid.title': 'Stop. Breathe once.',
  'mid.line': '{era} — {n} scenes in.',
  'mid.noChange': 'Nothing lost yet',
  'mid.trait': 'What you gathered becomes strength — {list}',
  'mid.held': 'What you carry',
  'mid.hintHealth': 'Your body is running thin. Guard it on the road left.',
  'mid.hintWealth': 'Your purse is nearly empty. Avoid heavy spending.',
  'mid.hintOk': 'You can still hold. Now comes what you leave behind.',
  'mid.next': 'Walk on',

  'end.gameoverTitle': 'It ended here',
  'end.wildSuffix': ' · Wild',
  'end.cause': 'Cause — {cause}',
  'end.gradeUpper': 'Top {pct}%',
  'end.gradeHint': 'among {n} lives that reached the end today',
  'end.here': 'The end',
  'end.turnCount': 'Scene {n}',
  'end.notFinished': 'did not make it to the end',
  'end.held': 'What you held',
  'end.lifeType': 'Life type',
  'end.epilogue': 'What came of that day',
  'end.milestone': 'Title earned — {title}',
  'end.achUnlocked': 'Hidden achievement unlocked',
  'end.achNote': 'It stays in your record for the next run.',
  'end.achMissed': 'Hidden achievement',
  'end.achBefore': 'not yet attempted',
  'end.achHint': 'Hint — {hint}',
  'end.turnDone': '{n} scenes, all the way',
  'end.turnStop': 'stopped at scene {n}',
  'end.challengeClear': "Today's challenge cleared",
  'end.challengeMissed': "Today's challenge",
  'end.echoLine': 'That earlier choice carried all the way here — {label}',
  'end.crossLabel': 'Had you chosen otherwise',
  'end.crossChosen': 'You chose — {label}',
  'end.crossOther': 'The other road — {label}',
  'end.crossOtherLocked': 'The other road — {label} (locked: {need})',
  'end.crossNote': 'No outcomes here. Walk that road yourself next life.',
  'end.collectLabel': 'What to hunt next life',
  'end.collectEnding': '{kind} — {title}',
  'end.collectCond': 'Needs — {bits}',
  'end.collectDoor': 'Locked door at turn {n} — {need}',
  'end.collectFoot': 'The codex fills one cell at a time from the second run. Conditions are for this era.',

  'card.save': 'Save card',
  'card.saveOk': 'Card saved',
  'card.saveFail': 'Could not save. Press and hold the image to save it.',
  'card.share': 'Share',
  'card.copy': 'Copy text',
  'card.copyOk': 'Copied',
  'card.copyFail': 'Could not copy',
  'card.shareOk': 'Share text copied',
  'card.shareFail': 'Could not share. Save the card instead.',
  'card.emoji': 'Copy path',
  'card.emojiOk': 'Copied the journey',
  'card.emojiFail': 'Could not copy',
  'card.challenge': 'Copy a dare for a friend',
  'card.challengeOk': 'Dare copied. Paste it anywhere.',
  'card.challengeFail': 'Could not copy. Try the copy-text button.',
  'card.challengeTitle': 'Dare for a friend',
  'card.copyFailTitle': 'Copy failed',
  'card.milestoneTitle': 'Title earned',
  'card.retry': 'Play again',
  'card.reroll': 'New fate',
  'card.codex': 'Fate codex',
  'card.archive': 'Past lives',
  'card.feedback': 'Send feedback',
  'card.tagline': 'Live ten turns of your own',
  'card.journey': 'The path of this life',
  'card.fate': 'Fate',
  'card.choices': 'Choices',
  'card.codexLabel': 'Codex {pct}%',
  'card.challengeOk': 'CHALLENGE CLEAR',

  'heir.title': '✨ Heirloom',
  'heir.empty': 'Nothing worth passing on this time. The next life starts empty-handed.',
  'heir.desc': 'What you hold disappears when this life ends. Choose <b>one</b> to carry into turn 1 of the next life.',
  'heir.none': 'Nothing chosen yet.',
  'heir.picked': 'Current heirloom — {name}',
  'heir.next': 'The next life begins with “{name}”.',
  'heir.saveFail': 'Could not save (private mode?).',
  'heir.toast': 'Heirloom set — {name}',
  'heir.keeping': 'carried over',
  'heir.sub': 'Carried from turn 1 as a {kind}. It is consumed when this life ends.',

  'codex.title': 'Fates collected',
  'codex.close': 'Close',
  'codex.rate': 'Collection',
  'codex.next': '{left}%p to the next title “{title}” · {got}/{total}',
  'codex.all': 'Every cell collected · {got}/{total}',
  'codex.traits': 'Fates',
  'codex.items': 'Items & bonds',
  'codex.endings': 'Endings found',
  'codex.foot': 'Tap a locked cell for another hint. Records stay in this browser only.',
  'codex.counts': 'fates {traits}/{traitsTotal} · items {items}/{itemsTotal} · endings {kinds}/{kindsTotal}',
  'codex.other': 'and {n} more',
  'codex.tags': 'tags {tags} · rolls +{roll}%p',
  'codex.locked': '???',
  'codex.saveNote': 'Codex, heirlooms and records are saved in this browser. Changing devices or using private mode resets them.',
  'codex.targets': 'Next targets',
  'codex.targetsFoot': 'Still unseen in this era.',

  'sound.on': 'Sfx on',
  'sound.off': 'Sfx off',
  'bgm.on': 'Music on',
  'bgm.off': 'Music off',
  'bgm.label': 'Background music',
  'bgm.volume': 'Volume',
  'narr.on': 'Narration on',
  'narr.off': 'Narration off',
  'narr.no': 'Narration unavailable',
  'narr.unsupported': 'This browser does not support narration',
  'narr.welcome': 'Narration is on. It will read the era and the outcome of your choices.',
  'narr.onToast': 'Narration on',
  'narr.offToast': 'Narration off',
  'wild.on': 'Wild mode — losses grow and rare fates appear twice as often',
  'wild.off': 'Normal mode — losses and odds are back to normal',
  'streak.today': 'You finished a run today.',
  'streak.tomorrow': 'One run today makes it day {n}{title}.',
  'streak.bonus': ' Starting Luck +{n}',
  'streak.line': '🔥 {n}-day streak{title}',
  'boot.notFoundTitle': 'No story for that date',
  'boot.notFoundBody': '{date} is not in the archive.',
  'boot.today': "Today's story",
  'boot.archive': 'Past lives',
  'boot.failTitle': 'Could not load the story',
  'boot.failBody': 'Please try again in a moment. If it persists, write to {email}.',
  'boot.retry': 'Try again',
  'boot.enMissing': 'This date has no English edition yet. You are playing the Korean original with an English interface.',
  'challenge.wealth': 'Reach the end with Wealth 60+',
  'challenge.reputation': 'Reach the end with Standing 65+',
  'challenge.luck': 'Reach the end with Luck 70+',
  'challenge.wild': 'Finish the story in Wild mode',
  'challenge.items': 'Finish the story holding 3+ items or bonds',
  'challenge.health': 'Reach the end with Health 45+',
  'challenge.ending': 'Reach a realistic or better ending',
  'challenge.echo': 'Call back a planted choice and reach the end',
  'challenge.clear': 'Challenge cleared',
  'challenge.fail': "Today's challenge waits for the next run",
};

/** 특성 이름·설명 (id 기준) */
export const TRAIT_EN = {
  'sharp-eye': ['Keen Eye', 'You read what people are really after.'],
  'iron-body': ['Iron Constitution', 'You can lose sleep and your body still holds.'],
  'thrifty': ['Thrifty Hand', 'You know what to spend on and what to spare.'],
  'soft-tongue': ['Soft Tongue', 'One sentence puts people at ease.'],
  'stubborn': ['Stubborn Streak', 'Once decided, you do not turn back.'],
  'empty-pockets': ['Empty Pockets', 'Nothing to lose, and that makes you bold.'],
  'light-step': ['Light Step', 'Long roads never bore you.'],
  'merchant-nose': ['Merchant’s Nose', 'You smell where prices will move.'],
  'ledger-memory': ['Ledger Memory', 'Faces and numbers stick the first time.'],
  'cold-reader': ['Cold Reader', 'You catch the moment a lie begins.'],
  'street-smart': ['Street Sense', 'You take the long way around danger.'],
  'late-bloomer': ['Late Bloomer', 'Your real strength arrives after the halfway mark.'],
  'golden-spoon': ['Silver-Spoon Peddler', 'Your pack starts lighter than everyone else’s.'],
  'iron-will': ['Unbroken Will', 'You get up even after a hit.'],
  'silver-tongue': ['Gathering Voice', 'People you meet once come back as allies.'],
  'child-of-fate': ['Child of Fate', 'The dice lean your way more often than they should.'],
  'nameless-prodigy': ['Nameless Prodigy', 'Nobody taught you, yet you can do it all.'],
};

/** 소지품 이름·설명 (id 기준) — kind 는 코드가 정한다 */
export const ITEM_EN = {
  'an-bronze': ['Bronze Mirror', 'It reflects traces, not just a face.'],
  'an-wooden-tag': ['Wooden Tablet', 'A scrap of wood listing a name and a measure of grain.'],
  'an-dagger': ['Bronze Dagger', 'The handle is worn smoother than the blade.'],
  'an-shaman': ['Village Shaman', 'The one who prayed for harvests remembers people first.'],
  'an-count-rope': ['Knot-Counting Rope', 'A habit of counting grain sacks by knots.'],
  'an-straw': ['A Pair of Straw Shoes', 'The only shoes a long-road walker has.'],
  'gr-ledger': ['Tax Ledger', 'Received and left behind are written on the same line.'],
  'gr-tally': ['Palace Pass', 'A small token that opens one gate.'],
  'gr-bow': ['Horn Bow', 'Your fingertips remember the draw.'],
  'gr-merchant': ['Gaegyeong Merchant Guild', 'A deal that settles itself without a price.'],
  'gr-abacus': ['Abacus', 'The fastest way to count what is owed.'],
  'gr-oilcoat': ['Oilcloth Raincoat', 'Oiled cloth pushes rain away.'],
  'jo-ledger': ['Old Ledger', 'Values and names written down. It means you do not forget.'],
  'jo-pass': ['Government Pass', 'You pass the checkpoints without a toll.'],
  'jo-sword': ['Silver-Hilted Knife', 'You hope never to use it. If you must, it matters.'],
  'jo-regular': ['Regular Customer', 'Someone who returns without asking for a discount.'],
  'jo-abacus': ['Counting Frame', 'Numbers counted by hand do not lie.'],
  'jo-raincoat': ['Straw Rain Cape', 'No reason is needed to keep the rain off.'],
  'mk-notebook': ['Worn Notebook', 'Promised dates fill every page.'],
  'mk-badge': ['Club Membership Card', 'A name from the days of modem screeches.'],
  'mk-envelope': ['Hidden Envelope', 'Money folded where nobody would look.'],
  'mk-pen': ['Fountain Pen', 'One signature can turn a table.'],
  'mk-vest': ['Reflective Vest', 'The color that lets the night see you first.'],
  'mk-card': ['The Owner’s Card', 'It comes with an invitation to call once.'],
  'mk-lantern': ['Oil Lamp', 'It has not gone out since the letter came back.'],
  'ct-receipt': ['Receipt File', 'Spent and earned, in order.'],
  'ct-idcard': ['Employee Badge', 'A card that opens a door — and decides which door you leave by.'],
  'ct-barista': ['Café Owner', 'They raise your cup before you say your name.'],
  'ct-battery': ['Spare Battery', 'A small weight that keeps you reachable.'],
  'ct-calc': ['Calculator App', 'Profit is a number, not a feeling.'],
  'ct-helmet': ['Old Helmet', 'One long scratch across the side.'],
  'sf-chip': ['Data Chip', 'One fragment of a record that was never erased.'],
  'sf-pass': ['Temporary Access Card', 'A door that stays open only until today.'],
  'sf-drone': ['Recovery Drone', 'A small machine that returns when called.'],
  'sf-oxygen': ['Emergency Oxygen', 'A margin for the stretch where breathing stops.'],
  'sf-orbital': ['Orbit Calculator', 'It avoids losses when the orbit shifts.'],
  'sf-hook': ['Magnetic Hook', 'A tool for catching what falls.'],
  'fa-oath': ['Old Oath', 'Break it and your name burns first.'],
  'fa-token': ['Gate Token', 'A small proof needed at every check.'],
  'fa-dagger': ['Silver Dagger', 'The handle is worn, not the blade.'],
  'fa-seal': ['Guild Seal', 'This one stamp opens doors.'],
  'fa-dice': ['Fortune-Teller’s Dice', 'To a reader of numbers, they are a prophecy.'],
  'fa-cloak': ['Traveler’s Cloak', 'Two layers against the cold of night.'],
  'df-notebook': ['Record Book', 'Words and numbers kept side by side.'],
  'df-pass': ['Entry Pass', 'Through the appointed door at the appointed hour.'],
  'df-ally': ['Steadfast Ally', 'Someone who comes when you call.'],
  'df-tool': ['Defense Tool', 'Heavier in presence than in weight.'],
  'df-ledger': ['Accounting Book', 'The difference between what came in and what left.'],
  'df-cloth': ['Waterproof Cloth', 'Folded, it is pocket-sized.'],
};

/** 칭호 4단계 */
export const MILESTONE_EN = ['Apprentice Chronicler', 'Fate Collector', 'Witness of Eras', 'Ruler of Past Lives'];

/** 연속 플레이 칭호 */
export const STREAK_EN = { '한 달의 손': 'Hand of a Month', '보름의 손': 'Hand of a Fortnight', '일주일의 손': 'Hand of a Week', '사흘의 손': 'Hand of Three Days' };

/** 잠금 조건에 쓰는 짧은 이름 — 한국어 조건 라벨을 영어로. */
const LABEL_EN = {
  '천재적 눈치': 'Keen Eye', '타고난 건강': 'Iron Constitution', '알뜰한 살림': 'Thrifty Hand',
  '부드러운 말투': 'Soft Tongue', '고집 센 사람': 'Stubborn Streak', '빈털터리': 'Empty Pockets',
  '가벼운 발걸음': 'Light Step', '값을 아는 코': 'Merchant’s Nose', '장부 같은 기억': 'Ledger Memory',
  '사람 읽는 눈': 'Cold Reader', '골목의 요령': 'Street Sense', '늦게 피는 사람': 'Late Bloomer',
  '금수저 보부상': 'Silver-Spoon Peddler', '꺾이지 않는 의지': 'Unbroken Will', '사람을 모으는 말': 'Gathering Voice',
  '운명의 총아': 'Child of Fate', '이름 없는 천재': 'Nameless Prodigy',
  '낡은 수첩': 'Worn Notebook', '동호회 회원증': 'Club Membership Card',
  '재산': 'Wealth', '평판': 'Standing', '체력': 'Health', '운': 'Luck',
  '호롱불': 'Oil Lamp', '윤덕수': 'Yun Deoksu', '국장': 'the postmaster',
};

export function t(key, vars = {}) {
  const table = isEN ? EN : KO;
  let s = table[key] ?? KO[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** 한국어 문장을 그대로 받되, 영어면 대응 문장으로 바꾼다. */
export const pick = (ko, en) => (isEN ? en : ko);

/** 특성 표시 이름 */
export function traitName(tr) {
  if (!tr) return '';
  if (!isEN) return tr.name || '';
  const row = TRAIT_EN[tr.id];
  return row ? row[0] : tr.name;
}
export function traitDesc(tr) {
  if (!tr) return '';
  if (!isEN) return tr.desc || '';
  const row = TRAIT_EN[tr.id];
  return row ? row[1] : '';
}

/** 소지품 표시 이름 */
export function itemName(it) {
  if (!it) return '';
  if (!isEN) return it.name || '';
  const row = ITEM_EN[it.id];
  return row ? row[0] : it.name;
}
export function itemDesc(it) {
  if (!it) return '';
  if (!isEN) return it.desc || '';
  const row = ITEM_EN[it.id];
  return row ? row[1] : '';
}

/** '인연'/'소지품' 같은 종류 */
export const kindLabel = (kind) => (isEN ? (kind === '인연' ? 'Bond' : 'Item') : kind);

/** 조건 라벨(한국어로 만들어진 것)을 영어로 바꾼다. */
export function translateLabel(s) {
  if (!isEN) return s;
  let out = String(s);
  for (const [ko, en] of Object.entries(LABEL_EN)) out = out.replaceAll(ko, en);
  return out.replaceAll(' 또는 ', ' or ');
}

/** 연속 플레이 한 줄 */
export function streakLine(info) {
  if (!info || !info.count) return '';
  if (!isEN) return t('streak.line', { n: info.count, title: info.title ? ` · ${info.title}` : '' });
  const title = STREAK_EN[info.title] || info.title || '';
  return t('streak.line', { n: info.count, title: title ? ` · ${title}` : '' });
}

/** 영어 엔딩 화면용 짧은 야사 평 — 한국어 원문 대신 자연스러운 영어 한 줄. */
const EN_EPITAPHS = {
  legendary: ['The road remembered the one who never dropped a letter.', 'They did not become a legend. They became a landmark.'],
  hidden: ['Only the ones who listened heard the door open.', 'The answer had been written in an earlier page all along.'],
  normal: ['Nothing grand happened. Not one thing was lost.', 'A quiet life, kept in good order.'],
  bad: ['The last page was written by someone else.', 'The world moved on before the sentence ended.'],
  gameover: ['The story stopped where the strength did.', 'One more turn was all it needed.'],
};
export function enEpitaph(kind, seed = '') {
  const rows = EN_EPITAPHS[kind] || EN_EPITAPHS.normal;
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return rows[h % rows.length];
}

/** 영어 사인 — 중도 탈락·몰락 엔딩에 한 줄. 한국어 funnyCause 와 같은 입력을 받는다. */
const EN_CAUSES = {
  health: [
    'The body kept the accounts that ambition would not.',
    'Two days of sleep were owed, and the debt was called in.',
    'The shoulders gave out before the plan did.',
  ],
  wealth: [
    'The purse emptied before the month did.',
    'One more payment, and there was no more.',
    'The ledger closed itself.',
  ],
  reputation: [
    'A name spent too often at the market.',
    'People stopped asking, and the road emptied.',
    'The last person who would have vouched for you had already left.',
  ],
  general: [
    'The day ended before the argument did.',
    'One turn short of the story you had in mind.',
    'Nothing dramatic. The road simply stopped.',
  ],
};

export function enCause({ survived = false, endingKey = 'bad', stats = {}, turn = 0, date = '' } = {}) {
  if (survived && endingKey !== 'bad') return null;
  const seed = `${date}:${endingKey}:${turn}:${Math.round(stats.health ?? 0)}:${Math.round(stats.wealth ?? 0)}`;
  const dominant = ['health', 'wealth', 'reputation']
    .map((k) => ({ k, v: stats[k] ?? 100 }))
    .sort((a, b) => a.v - b.v)[0];
  const pool = (dominant && EN_CAUSES[dominant.k]) || EN_CAUSES.general;
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return pool[h % pool.length];
}

/** 영어 인생 유형 */
const EN_LIFE_TYPES = [
  { name: 'The Keeper', note: 'You kept what others let go.' },
  { name: 'The Calculator', note: 'You counted first and felt later.' },
  { name: 'The Bridge', note: 'People crossed on you.' },
  { name: 'The Wanderer', note: 'You never stayed long enough to be owned.' },
  { name: 'The Survivor', note: 'You took the hits and stayed standing.' },
];
export function enLifeType(seed = '') {
  let h = 0;
  for (const ch of String(seed)) h = (h * 37 + ch.charCodeAt(0)) % 997;
  return EN_LIFE_TYPES[h % EN_LIFE_TYPES.length];
}

/** 영어 NPC — 시대와 무관하게 어울리는 세 사람 */
const EN_NPCS = [
  { name: 'A courier with a torn map', role: 'someone going the same way', situation: 'They ask to share the road and offer half of what is in their bag.' },
  { name: 'An old shopkeeper', role: 'someone who has seen the street change', situation: 'They remember your name before you give it, and ask whether you are still honest.' },
  { name: 'A child with an empty jar', role: 'someone sent to fetch something', situation: 'They hold out the jar and say the adults are waiting on the other side of the hill.' },
  { name: 'A tired laborer', role: 'someone on the last shift', situation: 'They ask if you can carry one thing for them, just until the corner.' },
];
export function enNpc(seed = '') {
  let h = 0;
  for (const ch of String(seed)) h = (h * 41 + ch.charCodeAt(0)) % 997;
  return EN_NPCS[h % EN_NPCS.length];
}
export const EN_NPC_LINES = {
  help: 'You helped without naming a price. It will be remembered somewhere.',
  trade: 'You made it a trade. The numbers stayed; the warmth did not.',
  ignore: 'You walked on. The wind rose behind you.',
};

/** 영어 잠금 힌트 — 한국어 힌트 대신 짧은 안내 */
export const hintFor = (kind) => {
  if (!isEN) return '';
  if (kind === 'trait') return 'A rare starting fate opens this. Reroll and try again.';
  if (kind === 'item') return 'A certain item from an earlier choice opens this.';
  return 'Reach the required stats to open this.';
};
