/**
 * app.js — 게임 상태기계와 화면 렌더링.
 * 시작(운명 뽑기) → 10턴(주사위 판정) → (5턴 결산) → 엔딩/중도 탈락 → 결과 카드 → 도감.
 */
import { SITE } from './config.js';
import { assignImages, evaluateCondition, applyChange, isDead } from './match-core.js';
import {
  TRAITS, ITEM_PACKS, traitOdds, traitRarity, traitById, itemById,
  rollTraitPair, startingStats, startingItem, traitBundle,
  successChance, resolveOutcome, acquireItemFor, choiceOpen,
  finalBonuses, pickEndingKey, scoreTable, endingGrade,
  totalItemCount, makeRng, MAX_ITEMS,
} from './destiny.js';
import {
  codexCounts, MILESTONES, milestoneFor, nextMilestone, titleOf,
  traitHint, itemHint, endingKinds, endingKindOf,
  ENDING_KINDS, ENDING_KIND_LABEL, ERA_LABEL,
  readCodex as readCodexStore, writeCodex as writeCodexStore, normalizeCodex,
} from './codex.js';
import { epitaphFor, lifeTypeFor, rollNpc, npcChoices, npcEpilogue } from './flavor.js';
import { narration } from './narration.js';
import { sfx } from './sfx.js';
import { mountAds } from './ads.js';
import { mountFeedback } from './feedback.js';
import { drawResultCard, downloadCard, shareResult, copyText } from './share.js';
import {
  OVERFLOW_AT, OVERFLOW_REARM, EMOJI_LEGEND,
  readHeirloom, writeHeirloom, clearHeirloom, heirloomBadge,
  choiceRequirement, requirementLabel, overflowRisks, overflowPenalty,
  funnyCause, journeyEmojis,
} from './v4.js';
import { markToday, readStreak, streakLine, nextTier } from './streak.js';
import { Stage, weatherFor, stageBgFor, STAGE_BG } from './stage.js?v=12';
import { Dialog, splitBeats } from './dialog.js?v=12';
import {
  t, pick, isEN, LANG, traitName, traitDesc, itemName, itemDesc, kindLabel, translateLabel,
  streakLine as localStreakLine, enEpitaph, enLifeType, enNpc, enCause, EN_NPC_LINES, hintFor,
  STREAK_EN, MILESTONE_EN,
} from './i18n.js';
import { bgm } from './bgm.js';
import { flagOf, echoesFor, echoChoices, echoLines } from './foreshadow.js';
import { challengeFor, challengePassed, readCleared, markCleared } from './challenge.js';
import { crossroadsFor, collectionTargets, conditionBits } from './crossroads.js';
import { mountActivity, activityOf } from './interact.js';
import { createStage3D } from './stage25d.js';
import { plateFor } from './plates.js';
import { secretStampFor, noteSecret, readSecrets, SKY_SECRET_LUCK } from './secrets.js';
import { cluesFor, scanFor, evidenceFor, setBonus, setProgress } from './clues.js';
import { createExtras } from './v13.js?v=2';

const $ = (sel) => document.querySelector(sel);
const STAT_LABEL = {
  health: t('stat.health'), wealth: t('stat.wealth'), luck: t('stat.luck'), reputation: t('stat.reputation'),
};
/** HUD 이름표 — 좁은 화면에서도 한눈에 읽히는 짧은 이름. */
const STAT_SHORT = {
  health: t('stat.short.health'), wealth: t('stat.short.wealth'), luck: t('stat.short.luck'), reputation: t('stat.short.reputation'),
};
const STAT_KEYS = ['health', 'wealth', 'luck', 'reputation'];
const ACH_KEY = 'sb.achievements';
const CODEX_KEY = 'sb.codex.v1';
const MODE_KEY = 'sb.mode';
const FAST_KEY = 'sb.fast';
const ARCADE_KEY = 'da.daily.cleared';
const ARCADE_CHARM = 5;
const RUNS_KEY = 'sb.runs.v1';
const WILD_LABEL = t('mode.wild');
const ENDING_LABEL = {
  legendary: t('ending.legendary'), normal: t('ending.normal'), bad: t('ending.bad'), hidden: t('ending.hidden'),
};
const ENDING_COLOR = { legendary: '#a4402c', normal: '#3f6b60', bad: '#5a554b', gameover: '#5a554b', hidden: '#8a6a24' };
const TIER_LABEL = { great: t('tier.great'), success: t('tier.success'), fail: t('tier.fail') };

const state = {
  game: null,
  date: null,
  index: null,
  images: null,
  turn: 1,
  stats: null,
  startStats: null,
  tags: {},
  path: [],
  dead: false,
  ending: null,
  busy: false,
  mode: 'today',
  rng: Math.random,
  seed: null,
  destiny: { traits: [], rerolls: 0, items: [], midApplied: false, finalApplied: false },
  table: null,
  lastRoll: null,
  wild: false,
  arcade: false,
  npc: { data: null, turn: 0, action: null, shown: false },
  newMilestone: null,
  lastSynergy: null,
  turns: [],
  forcedTraits: null,
  inheritedId: null,
  riskArmed: { wealth: true, reputation: true },
  riskCount: 0,
  streak: null,
  stage: null,
  dialog: null,
  flags: {},
  echoes: [],
  fast: false,
  challenge: null,
  challengeCleared: false,
  acts: [],
  // v12 — 3D 무대 · 숨은 연출
  title3d: null,
  title3dOff: false,
  secretLuckGiven: false,
  secretAuraOn: false,
  // v13 — 조사 단서 · 손전등 · 수첩/증거 · 분기 지도
  clues: [],
  foundClues: [],
  clueOpen: null,
  clueHintShown: false,
  scanActive: false,
  evidence: null,
  evidenceUsed: false,
  invMode: null,
  snapshots: {},
  extras: null,
};

/* --------------------------------- PWA ---------------------------------- */
/** 홈 화면 설치·오프라인·TWA(구글 플레이) 준비. 실패해도 게임은 그대로 돈다. */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
  });
}

/* --------------------------------- 부팅 --------------------------------- */
boot();

async function boot() {
  window.__sfx = sfx;
  window.__bgm = bgm;
  window.__i18n = { lang: LANG, isEN };
  registerServiceWorker();
  mountAds();
  mountFeedback($('#feedback'));
  wireSound();
  paintBgm();
  wireStageChrome();
  wireSecrets();
  state.extras = createExtras({
    state,
    toast,
    escapeHtml,
    applyChange,
    renderStats,
    sfx,
    pickEvidence,
    resumeFrom,
    readCodex,
    haptic,
    copyText,
    paintDestiny: renderDestinyBar,
    noteClue: (c) => {
      c.done = true;
      state.foundClues = state.foundClues || [];
      if (!state.foundClues.some((x) => x.id === c.id)) state.foundClues.push({ ...c, done: true });
    },
  });
  state.extras.wire();
  state.extras.boot();
  wireHaptic();
  wireNarration();
  wireCodex();
  wireSheets();
  wireEndTabs();
  mountGameLinks();
  state.wild = readMode();
  state.arcade = arcadeClearedToday();
  state.streak = readStreak(localStorage, kstDate());
  state.fast = readFast();

  const params = new URLSearchParams(location.search);
  const wanted = params.get('date');
  state.seed = params.get('seed');
  if (state.seed) state.rng = makeRng(state.seed);
  // ?traits=값을-아는-코,... — 테스트·재현용으로 초기 운명을 고정한다.
  // QA: 애니메이션·참여형 인터랙션을 끄고 빠르게 도는 모드(테스트용).
  if (params.get('qa') === 'quiet') document.body.classList.add('is-quiet');
  const forced = params.get('traits');
  if (forced) {
    const picked = forced.split(',').map((id) => traitById(id.trim())).filter(Boolean).slice(0, 2);
    if (picked.length) state.forcedTraits = picked;
  }
  // ?debug=1 — QA·재현용. 수치를 직접 밀어 과잉 리스크·사인을 확인한다.
  if (params.get('debug') === '1') {
    window.__sb = {
      state,
      get extras() { return state.extras; },
      apply(delta) {
        state.stats = applyChange(state.stats, delta);
        renderStats();
        paintRiskBadge();
        return { ...state.stats };
      },
      // QA: 특정 장면으로 바로 이동(단서·손전등·증거 장면 확인용).
      goto(turn) {
        const total = state.game?.game_data?.events?.length || 1;
        const n = Math.max(1, Math.min(total, Number(turn) || 1));
        state.busy = false;
        renderTurn(n);
        return n;
      },
    };
  }

  try {
    const indexFile = isEN ? 'data/index.en.json' : 'data/index.json';
    const index = await fetch(indexFile, { cache: 'no-cache' }).then(async (r) => {
      if (!r.ok) {
        if (!isEN) throw new Error(r.status);
        return fetch('data/index.json', { cache: 'no-cache' }).then((x) => {
          if (!x.ok) throw new Error(x.status);
          return x.json();
        });
      }
      return r.json();
    });
    state.index = index;
    const entry = wanted ? index.games.find((g) => g.date === wanted) : index.games[0];
    if (!entry) throw new Error('no-date');
    state.mode = wanted && wanted !== index.latest ? 'past' : 'today';
    await loadGame(entry, index);
  } catch (e) {
    showBootError(e, wanted);
  }
}

async function loadGame(entry, index) {
  let game;
  try {
    game = await fetch(entry.path, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    });
  } catch (e) {
    if (!isEN) throw e;
    // 영어판이 아직 없는 날짜 — 한국어 원문으로 플레이하고 화면에 안내한다.
    const ko = entry.path.replace(/\.en\.json$/, '.json');
    game = await fetch(ko, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw e;
      return r.json();
    });
    state.enFallback = true;
  }
  const manifest = await fetch('data/image-manifest.json', { cache: 'force-cache' }).then((r) => r.json());
  state.game = game;
  state.date = entry.date;
  state.images = assignImages(game.game_data, manifest);
  state.startStats = { ...game.game_data.starting_stats };
  state.challenge = challengeFor(entry.date);
  state.challengeCleared = !!readCleared(localStorage, entry.date);
  document.body.dataset.ready = '1';
  applySeo(game, entry, index);
  syncLangLinks(entry.date);
  renderStart();
}

/** 지난 날짜를 보는 중에는 언어 전환 링크에도 같은 날짜를 넘긴다. */
function syncLangLinks(date) {
  const wanted = new URLSearchParams(location.search).get('date');
  if (!wanted || !date) return;
  document.querySelectorAll('a.lang').forEach((a) => {
    const href = a.getAttribute('href') || '';
    const cut = href.split('?')[0];
    a.setAttribute('href', `${cut}?date=${encodeURIComponent(date)}`);
  });
}

function showBootError(e, wanted) {
  const main = $('#main');
  const start = $('#screen-start');
  if (start) start.hidden = true;
  const box = document.createElement('section');
  box.className = 'screen is-on';
  box.innerHTML = wanted
    ? `<h1 class="era__title">${t('boot.notFoundTitle')}</h1>
       <p class="intro">${t('boot.notFoundBody', { date: escapeHtml(wanted) })}</p>
       <p><a class="btn btn--primary" href="./">${t('boot.today')}</a>
          <a class="btn btn--ghost" href="archive.html">${t('boot.archive')}</a></p>`
    : `<h1 class="era__title">${t('boot.failTitle')}</h1>
       <p class="intro">${t('boot.failBody', { email: escapeHtml(SITE.email) })}</p>
       <p><a class="btn btn--primary" href="./">${t('boot.retry')}</a></p>`;
  main.insertBefore(box, main.firstChild);
  console.error(e);
}

function applySeo(game, entry, index) {
  const s = game.seo_meta;
  document.title = `${s.page_title} | ${t('site.name')}`;
  setMeta('name', 'description', s.meta_description);
  setMeta('property', 'og:title', s.og_title);
  setMeta('property', 'og:description', s.og_description);
  setMeta('property', 'og:url', s.canonical);
  setMeta('property', 'og:locale', isEN ? 'en_US' : 'ko_KR');
  setMeta('name', 'twitter:title', s.og_title);
  setMeta('name', 'twitter:description', s.og_description);
  setMeta('name', 'twitter:image', 'https://tlschs10038.github.io/Game/possession/images/og-card.png');
  const canon = document.querySelector('link[rel="canonical"]');
  if (canon) canon.href = s.canonical;
  const dateLabel = $('#date-label');
  if (dateLabel) dateLabel.textContent = entry.date.replace(/-/g, '.');
  const badge = $('#mode-badge');
  if (badge) {
    const isPast = state.mode === 'past';
    badge.textContent = isPast ? t('mode.past') : t('mode.today');
    badge.hidden = false;
  }
}

function setMeta(attr, key, value) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

/* -------------------------------- 시작 화면 ------------------------------- */
/** 타이틀 포스터 — 시대별 키 아트(직접 제작). 모바일은 4:5, 데스크톱은 16:9. */
function posterFor(g) {
  const key = stageBgFor(g);
  return { key, wide: `images/poster/${key}.webp`, tall: `images/poster/${key}-m.webp` };
}

function renderStart() {
  const g = state.game.game_data;
  const start = $('#screen-start');
  start.hidden = false;
  document.body.classList.add('is-title');
  document.body.classList.remove('is-ended');

  const hero = $('#hero-img');
  const poster = posterFor(g);
  if (hero) {
    hero.removeAttribute('srcset');
    hero.src = poster.tall;
    hero.alt = g.era_title;
    const wide = $('#hero-wide');
    if (wide) wide.srcset = poster.wide;
    document.documentElement.style.setProperty('--era-poster', `url("${poster.wide}")`);
  }

  $('#era-title').textContent = g.era_title;
  const sheetTitle = $('#era-sheet-title');
  if (sheetTitle) sheetTitle.textContent = g.era_title;
  const dateLabel = $('#date-label');
  if (dateLabel) dateLabel.textContent = String(state.date || '').replace(/-/g, '.');
  // 장면 수에 맞춘 실제 플레이 길이 — '10턴' 고정 표기를 없앤다.
  const fine = $('#title-fine');
  if (fine) {
    const scenes = g.events?.length || 10;
    const mins = Math.max(2, Math.round(scenes * 0.35));
    fine.textContent = isEN ? `${scenes} scenes · ${mins} min · no login` : `${scenes}장면 · ${mins}분 · 로그인 없음`;
  }
  $('#era-hook').textContent = g.era_hook;
  $('#era-intro').textContent = g.era_intro;
  $('#start-kicker').textContent = state.mode === 'past' ? t('mode.past') : t('mode.today');

  if (!state.destiny.traits.length) {
    state.destiny.traits = state.forcedTraits?.length
      ? [...state.forcedTraits]
      : rollTraitPair(state.rng, { wild: state.wild });
  }
  renderTraits();

  const unlocked = countAchievements();
  const note = $('#ach-note');
  if (note) {
    note.textContent = unlocked ? t('start.achNote', { n: unlocked }) : '';
    note.hidden = !unlocked;
  }
  paintCodexNote();
  paintCodexProgress();
  paintMode();
  paintArcadeNote();
  paintHeirloomNote();
  paintStreakNote();
  paintChallenge();
  paintFast();
  paintLangNote();
  state.extras?.lobby.render(state.index, state.date, state.game);
  ensureTitle3D(g, poster);

  const reroll = $('#btn-reroll');
  if (reroll) reroll.onclick = () => {
    sfx.pick();
    state.destiny.traits = rollTraitPair(state.rng, { wild: state.wild });
    state.destiny.rerolls += 1;
    renderTraits(true);
  };
  const startBtn = $('#btn-start');
  startBtn.onclick = startGame;
  // 전체 이야기 고르기에서 골라 들어온 경우 — 다시 한 번 누르지 않아도 바로 살아 본다(주소에서 표시만 걷어 낸다).
  const params = new URLSearchParams(location.search);
  if (params.get('from') === 'eps' && !document.body.classList.contains('is-quiet')) {
    params.delete('from');
    const qs = params.toString();
    try { history.replaceState(null, '', `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`); } catch { /* noop */ }
    state.extras?.eps?.close?.();
    clearTimeout(state._epsAuto);
    state._epsAuto = setTimeout(() => { if (!document.body.classList.contains('is-playing')) startGame(); }, 260);
  }
  const fastBtn = $('#btn-fast');
  if (fastBtn) fastBtn.onclick = toggleFast;
}

/** 시작 수치 + 아케이드 부적(시작 운 +5) + 연속 플레이 부적(3일부터 +3). 화면과 실제 시작값이 같은 함수를 쓴다. */
function startStatsWithCharm(g) {
  const base = startingStats(g, state.destiny.traits);
  const charm = (state.arcade ? ARCADE_CHARM : 0) + (state.streak?.bonus || 0);
  const setB = setBonus(readCodex());
  const withCharm = charm ? applyChange(base, { luck: charm }) : base;
  return Object.values(setB).some(Boolean) ? applyChange(withCharm, setB) : withCharm;
}

function renderTraits(animate = false) {
  const g = state.game.game_data;
  const adj = startStatsWithCharm(g);
  const wrapEl = $('#start-traits');

  wrapEl.innerHTML = state.destiny.traits.map((tr) => {
    const rarity = traitRarity(tr);
    return `<article class="trait trait--${tr.rarity}" data-trait="${escapeHtml(tr.id)}">
      <p class="trait__rarity"><span class="trait__badge">${t(`rarity.${rarity.key}`)}</span><span class="trait__odds">${formatOdds(tr)}</span></p>
      <h3 class="trait__name">${escapeHtml(traitName(tr))}</h3>
      <p class="trait__desc">${escapeHtml(traitDesc(tr))}</p>
      <p class="trait__effect">${escapeHtml(effectText(tr))}</p>
    </article>`;
  }).join('');

  if (animate) {
    wrapEl.classList.remove('is-rolled');
    void wrapEl.offsetWidth;
    wrapEl.classList.add('is-rolled');
    sfx.tap();
  }

  $('#start-stats').innerHTML = STAT_KEYS.map((k) => {
    const base = g.starting_stats[k] ?? 0;
    const v = adj[k];
    const d = v - base;
    const mod = d ? `<i class="mini__mod ${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : ''}${d}</i>` : '';
    return `<span class="mini"><b>${STAT_LABEL[k]}</b> ${v}${mod}</span>`;
  }).join('');

  const line = $('#trait-line');
  if (line) {
    line.innerHTML = `${t('start.traitLine')} · ` + state.destiny.traits.map((tr) => {
      const r = traitRarity(tr);
      return `<b>${escapeHtml(traitName(tr))}</b><span class="trait-line__rarity trait-line__rarity--${tr.rarity}">${t(`rarity.${r.key}`)}</span>`;
    }).join(' ');
  }

  const note = $('#reroll-note');
  if (note) {
    note.textContent = state.destiny.rerolls
      ? t('start.rerollCount', { n: state.destiny.rerolls })
      : t('start.rerollNote');
  }
}

function formatOdds(trait) {
  const pct = traitOdds(trait, { wild: state.wild }) * 100;
  const text = pct >= 10 ? String(Math.round(pct)) : pct.toFixed(1);
  return `${text}%`;
}

function signed(n) {
  return `${n > 0 ? '+' : ''}${n}`;
}

function effectText(tr) {
  const bits = [];
  for (const k of STAT_KEYS) {
    const v = tr.stat?.[k];
    if (v) bits.push(isEN ? `${STAT_LABEL[k]} ${signed(v)} at start` : `시작 ${STAT_LABEL[k]} ${signed(v)}`);
  }
  for (const k of STAT_KEYS) {
    const v = tr.guard?.[k];
    if (v) bits.push(isEN ? `${STAT_LABEL[k]} loss -${v}` : `${STAT_LABEL[k]} 손실 -${v}`);
  }
  if (tr.roll) bits.push(isEN ? `success +${tr.roll}%` : `판정 성공 +${tr.roll}%`);
  if (tr.great) bits.push(isEN ? `critical range +${tr.great}%` : `대성공 구간 +${tr.great}%`);
  if (tr.items) bits.push(isEN ? `starts with ${tr.items} bond` : `인연 ${tr.items}명과 시작`);
  for (const k of STAT_KEYS) {
    const v = tr.mid?.[k];
    if (v) bits.push(isEN ? `${STAT_LABEL[k]} ${signed(v)} midway` : `${STAT_LABEL[k]} ${signed(v)} (중반)`);
  }
  return bits.join(' · ') || (isEN ? 'No stat change' : '수치 변화 없음');
}

function startGame() {
  sfx.tap();
  // 첫 터치에서 조용한 환경음이 자연스럽게 깔린다(날씨 앰비언스는 장면이 이어받는다).
  sfx.unlock();
  sfx.ambient('wind');
  const g = state.game.game_data;
  state.turn = 1;
  state.stats = startStatsWithCharm(g);
  state.startStats = { ...state.stats };
  state.tags = {};
  state.path = [];
  state.dead = false;
  state.ending = null;
  state.busy = false;
  state.lastRoll = null;
  state.table = null;
  state.destiny.items = [];
  state.destiny.midApplied = false;
  state.destiny.finalApplied = false;
  // 스토리 원고가 있는 시대는 장면 사이에 무작위 조우를 끼워 넣지 않는다(이야기 흐름 보호).
  const authored = g.events.every((e) => e.scene);
  state.npc = authored
    ? { data: null, turn: 0, action: null, shown: true }
    : { data: rollNpc(g.visual_era, state.rng), turn: Math.floor(g.events.length / 2) + 1 + Math.floor(state.rng() * 2), action: null, shown: false };
  state.newMilestone = null;
  state.lastSynergy = null;
  state.turns = [];
  state.acts = [];
  state.flags = {};
  state.echoes = [];
  state.riskArmed = { wealth: true, reputation: true };
  state.riskCount = 0;
  state.secretLuckGiven = false;
  state.secretAuraOn = false;
  state.clues = [];
  state.foundClues = [];
  state.clueOpen = null;
  state.clueHintShown = false;
  state.evidence = null;
  state.evidenceUsed = false;
  state.snapshots = {};
  state.extras?.evidence.show(null);

  const ally = startingItem(g, state.destiny.traits);
  if (ally) state.destiny.items.push(ally);
  equipHeirloom();

  $('#screen-start').hidden = true;
  $('#screen-end').hidden = true;
  $('#screen-mid').hidden = true;
  $('#screen-npc').hidden = true;
  $('#screen-play').hidden = false;
  $('#era-mini').textContent = g.era_title;
  document.body.classList.remove('is-ended', 'is-title');
  document.body.classList.add('is-playing', 'is-entering');
  setTimeout(() => document.body.classList.remove('is-entering'), 900);

  // 로비의 무대는 접는다 — 플레이 무대와 그림 두 벌을 동시에 들고 있지 않게(폰 메모리).
  dropTitle3D();
  ensureStage();
  state.dialog?.setSpeed(state.fast ? 4 : 1);
  buildStatRows();
  buildTicks();
  bgm.start(g.visual_era);
  paintChallengeHud();
  renderTurn(1);
}

/** 저장된 계승 유물을 이번 생 소지품에 장착한다(1턴부터). */
function equipHeirloom() {
  const item = readHeirloom(localStorage);
  state.inheritedId = item?.id || null;
  if (item && !state.destiny.items.some((it) => it.id === item.id)) state.destiny.items.push(item);
}

/** --------------------------------- 게임 화면 ------------------------------ */
/** HUD 수치 아이콘 — 얇은 선 아이콘. 외부 아이콘 파일 없음. */
const STAT_ICON = {
  health: '<path d="M12 20s-7-4.3-7-9.2A4 4 0 0 1 12 8a4 4 0 0 1 7 2.8C19 15.7 12 20 12 20z"/>',
  wealth: '<circle cx="12" cy="12" r="7.4"/><path d="M9.2 10.2h5.6M9.2 13h5.6M12 8.6v6.8"/>',
  luck: '<path d="M12 3.4l1.7 5 5 1.6-5 1.7-1.7 5-1.7-5-5-1.7 5-1.6z"/>',
  reputation: '<path d="M12 4l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.3l5-.7z"/>',
};

function buildStatRows() {
  $('#stats').innerHTML = STAT_KEYS.map((k) => `
    <div class="stat" role="img" data-stat="${k}" aria-label="${STAT_LABEL[k]} 0">
      <svg class="stat__ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">${STAT_ICON[k]}</svg>
      <span class="stat__name" aria-hidden="true">${STAT_SHORT[k]}</span>
      <span class="stat__label">${STAT_LABEL[k]}</span>
      <span class="stat__num" aria-hidden="true">0</span>
      <span class="stat__gauge" aria-hidden="true"><i class="stat__trail"></i><i class="stat__fill"></i></span>
    </div>
  `).join('');
}

function buildTicks() {
  const total = state.game.game_data.events.length;
  $('#ticks').innerHTML = Array.from({ length: total }, (_, i) => `<i data-tick="${i + 1}"></i>`).join('');
  $('#ticks').setAttribute('aria-hidden', 'true');
}

function renderStats(prev) {
  for (const k of STAT_KEYS) {
    const row = document.querySelector(`#stats .stat[data-stat="${k}"]`);
    if (!row) continue;
    const value = Math.max(0, Math.min(100, Math.round(state.stats[k])));
    const fill = row.querySelector('.stat__fill');
    const trail = row.querySelector('.stat__trail');
    if (fill) fill.style.width = `${value}%`;
    if (trail) trail.style.width = `${value}%`;
    const num = row.querySelector('.stat__num');
    num.textContent = String(value);
    row.setAttribute('aria-label', `${STAT_LABEL[k]} ${value}`);
    row.setAttribute('role', 'meter');
    row.setAttribute('aria-valuemin', '0');
    row.setAttribute('aria-valuemax', '100');
    row.setAttribute('aria-valuenow', String(value));
    if (prev && prev[k] !== value) {
      const d = value - prev[k];
      num.classList.remove('pop', 'flash-up', 'flash-down');
      void num.offsetWidth;
      num.classList.add('pop', d > 0 ? 'flash-up' : 'flash-down');
      row.classList.remove('is-up', 'is-down');
      void row.offsetWidth;
      row.classList.add(d > 0 ? 'is-up' : 'is-down');
      const badge = document.createElement('span');
      badge.className = `floatdelta ${d > 0 ? 'up' : 'down'}`;
      badge.textContent = `${d > 0 ? '+' : ''}${d}`;
      badge.setAttribute('aria-hidden', 'true');
      row.appendChild(badge);
      setTimeout(() => badge.remove(), 1600);
      setTimeout(() => row.classList.remove('is-up', 'is-down'), 900);
    }
  }
  state.stage?.setCritical((state.stats?.health ?? 100) <= 25);
  paintClimate();
}

/** 무대 분위기 — 체력·재산 위기면 붉게, 네 수치가 모두 높으면 금빛으로. */
function paintClimate() {
  if (!state.stage) return;
  const s = state.stats || {};
  const crisis = (s.health ?? 100) <= 25 || (s.wealth ?? 100) <= 20;
  const golden = !crisis && STAT_KEYS.every((k) => (s[k] ?? 0) >= 70);
  state.stage.setClimate(crisis ? 'crisis' : golden ? 'golden' : '');
}

function checkContext() {
  return { stats: state.stats, traits: state.destiny.traits, items: state.destiny.items, wild: state.wild };
}

/* --------------------- v13: 장면별 조사 · 손전등 · 증거 --------------------- */

/** 이 턴 시작 시점의 상태를 남긴다 — 엔딩 화면에서 그 장면부터 다시 하기 위해. */
function snapshotTurn() {
  state.snapshots[state.turn] = {
    stats: { ...state.stats },
    tags: { ...state.tags },
    items: state.destiny.items.map((i) => ({ ...i })),
    flags: { ...state.flags },
    path: [...state.path],
    turns: state.turns.map((x) => ({ ...x })),
    acts: [...state.acts],
    echoes: [...state.echoes],
    clues: (state.clues || []).map((c) => ({ ...c })),
    foundClues: (state.foundClues || []).map((c) => ({ ...c })),
  };
}

/** 장면에 붙은 단서·손전등·증거를 준비한다. */
function setupSceneExtras(ev, turn) {
  const date = state.date;
  state.clues = cluesFor(date, turn).map((c) => ({ ...c, done: false }));
  state.stage?.setClues(state.clues);

  const scanCfg = scanFor(date, turn);
  if (scanCfg && (state.scanCount || 0) < 2 && !document.body.classList.contains('is-quiet') && state.stage?.stage3d) {
    state.scanCount = (state.scanCount || 0) + 1;
    setTimeout(() => {
      if (state.turn !== turn || !state.stage) return;
      state.extras?.scan.init(scanCfg.spots);
    }, 1400);
  }

  state.extras?.evidence.show(evidenceFor(date, turn));
  paintInvBadge();
}

function paintInvBadge() {
  const el = $('#inv-badge');
  if (!el) return;
  const n = (state.destiny?.items?.length || 0) + (state.foundClues || []).filter((c) => c.done).length;
  el.textContent = String(n);
}

/** 선택지 방향 배지 — 어떤 수치가 오르고 내리는지 은은하게. */
function choiceDirection(ch, ctx) {
  const sc = ch.stat_change || {};
  const bits = Object.entries(sc)
    .filter(([, v]) => v !== 0)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 2)
    .map(([k, v]) => `<span class="${v > 0 ? 'is-up' : 'is-down'}">${v > 0 ? '↑' : '↓'} ${escapeHtml(STAT_SHORT[k])}</span>`);
  if (!bits.length) return '';
  const risky = successChance(ch, ctx) ? `<span title="${escapeHtml(t('choice.uncertain'))}">?</span>` : '';
  return bits.join('') + risky;
}

/** 증거로 내민 것. */
function pickEvidence(id) {
  state.extras?.evidence.pick(id);
}

/** 엔딩 화면의 분기 지도에서 '이 장면부터' 다시. */
function resumeFrom(turn) {
  const snap = state.snapshots?.[turn];
  if (!snap) return;
  state.stats = { ...snap.stats };
  state.tags = { ...snap.tags };
  state.destiny.items = snap.items.map((i) => ({ ...i }));
  state.flags = { ...snap.flags };
  state.path = [...snap.path];
  state.turns = snap.turns.map((x) => ({ ...x }));
  state.acts = [...snap.acts];
  state.echoes = [...snap.echoes];
  state.clues = (snap.clues || []).map((c) => ({ ...c }));
  state.foundClues = (snap.foundClues || []).map((c) => ({ ...c }));
  state.dead = false;
  state.busy = false;
  state.table = null;
  state.lastRoll = null;
  state.ending = null;
  state.scanCount = 0;
  $('#screen-end').hidden = true;
  $('#screen-mid').hidden = true;
  document.body.classList.remove('is-ended');
  document.body.classList.add('is-playing');
  $('#screen-play').hidden = false;
  ensureStage();
  buildStatRows();
  buildTicks();
  sfx.pick();
  renderTurn(turn);
}

/** 무대·대화창은 한 번만 만든다. */
function ensureStage() {
  if (!state.stage) {
    state.stage = new Stage($('#screen-play'));
    state.dialog = new Dialog({
      box: $('#dialog'),
      textEl: $('#dlg-text'),
      tagEl: $('#dlg-tag'),
      cueEl: $('#dlg-cue'),
      skipEl: $('#dlg-skip'),
      hintEl: $('#dlg-hint'),
    });
    const hint = $('#dlg-hint');
    if (hint) hint.textContent = t('play.fullHint');
  }
  state.stage.resize();
  state.stage.startLoop();
  state.stage.charEl?.classList.add('is-in');
  state.stage.onSecretTap(() => triggerSkySecret('play'));
  state.stage.onClueTap((id) => state.extras?.clues.open(id));
  window.__stage = state.stage;
}

function monthOf(date) {
  const m = String(date || '').slice(5, 7);
  return Number(m) || new Date().getMonth() + 1;
}

function renderTurn(turn) {
  state.turn = turn;
  const g = state.game.game_data;
  const total = g.events.length;
  const ev = g.events[turn - 1];
  const img = state.images?.turns.find((t) => t.turn === turn);

  $('#turn-label').textContent = isEN ? `Chapter ${turn}` : `제 ${turn}장`;
  const cap = $('#hud-scene');
  if (cap) cap.textContent = ev.scene || '';
  $('#turn-label')?.setAttribute('aria-label', isEN ? `Chapter ${turn} of ${total}` : `${total}장 중 ${turn}장`);
  document.querySelectorAll('#ticks i').forEach((el, i) => {
    el.classList.toggle('is-done', i + 1 < turn);
    el.classList.toggle('is-now', i + 1 === turn);
  });

  const hudMode = $('#hud-mode');
  if (hudMode) {
    hudMode.hidden = !state.wild;
    hudMode.textContent = 'WILD';
  }
  $('#era-mini').textContent = g.era_title;

  ensureStage();
  state.stage.setEra(g.visual_era);
  const bgKey = stageBgFor(g);
  // v17 — 장면마다 시대 키 아트 두 장(A 실내 / B 바깥) 중 하나를 골라 쓴다.
  const plate = plateFor(bgKey, ev.scene || '', ev.situation || '', turn, false);
  state.stage.setBackdrop(plate?.src || STAGE_BG[bgKey], g.era_title, bgKey);
  state.stage.setScene({
    src: plate?.src,
    turn,
    issue: ev.is_issue_event,
    alt: img?.alt || '',
    caption: ev.scene || '',
    situation: ev.situation || '',
    chapter: isEN ? `Chapter ${turn}` : `${turn}장`,
  });
  state.stage.focusChoice(false);
  if (state.extras) {
    snapshotTurn();
    setupSceneExtras(ev, turn);
  }
  state.stage.setPhase(turn, total);
  state.stage.setMood('calm');
  const weather = weatherFor(g.visual_era, ev.situation, monthOf(state.date));
  state.stage.setWeather(weather);
  sfx.ambient(weather === 'rain' ? 'rain' : weather === 'snow' ? 'snow' : weather === 'mist' || weather === 'dust' ? 'wind' : 'none');
  bgm.start(g.visual_era);
  paintChallengeHud();

  $('#situation').textContent = ev.situation;

  const box = $('#choices');
  box.innerHTML = '';
  box.classList.remove('is-open');
  box.setAttribute('aria-hidden', 'true');

  const outcome = $('#outcome');
  outcome.hidden = true;
  outcome.classList.remove('is-in');
  const roll = $('#roll');
  roll.hidden = true;
  roll.dataset.tier = '';
  roll.classList.remove('is-rolling');
  $('#roll-tier').textContent = '';
  $('#outcome-text').textContent = '';
  $('#deltas').innerHTML = '';
  $('#item-note').hidden = true;
  const riskNote = $('#risk-note');
  if (riskNote) { riskNote.hidden = true; riskNote.textContent = ''; }
  const synergy = $('#synergy-note');
  if (synergy) { synergy.hidden = true; synergy.textContent = ''; }
  $('#btn-next').disabled = true;
  state.busy = true;

  renderStats();
  renderDestinyBar();
  paintRiskBadge();

  const beats = splitBeats(ev.situation).map((text) => ({ tag: t('play.narration'), kind: 'narration', text }));
  const echoes = echoesFor(ev, state.flags);
  for (const e of echoes) {
    if (e.line) beats.push({ tag: t('play.echoTag'), kind: 'echo', text: e.line });
  }
  if (echoes.length) {
    sfx.unlockChime();
    toast(t('play.echoToast'), { type: 'trophy', icon: '🦋', title: t('play.echoToastTitle') });
  }
  state.dialog.play(beats, { auto: false, onDone: () => beginTurnAction(ev) });

  narration.speak(ev.situation);
  sfx.page();
}

/** 이 턴의 선택지 목록 — 데이터 선택지 + 회수된 복선이 여는 선택지. 한 턴 안에서는 고정. */
function choicesOf(ev) {
  if (state.choiceTurn === state.turn && state.choiceList) return state.choiceList;
  state.choiceTurn = state.turn;
  state.choiceList = [...ev.choices, ...echoChoices(ev, state.flags)];
  return state.choiceList;
}

/** 대화가 끝나면 선택지를 무대 위로 슬라이드업. */
function openChoices(ev) {
  const ctx = checkContext();
  const box = $('#choices');
  box.innerHTML = '';
  const list = choicesOf(ev);
  let sawRisk = false;
  list.forEach((ch, i) => {
    const req = choiceRequirement(ch, ctx);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice';
    btn.style.setProperty('--i', String(i));
    if (req.gated) btn.classList.add('choice--sealed', req.open ? 'is-open' : 'is-locked');
    btn.dataset.index = String(i);
    btn.innerHTML = `<span class="choice__key">${String.fromCharCode(65 + i)}</span><span class="choice__label"></span>`;
    btn.querySelector('.choice__label').textContent = ch.label;
    const dir = choiceDirection(ch, req);
    if (dir) {
      const dirBox = document.createElement('span');
      dirBox.className = 'choice__dir';
      dirBox.innerHTML = dir;
      btn.appendChild(dirBox);
    }
    if (ch.echo) {
      const tag = document.createElement('span');
      tag.className = 'choice__echo';
      tag.textContent = `🦋 ${pick('복선', 'Echo')} — ${escapeHtml(ch.echoLabel || '')}`;
      btn.appendChild(tag);
      btn.classList.add('choice--echo');
    }

    if (req.gated) {
      const lock = document.createElement('span');
      lock.className = 'choice__lock';
      lock.textContent = req.open ? t('play.lockOpen', { label: translateLabel(req.label) }) : t('play.lockNeed', { label: translateLabel(req.label) });
      btn.appendChild(lock);
      btn.setAttribute('data-lock', req.label);
      if (!req.open) {
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
        btn.setAttribute('aria-label', t('play.lockAria', { label: ch.label, need: translateLabel(req.label) }));
        btn.title = t('play.lockCond', { summary: translateLabel(req.summary) });
      } else {
        sfx.unlockChime();
        toast(t('play.lockToast'), { type: 'trophy', icon: '✨', title: t('play.lockToastTitle', { label: translateLabel(req.label) }) });
      }
    }

    const chance = successChance(ch, ctx);
    if (chance) {
      sawRisk = true;
      const parts = chance.parts.slice(0, 3)
        .map((p) => `${escapeHtml(oddsLabel(p))} ${signed(p.value)}%`)
        .join(' · ');
      const odds = document.createElement('span');
      odds.className = 'choice__odds';
      odds.innerHTML = `<b>${t('play.success', { p: chance.p })}</b>${parts ? `<i>${parts}</i>` : ''}`;
      btn.appendChild(odds);
      btn.classList.add('choice--risk');
      if (!req.gated || req.open) btn.setAttribute('aria-label', t('play.chanceAria', { label: ch.label, p: chance.p }));
    }
    btn.addEventListener('pointerenter', () => { if (!btn.disabled) sfx.hover(); });
    if (!req.gated || req.open) btn.addEventListener('click', () => choose(i));
    box.appendChild(btn);
  });
  if (sawRisk) state.stage?.setMood('tense');
  box.classList.add('is-open');
  box.setAttribute('aria-hidden', 'false');
  box.style.setProperty('--count', String(list.length));
  state.busy = false;
  const first = box.querySelector('.choice:not([disabled])');
  // 데스크톱에서만 첫 선택지에 키보드 포커스(모바일은 선택 상태처럼 보이지 않게).
  if (first && window.matchMedia?.('(min-width: 768px)').matches) first.focus({ preventScroll: true });
}

/** 성공 확률 줄의 한 조각 — 영어 화면에서 특성·소지품 이름이 한국어로 남지 않게. */
function oddsLabel(part) {
  if (!part) return '';
  if (part.kind === 'trait') return traitName({ id: part.id, name: part.label });
  if (part.kind === 'item') return itemName({ id: part.id, name: part.label });
  return translateLabel(part.label);
}

/* ------------------------- 참여형 인터랙션 (v10) ------------------------- */
const ACT_UI = {
  kicker: t('act.kicker'),
  skip: t('act.skip'),
  attempts: t('act.attempts'),
  unsupported: t('act.unsupported'),
  tiers: {
    great: t('act.tier.great'), success: t('act.tier.success'), fail: t('act.tier.fail'), skip: t('act.tier.skip'),
  },
  kinds: {
    mail_sort: t('act.kind.mail_sort'), drop_slot: t('act.kind.drop_slot'), key_turn: t('act.kind.key_turn'),
    wipe_reveal: t('act.kind.wipe_reveal'), balance_timing: t('act.kind.balance_timing'),
    cipher_dial: t('act.kind.cipher_dial'), stamp_press: t('act.kind.stamp_press'),
    scale_balance: t('act.kind.scale_balance'), sequence_tap: t('act.kind.sequence_tap'),
    ignite_hold: t('act.kind.ignite_hold'), unknown: t('act.kind.unknown'),
  },
  prompts: {}, hints: {},
  actSelected: t('act.selected'), actRight: t('act.right'), actWrong: t('act.wrong'), actSortHint: t('act.sortHint'),
  clueLabel: t('act.clueLabel'), tryOpen: t('act.tryOpen'), cipherWrong: t('act.cipherWrong'),
  cipherJammed: t('act.cipherJammed'), cipherHint: t('act.cipherHint'), digitUp: t('act.digitUp'), digitDown: t('act.digitDown'),
  tapStop: t('act.tapStop'), tapAgain: t('act.tapAgain'),
  stampHint: t('act.stampHint'), pressHold: t('act.pressHold'), stampLabel: t('act.stampLabel'),
  scaleHint: t('act.scaleHint'), scaleWrong: t('act.scaleWrong'), scaleOut: t('act.scaleOut'),
  confirm: t('act.confirm'), leftLabel: t('act.leftLabel'), rightLabel: t('act.rightLabel'),
  seqWatch: t('act.seqWatch'), seqNow: t('act.seqNow'), seqWrong: t('act.seqWrong'), seqLonger: t('act.seqLonger'),
  fireHint: t('act.fireHint'), fireOut: t('act.fireOut'), matchLabel: t('act.matchLabel'),
  keyHint: t('act.keyHint'), keyIn: t('act.keyIn'), keyTurn: t('act.keyTurn'), keySlow: t('act.keySlow'), keyLabel: t('act.keyLabel'),
  wipeHint: t('act.wipeHint'), wipeLabel: t('act.wipeLabel'),
};

/** 이번 턴의 참여형 인터랙션을 띄운다. 없으면 곧바로 선택지로. */
function beginTurnAction(ev) {
  const act = activityOf(ev);
  if (!act) { openChoices(ev); return; }
  if (document.body.classList.contains('is-quiet')) { openChoices(ev); return; }
  if (state.fast) {
    toast(t('act.fastSkip'), { icon: '⚡' });
    applyActivity(act, { tier: 'skip', type: act.type });
    openChoices(ev);
    return;
  }
  const host = $('#activity');
  if (!host) { openChoices(ev); return; }
  state.busy = true;
  mountActivity({
    host,
    act,
    ui: ACT_UI,
    onResolve: (res) => {
      state.busy = false;
      applyActivity(act, res);
      const text = res.tier === 'skip' ? '' : activityText(act, res.tier);
      if (!text) { openChoices(ev); return; }
      const beats = [{ tag: t('play.actTag'), kind: 'result', text }];
      state.dialog.play(beats, { auto: true, onDone: () => openChoices(ev) });
    },
  });
}

function activityEffect(act, tier) {
  if (tier === 'great') return act.great || act.win || null;
  if (tier === 'success') return act.win || null;
  if (tier === 'fail') return act.lose || null;
  return act.skip || null;
}
function activityText(act, tier) {
  const eff = activityEffect(act, tier);
  return eff && typeof eff.text === 'string' ? eff.text : '';
}

/** 인터랙션 결과를 실제 수치·소지품·flag 로 반영한다. */
function applyActivity(act, res) {
  const eff = activityEffect(act, res.tier) || {};
  const prev = { ...state.stats };
  if (eff.stat_change) state.stats = applyChange(state.stats, eff.stat_change);
  const good = res.tier === 'great' || res.tier === 'success';
  if (good && act.win?.flag) state.flags[act.win.flag] = true;
  if (res.tier === 'fail' && act.lose?.flag) state.flags[act.lose.flag] = true;
  if (good && act.win?.item && state.destiny.items.length < MAX_ITEMS) {
    const it = itemById(act.win.item);
    if (it && !state.destiny.items.some((x) => x.id === it.id)) {
      state.destiny.items.push({ ...it });
      toast(t('play.itemToast', { kind: kindLabel(it.kind), name: itemName(it) }), {
        type: 'trophy', icon: '🎒', title: t('play.itemToastTitle'),
      });
      sfx.gain();
    }
  }
  if (res.tier !== 'skip') state.acts.push({ turn: state.turn, type: res.type || act.type, tier: res.tier });
  state.dead = isDead(state.stats);
  renderStats(prev);
  renderDestinyBar();
  paintRiskBadge();
  const up = STAT_KEYS.some((k) => state.stats[k] > prev[k]);
  const down = STAT_KEYS.some((k) => state.stats[k] < prev[k]);
  if (up || down) playDeltaSound(prev, state.stats);
  if (state.stage) state.stage.react(down && !up ? 'loss' : up && !down ? 'gain' : 'hit');
  if (res.tier !== 'skip') state.stage?.pulse(good ? 'gain' : 'fail');
}

function renderDestinyBar() {
  const bar = $('#destiny-bar');
  if (!bar) return;
  const traits = state.destiny.traits.map((tr) => {
    const r = traitRarity(tr);
    return `<span class="pill pill--trait" data-rarity="${tr.rarity}" title="${escapeHtml(t(`rarity.${r.key}`))} · ${escapeHtml(effectText(tr))}">${escapeHtml(traitName(tr))}</span>`;
  });
  const items = state.destiny.items.map((it) => `<span class="pill pill--item" title="${escapeHtml(itemDesc(it))}">${it.heirloom ? `✨ ${pick('계승', 'heirloom')} · ` : `${kindLabel(it.kind)} · `}${escapeHtml(itemName(it))}</span>`);
  const found = (state.foundClues || []).filter((c) => c.done)
    .map((c) => `<span class="pill pill--clue" title="${escapeHtml(t(`clue.${c.id}.line`))}">✦ ${escapeHtml(t(`clue.${c.id}.title`))}</span>`);
  bar.innerHTML = [...traits, ...items, ...found].join('');
  bar.dataset.count = String(state.destiny.items.length);
  paintInvBadge();
}

/**
 * 재산·평판이 92를 처음 넘는 순간의 돌발 패널티.
 * 넘고 있는 동안에는 배지만 남고, 86 아래로 내려가면 다시 경계한다(재무장).
 */
function fireOverflow(prev) {
  const fired = [];
  let next = { ...state.stats };
  for (const risk of overflowRisks(next)) {
    if (!state.riskArmed[risk.key]) continue;
    if ((prev[risk.key] ?? 0) >= OVERFLOW_AT) continue;
    const pen = overflowPenalty(risk.key, `${state.date}:${state.turn}:${risk.key}`);
    if (!pen) continue;
    next = applyChange(next, pen.change);
    state.riskArmed[risk.key] = false;
    state.riskCount += 1;
    fired.push({ ...risk, line: pen.line, change: pen.change });
  }
  for (const key of Object.keys(state.riskArmed)) {
    if ((next[key] ?? 0) < OVERFLOW_REARM) state.riskArmed[key] = true;
  }
  state.stats = next;
  return fired;
}

/** 92 이상인 수치가 있으면 HUD 에 경고 배지를 띄운다. */
function paintRiskBadge() {
  const el = $('#risk-badge');
  if (!el) return;
  const risks = overflowRisks(state.stats || {});
  el.hidden = !risks.length;
  if (!risks.length) { el.textContent = ''; return; }
  el.textContent = risks.map((r) => t('play.riskBadge', { stat: STAT_LABEL[r.key], value: r.value, short: translateLabel(r.short) })).join(' · ');
}

/** 돌발 리스크 결과를 결과 문장 아래에 한 줄로 붙인다. */
function paintOverflowNote(fired = []) {
  const el = $('#risk-note');
  if (!el) return;
  if (!fired.length) { el.hidden = true; el.textContent = ''; return; }
  const chips = fired.map((f) => STAT_KEYS.filter((k) => f.change[k])
    .map((k) => `<span class="chip chip--down">${signed(f.change[k])} ${STAT_LABEL[k]}</span>`).join('')).join('');
  el.hidden = false;
  el.innerHTML = `<b>${t('play.riskTitle', { label: translateLabel(fired[0].label) })}</b><span>${escapeHtml(fired[0].line)}</span><div class="deltas">${chips}</div>`;
  toast(t('play.riskToast', { label: translateLabel(fired[0].label) }));
  sfx.lose();
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function choose(index) {
  if (state.busy) return;

  const ev = state.game.game_data.events[state.turn - 1];
  const ch = choicesOf(ev)[index];
  if (!ch) return;
  const ctx = checkContext();
  // 화면이 잠가 둔 선택지는 규칙으로도 한 번 더 막는다.
  if (!choiceOpen(ch, ctx)) return;
  state.busy = true;

  const prev = { ...state.stats };
  const chance = successChance(ch, ctx);

  document.querySelectorAll('.choice').forEach((b) => {
    b.disabled = true;
    b.classList.toggle('is-picked', Number(b.dataset.index) === index);
  });
  state.stage?.focusChoice(true);
  haptic(10);
  sfx.pick();
  // 선택지가 아래로 접히고 결과 대화가 시작된다.
  const box = $('#choices');
  setTimeout(() => box.classList.remove('is-open'), 240);

  const outcome = $('#outcome');
  outcome.hidden = false;
  requestAnimationFrame(() => outcome.classList.add('is-in'));
  $('#btn-next').disabled = true;
  $('#outcome-text').textContent = '';
  $('#deltas').innerHTML = '';
  $('#item-note').hidden = true;

  let resolved;
  if (chance) {
    const roll = 1 + Math.floor(state.rng() * 100);
    await animateDice(roll, chance);
    resolved = resolveOutcome(ch, roll, ctx);
    const rbox = $('#roll');
    rbox.dataset.tier = resolved.tier;
    $('#roll-tier').textContent = TIER_LABEL[resolved.tier];
    const arc = $('#roll-arc');
    if (arc) arc.style.strokeDashoffset = String(Math.max(0, 100 - roll));
    state.lastRoll = { roll, p: chance.p, tier: resolved.tier };
    sfx.diceLand(resolved.tier);
    haptic(resolved.tier === 'great' ? 26 : resolved.tier === 'fail' ? 34 : 14);
    if (resolved.tier === 'great') state.stage?.flash('gold', 560);
    else if (resolved.tier === 'fail') { state.stage?.flash('red', 480); state.stage?.shake(1.7); }
    else state.stage?.flash('white', 240);
    await wait((resolved.tier === 'fail' ? 900 : 760) / (state.fast ? 3 : 1));
    rbox.hidden = true;
    rbox.classList.remove('is-rolling');
  } else {
    resolved = resolveOutcome(ch, 0, ctx);
    state.lastRoll = null;
  }

  state.stats = applyChange(state.stats, resolved.change);
  for (const t of ch.tags || []) state.tags[t] = (state.tags[t] || 0) + 1;
  const flag = flagOf(ch);
  if (flag) state.flags[flag] = true;
  if (ch.echo) state.echoes.push({ turn: state.turn, flag: ch.echo, label: ch.echoLabel || '' });
  state.path.push(ch.id || `${state.turn}${String.fromCharCode(65 + index)}`);
  state.dead = isDead(state.stats);
  if (resolved.tier === 'great') state.stage?.setMood('joy', 2800);
  else if (resolved.tier === 'fail') state.stage?.setMood('tense', 2600);

  const got = acquireItemFor(ch, { era: state.game.game_data.visual_era, owned: state.destiny.items });
  if (got) state.destiny.items.push(got);

  // 재산·평판이 92를 넘으면 표적이 된다(Reigns 식 과잉 리스크).
  const overflow = fireOverflow(prev);

  state.turns.push({
    turn: state.turn,
    id: ch.id || `${state.turn}${String.fromCharCode(65 + index)}`,
    label: ch.label || '',
    tags: [...(ch.tags || [])],
    tier: resolved.tier || 'plain',
    change: Object.fromEntries(STAT_KEYS.map((k) => [k, state.stats[k] - prev[k]])),
    item: got?.id || null,
    dead: state.dead,
  });

  renderStats(prev);
  const up = STAT_KEYS.some((k) => state.stats[k] > prev[k]);
  const down = STAT_KEYS.some((k) => state.stats[k] < prev[k]);
  if (state.stage) state.stage.react(down && !up ? 'loss' : up && !down ? 'gain' : 'hit');
  if (got) sfx.gain();
  playDeltaSound(prev, state.stats);

  $('#outcome-text').textContent = resolved.text;
  const synergyText = synergyFor(ch, ctx);
  const synergyEl = $('#synergy-note');
  if (synergyEl) {
    synergyEl.hidden = !synergyText;
    synergyEl.textContent = synergyText || '';
  }
  narration.speak(`${resolved.text}${synergyText ? ` ${synergyText}` : ''}`);

  renderDestinyBar();
  paintRiskBadge();
  paintOverflowNote(overflow);

  // 결과도 1~2줄씩 — 자동으로 넘어가되 탭하면 더 빠르다.
  const beats = splitBeats(resolved.text).map((text) => ({ tag: t('play.result'), kind: 'result', text }));
  state.dialog.play(beats, { auto: true, onDone: () => revealOutcome(prev, got, overflow) });
}

/** 결과 대화가 끝나면 수치 칩·다음 버튼을 올린다. */
function revealOutcome(prev, got, overflow) {
  const deltas = $('#deltas');
  deltas.innerHTML = STAT_KEYS.filter((k) => state.stats[k] !== prev[k]).map((k) => {
    const d = state.stats[k] - prev[k];
    return `<span class="chip ${d > 0 ? 'chip--up' : 'chip--down'}">${signed(d)} ${STAT_LABEL[k]}</span>`;
  }).join('');

  if (got) {
    state.stage?.pulse('gain');
    const note = $('#item-note');
    note.hidden = false;
    note.innerHTML = `<span class="pill pill--item">${kindLabel(got.kind)} · ${escapeHtml(itemName(got))}</span><span>${pick('을(를) 얻었습니다', ' gained')}</span>`;
    toast(t('play.itemToast', { kind: kindLabel(got.kind), name: itemName(got) }), {
      type: 'trophy', icon: got.kind === '인연' ? '🤝' : '🎒', title: t('play.itemToastTitle'),
    });
  }

  // 큰 변화는 상단 배너로도 알린다(트로피 연출).
  const big = STAT_KEYS.filter((k) => Math.abs(state.stats[k] - prev[k]) >= 5);
  if (big.length) {
    const text = big.map((k) => `${STAT_LABEL[k]} ${signed(state.stats[k] - prev[k])}`).join(' · ');
    const gain = big.some((k) => state.stats[k] > prev[k]);
    toast(text, { type: gain ? 'gain' : 'loss', icon: gain ? '▲' : '▼', title: gain ? t('play.bigUp') : t('play.bigDown') });
  }

  const next = $('#btn-next');
  next.textContent = state.dead || state.turn === state.game.game_data.events.length ? t('play.resultView') : t('play.next');
  next.disabled = false;
  next.onclick = () => advance();
  next.focus({ preventScroll: true });
  state.busy = false;
}

/** 주사위 — 숫자가 빠르게 돌다가 결과에 꽂힌다. */
function animateDice(roll, chance) {
  const box = $('#roll');
  const num = $('#roll-num');
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  box.hidden = false;
  box.dataset.tier = '';
  box.classList.remove('is-rolling');
  void box.offsetWidth;
  box.classList.add('is-rolling');
  $('#roll-tier').textContent = '';
  $('#roll-of').textContent = t('play.rollOf', { p: chance.p, great: chance.greatAt });
  const arc = $('#roll-arc');
  if (arc) arc.style.strokeDashoffset = '100';
  sfx.diceStart();

  return new Promise((resolve) => {
    let done = false;
    const land = () => {
      if (done) return;
      done = true;
      num.textContent = String(roll);
      box.classList.remove('is-rolling');
      resolve();
    };
    if (reduce) { land(); return; }
    const start = performance.now();
    const total = state.fast ? 360 : 1150;
    let lastTick = 0;
    const tick = (now) => {
      if (done) return;
      const t = now - start;
      if (t >= total) { land(); return; }
      const p = t / total;
      const gap = 34 + p * p * 210;
      if (now - lastTick > gap) {
        lastTick = now;
        // 굴리는 숫자는 연출일 뿐이라 게임 난수(state.rng)를 쓰지 않는다.
        num.textContent = String(1 + Math.floor(Math.random() * 100));
        sfx.diceTick();
      }
      requestAnimationFrame(tick);
    };
    // 탭이 가려져 rAF 가 멈춰도 판정은 반드시 끝난다.
    setTimeout(land, total + 700);
    requestAnimationFrame(tick);
  });
}

/**
 * 시너지 대사: 고른 선택의 태그와 맞아떨어진 소지품·특성을 한 줄로 엮는다.
 * (새 데이터 없이 destiny.js 의 태그·roll 값만으로 계산한다)
 */
function synergyFor(choice, ctx = {}) {
  const bits = [];
  const tags = choice?.tags || [];
  const item = (ctx.items || []).find((it) => (it.tags || []).some((tg) => tags.includes(tg)));
  if (item) bits.push(t('play.synergyItem', { name: itemName(item) }));
  const rollTraits = (ctx.traits || []).filter((tr) => tr.roll);
  if (rollTraits.length) {
    const sum = rollTraits.reduce((n, tr) => n + tr.roll, 0);
    bits.push(t('play.synergyRoll', { name: rollTraits.map((tr) => traitName(tr)).join(' · '), sum }));
  }
  const guarded = (ctx.traits || []).filter((tr) => tr.guard && Object.keys(tr.guard).length);
  if (!item && guarded.length && (choice?.stat_change?.health || 0) < 0) {
    bits.push(t('play.synergyGuard', { name: traitName(guarded[0]) }));
  }
  return bits.length ? bits.join(' ') : null;
}

function playDeltaSound(prev, next) {
  let up = 0;
  let down = 0;
  for (const k of STAT_KEYS) {
    const d = next[k] - prev[k];
    if (d > 0) up += d;
    if (d < 0) down += d;
  }
  if (up + Math.abs(down) === 0) sfx.tap();
  else if (down < 0 && up === 0) sfx.lose();
  else sfx.gain();
}

function advance() {
  if (state.dead) return finish('gameover');
  const total = state.game.game_data.events.length;
  const mid = Math.floor(total / 2);
  if (state.turn === total) return finish('finish');
  if (state.turn === mid) return showMid(mid);
  if (state.npc.data && !state.npc.shown && state.turn >= state.npc.turn) return showNpc();
  renderTurn(state.turn + 1);
}

/* ----------------------------- 길에서 만난 사람 ---------------------------- */
/** 영어판은 영어 NPC 풀에서, 한국어판은 시대별 NPC 풀에서 고른다. */
function rollNpcFor(g) {
  return isEN ? enNpc(`${state.date}:${state.turn}:npc`) : rollNpc(g.visual_era, state.rng);
}

function npcEpilogueFor(action) {
  if (!action) return null;
  if (!isEN) return npcEpilogue(state.npc.data, action);
  return [npcLine(action), 'That day was never written in a ledger, but people remembered it.'];
}

function showNpc() {
  const npc = state.npc.data;
  if (!npc) { renderTurn(state.turn + 1); return; }
  state.npc.shown = true;
  state.busy = false;
  state.stage?.stopLoop();
  state.dialog?.reset();
  $('#screen-play').hidden = true;
  $('#screen-mid').hidden = true;
  const screen = $('#screen-npc');
  const bg = $('#scene-img')?.getAttribute('src');
  if (bg) screen.style.backgroundImage = `url("${bg}")`;
  screen.hidden = false;
  hideToast();
  sfx.page();
  $('#npc-turn').textContent = t('npc.after', { n: state.turn });
  $('#npc-name').textContent = npc.name;
  $('#npc-role').textContent = npc.role;
  $('#npc-situation').textContent = npc.situation;
  $('#npc-outcome').hidden = true;
  $('#npc-outcome-text').textContent = '';
  $('#npc-deltas').innerHTML = '';
  const box = $('#npc-choices');
  box.innerHTML = '';
  npcChoices().forEach((ch, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice';
    btn.dataset.npc = ch.key;
    btn.dataset.index = String(i);
    btn.innerHTML = `<span class="choice__key">${String.fromCharCode(65 + i)}</span><span class="choice__label"></span>`;
    btn.querySelector('.choice__label').textContent = isEN ? NPC_CHOICE_EN[ch.key] : ch.label;
    btn.addEventListener('click', () => pickNpc(ch.key, i));
    box.appendChild(btn);
  });
  narration.speak(t('npc.meet', { name: npc.name, situation: npc.situation }));
  screen.classList.remove('is-enter');
  void screen.offsetWidth;
  screen.classList.add('is-enter');
  screen.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

const NPC_ACTION_LINE = {
  help: '손을 내밀었습니다. 값은 매기지 않았습니다.',
  trade: '거래로 정리했습니다. 숫자는 남고 마음은 남지 않았습니다.',
  ignore: '모른 척 지나갔습니다. 뒤에서 바람이 불었습니다.',
};
const NPC_CHOICE_EN = { help: 'Offer a hand', trade: 'Make it a trade', ignore: 'Walk past' };
const npcLine = (action) => (isEN ? EN_NPC_LINES[action] || '' : NPC_ACTION_LINE[action] || '');

function pickNpc(action, index) {
  const npc = state.npc.data;
  const ch = npcChoices().find((c) => c.key === action) || npcChoices()[0];
  const prev = { ...state.stats };
  state.stats = applyChange(state.stats, ch.change);
  state.npc.action = action;
  state.dead = isDead(state.stats);
  document.querySelectorAll('#npc-choices .choice').forEach((b) => {
    b.disabled = true;
    b.classList.toggle('is-picked', Number(b.dataset.index) === index);
  });
  const out = $('#npc-outcome');
  out.hidden = false;
  $('#npc-outcome-text').textContent = npcLine(action);
  $('#npc-deltas').innerHTML = STAT_KEYS.filter((k) => state.stats[k] !== prev[k]).map((k) => {
    const d = state.stats[k] - prev[k];
    return `<span class="chip ${d > 0 ? 'chip--up' : 'chip--down'}">${signed(d)} ${STAT_LABEL[k]}</span>`;
  }).join('');
  playDeltaSound(prev, state.stats);
  narration.speak(`${npc.name}. ${npcLine(action)}`);
  const next = $('#btn-npc-next');
  next.disabled = false;
  next.textContent = state.dead ? t('play.resultView') : t('play.continue');
  next.onclick = () => {
    sfx.tap();
    $('#screen-npc').hidden = true;
    if (state.dead) return finish('gameover');
    $('#screen-play').hidden = false;
    if (state.turn === Math.floor(state.game.game_data.events.length / 2)) return showMid();
    renderTurn(state.turn + 1);
  };
  next.focus({ preventScroll: true });
}

/* -------------------------------- 막간 결산 -------------------------------- */
function showMid(at = Math.floor(state.game.game_data.events.length / 2)) {
  const g = state.game.game_data;
  const mid = traitBundle(state.destiny.traits).mid;
  const before = { ...state.stats };
  if (!state.destiny.midApplied && Object.keys(mid).length) {
    state.stats = applyChange(state.stats, mid);
    state.destiny.midApplied = true;
  }
  const midGain = STAT_KEYS.filter((k) => state.stats[k] !== before[k]);

  const diff = STAT_KEYS.map((k) => state.stats[k] - state.startStats[k]);
  const changed = STAT_KEYS.filter((k, i) => diff[i] !== 0);

  $('#screen-play').hidden = true;
  state.stage?.stopLoop();
  state.dialog?.reset();
  const screen = $('#screen-mid');
  const midBg = $('#scene-img')?.getAttribute('src');
  if (midBg) screen.style.backgroundImage = `url("${midBg}")`;
  screen.hidden = false;
  hideToast();
  sfx.page();

  const summary = changed.length
    ? changed.map((k) => {
      const d = state.stats[k] - state.startStats[k];
      return `<span class="chip ${d > 0 ? 'chip--up' : 'chip--down'}">${signed(d)} ${STAT_LABEL[k]}</span>`;
    }).join('')
    : `<span class="chip">${t('mid.noChange')}</span>`;

  const destiny = [
    ...state.destiny.traits.map((tr) => `<span class="pill pill--trait" data-rarity="${tr.rarity}">${escapeHtml(traitName(tr))}</span>`),
    ...state.destiny.items.map((it) => `<span class="pill pill--item">${it.heirloom ? `✨ ${pick('계승', 'heirloom')} · ` : `${kindLabel(it.kind)} · `}${escapeHtml(itemName(it))}</span>`),
  ].join('');

  $('#mid-body').innerHTML = `
    <p class="eyebrow">${t('mid.eyebrow')}</p>
    <h2 class="mid__title">${t('mid.title')}</h2>
    <p class="mid__line">${escapeHtml(t('mid.line', { era: g.era_title, n: at }))}</p>
    <div class="deltas">${summary}</div>
    ${midGain.length ? `<p class="mid__trait">${t('mid.trait', { list: midGain.map((k) => `${STAT_LABEL[k]} ${signed(state.stats[k] - before[k])}`).join(' · ') })}</p>` : ''}
    ${destiny ? `<p class="mid__label">${t('mid.held')}</p><div class="destiny-bar destiny-bar--mid">${destiny}</div>` : ''}
    <p class="mid__hint">${state.stats.health <= 20 ? t('mid.hintHealth') : state.stats.wealth <= 15 ? t('mid.hintWealth') : t('mid.hintOk')}</p>
  `;

  mountAds(screen);
  $('#btn-mid-next').textContent = t('mid.next');
  $('#btn-mid-next').onclick = () => {
    sfx.tap();
    screen.hidden = true;
    $('#screen-play').hidden = false;
    renderTurn(at + 1);
  };
  screen.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

/* ---------------------------------- 엔딩 ---------------------------------- */
function finish(kind) {
  const g = state.game.game_data;
  const survived = kind !== 'gameover';

  // 10턴을 마쳤으면 오늘의 연속 플레이를 기록한다(아케이드와 같은 키).
  if (survived) state.streak = markToday(localStorage, kstDate());

  if (survived && !state.destiny.finalApplied) {
    state.destiny.finalApplied = true;
    const bonus = finalBonuses({ traits: state.destiny.traits, items: state.destiny.items });
    if (STAT_KEYS.some((k) => bonus[k])) state.stats = applyChange(state.stats, bonus);
  }

  const ctx = {
    stats: state.stats,
    tags: state.tags,
    items: state.destiny.items,
    traits: state.destiny.traits,
  };

  let endingKey = 'bad';
  let ending = g.endings.bad;
  if (survived) {
    endingKey = pickEndingKey(g, ctx);
    ending = endingKey === 'hidden' ? g.hidden_ending : g.endings[endingKey];
  }

  const achUnlocked = survived && evaluateCondition(g.secret_achievement.condition, ctx);
  if (achUnlocked) rememberAchievement(g.secret_achievement, state.date);

  // 희귀도: 오늘 시대의 가능한 인생들 사이에서의 위치 (야생 모드는 야생 분포와 비교)
  const score = STAT_KEYS.reduce((n, k) => n + state.stats[k], 0);
  if (!state.table) state.table = scoreTable(g, state.destiny.traits, { wild: state.wild });
  const grade = survived ? endingGrade({ table: state.table, score, key: endingKey }) : null;

  const beforeCodex = codexSummary();
  const codex = rememberCodex({
    traits: state.destiny.traits,
    items: state.destiny.items,
    ending: survived ? { key: endingKey, title: ending.title, grade, date: state.date, eraTitle: g.era_title } : null,
  });
  const afterCodex = codexSummary(codex);
  state.newMilestone = afterCodex.milestone && (!beforeCodex.milestone || afterCodex.milestone.pct > beforeCodex.milestone.pct)
    ? afterCodex.milestone
    : null;

  const epitaph = isEN
    ? enEpitaph(survived ? endingKey : 'gameover', `${state.date}:${state.turn}`)
    : epitaphFor({
      stats: state.stats,
      tags: state.tags,
      traits: state.destiny.traits,
      items: state.destiny.items,
      endingKey: survived ? endingKey : 'gameover',
      date: state.date,
    });
  const lifeType = isEN
    ? enLifeType(`${state.date}:${state.path.join('')}`)
    : lifeTypeFor({
      stats: state.stats,
      tags: state.tags,
      traits: state.destiny.traits,
      items: state.destiny.items,
    });
  const epilogue = state.npc?.data && state.npc.action ? npcEpilogueFor(state.npc.action) : null;

  // 오늘의 챌린지 — 10턴을 끝낸 판에서만 달성된다.
  const runInfo = {
    survived,
    stats: state.stats,
    wild: state.wild,
    items: state.destiny.items.length,
    endingKey: survived ? endingKey : 'bad',
    echoes: state.echoes.length,
  };
  state.challengePassed = challengePassed(state.challenge, runInfo);
  if (state.challengePassed) markCleared(localStorage, state.date, state.challenge.id);
  markPlayed();

  // 이번 생에 들고 온 계승 유물은 여기서 소모된다. 고르면 다음 생에 다시 이어진다.
  if (state.inheritedId) {
    clearHeirloom(localStorage);
    state.inheritedId = null;
  }

  const causeArgs = {
    survived,
    endingKey: survived ? endingKey : 'gameover',
    stats: state.stats,
    tags: state.tags,
    turn: state.turn,
    date: state.date,
  };
  const cause = isEN ? enCause(causeArgs) : funnyCause(causeArgs);
  const journey = journeyEmojis(state.turns, { survived, endingKey: survived ? endingKey : 'bad' });

  sfx.end(survived ? endingKey : 'gameover');

  $('#screen-play').hidden = true;
  $('#screen-mid').hidden = true;
  document.body.classList.remove('is-playing', 'is-critical', 'is-beat', 'is-title', 'is-entering');
  document.body.classList.add('is-ended');
  document.documentElement.classList.remove('is-sheet');
  document.querySelectorAll('.sheet').forEach((s) => { s.hidden = true; });
  window.__endTab?.('story');
  state.stage?.clearCritical();
  state.stage?.stopLoop();
  state.dialog?.reset();
  sfx.stopAmbience();
  bgm.stop();
  const end = $('#screen-end');
  end.hidden = false;
  hideToast();

  const label = survived ? ENDING_LABEL[endingKey] : t('ending.gameover');
  const title = survived ? ending.title : t('end.gameoverTitle');
  const desc = survived ? ending.description : g.game_over_reason;
  const tone = survived ? endingKey : 'gameover';

  $('#end-kind').textContent = state.wild ? `${label}${t('end.wildSuffix')}` : label;
  $('#end-kind').className = `eyebrow eyebrow--${tone}`;
  const endStreak = $('#end-streak');
  if (endStreak) {
    const info = state.streak;
    const show = survived && info && info.count;
    endStreak.hidden = !show;
    if (show) {
      const next = nextTier(info.count);
      const line = localStreakLine(info);
      const until = next ? (isEN ? ` · ${next.days - info.count} days to ${streakTitle(next)}` : ` · ${next.title}까지 ${next.days - info.count}일`) : '';
      endStreak.textContent = `${line}${until}`;
    } else {
      endStreak.textContent = '';
    }
  }
  $('#end-title').textContent = title;
  $('#end-desc').textContent = desc;
  $('#end-desc').classList.toggle('is-go', !survived);

  const causeEl = $('#end-cause');
  if (causeEl) {
    causeEl.hidden = !cause;
    causeEl.textContent = cause ? t('end.cause', { cause }) : '';
  }
  const emojiEl = $('#end-emoji');
  if (emojiEl) emojiEl.textContent = journey.text;
  const emojiLegend = $('#end-emoji-legend');
  if (emojiLegend) emojiLegend.textContent = (isEN ? EMOJI_LEGEND.map(([e, txt]) => `${e} ${(EMOJI_LEGEND_EN[txt] || txt)}`) : EMOJI_LEGEND.map(([e, txt]) => `${e} ${txt}`)).join(' · ');

  const gradeEl = $('#end-grade');
  if (grade) {
    gradeEl.hidden = false;
    gradeEl.className = `grade grade--${grade.key}`;
    gradeEl.innerHTML = `<span class="grade__label">${gradeLabel(grade)}</span><span class="grade__pct">${t('end.gradeUpper', { pct: grade.pct })}</span>`
      + (state.table ? `<span class="grade__hint">${t('end.gradeHint', { n: state.table.length.toLocaleString('ko-KR') })}</span>` : '');
  } else {
    gradeEl.hidden = false;
    gradeEl.className = 'grade grade--gameover';
    gradeEl.innerHTML = `<span class="grade__label">${t('end.here')}</span><span class="grade__pct">${t('end.turnCount', { n: state.turn })}</span><span class="grade__hint">${t('end.notFinished')}</span>`;
  }

  // 엔딩 아트 — 타이틀과 같은 시대 키 아트로 시작과 끝을 맞춘다(모바일 4:5 / 데스크톱 16:9).
  const endPoster = posterFor(g);
  const endImg = $('#end-img');
  if (endImg) {
    const wide = window.matchMedia?.('(min-width: 900px)').matches;
    endImg.src = wide ? endPoster.wide : endPoster.tall;
    endImg.alt = g.era_title;
  }
  end.dataset.tone = tone;

  $('#end-stats').innerHTML = STAT_KEYS.map((k) => {
    const v = state.stats[k];
    const filled = Math.round(v / 10);
    return `<div class="stat stat--static" role="img" data-stat="${k}" aria-label="${STAT_LABEL[k]} ${v}">
      <span class="stat__label">${STAT_LABEL[k]}</span>
      <span class="stat__bars" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i class="${i < filled ? 'is-on' : ''}"></i>`).join('')}</span>
      <span class="stat__num">${v}</span>
    </div>`;
  }).join('');

  const heldItems = state.destiny.items.length
    ? `<p class="destiny__label">${t('end.held')}</p><div class="destiny-bar">${state.destiny.traits.map((tr) => `<span class="pill pill--trait" data-rarity="${tr.rarity}">${escapeHtml(traitName(tr))}</span>`).join('')}${state.destiny.items.map((it) => `<span class="pill pill--item">${it.heirloom ? `✨ ${pick('계승', 'heirloom')} · ` : `${kindLabel(it.kind)} · `}${escapeHtml(itemName(it))}</span>`).join('')}</div>`
    : `<div class="destiny-bar">${state.destiny.traits.map((tr) => `<span class="pill pill--trait" data-rarity="${tr.rarity}">${escapeHtml(traitName(tr))}</span>`).join('')}</div>`;
  $('#end-destiny').innerHTML = heldItems;

  const epitaphEl = $('#end-epitaph');
  if (epitaphEl) epitaphEl.textContent = `“${epitaph}”`;
  const typeEl = $('#end-type');
  if (typeEl) {
    typeEl.hidden = false;
    typeEl.innerHTML = `<span class="lifetype__label">${t('end.lifeType')}</span><b>${escapeHtml(lifeType.name)}</b><i>${escapeHtml(lifeType.note)}</i>`;
  }
  const wildEl = $('#end-wild');
  if (wildEl) wildEl.hidden = !state.wild;

  const stampEl = $('#end-secret');
  if (stampEl) {
    const stamp = secretStampFor({ survived, items: state.destiny.items, traits: state.destiny.traits });
    if (stamp) {
      stampEl.hidden = false;
      stampEl.innerHTML = `<span class="secret-stamp__seal" aria-hidden="true">${escapeHtml(stamp.glyph)}</span>`
        + `<span class="secret-stamp__body"><span class="secret-stamp__label">${escapeHtml(t('secret.stampLabel'))}</span>`
        + `<b class="secret-stamp__title">${escapeHtml(t(`secret.stamp.${stamp.id}.title`))}</b>`
        + `<span class="secret-stamp__line">${escapeHtml(t(`secret.stamp.${stamp.id}.line`))}</span></span>`;
      noteSecret(stamp.id);
    } else {
      stampEl.hidden = true;
      stampEl.innerHTML = '';
    }
  }

  const npcEl = $('#end-npc');
  if (npcEl) {
    npcEl.hidden = !epilogue;
    if (epilogue) {
      npcEl.innerHTML = `<span class="npc-epilogue__label">${t('end.epilogue')}</span>${epilogue.map((line) => `<span>${escapeHtml(line)}</span>`).join('')}`;
    }
  }

  const msEl = $('#end-milestone');
  if (msEl) {
    msEl.hidden = !state.newMilestone;
    if (state.newMilestone) {
      msEl.innerHTML = `<span class="milestone-pop__glyph">${state.newMilestone.glyph}</span>` +
        `<span><b>${t('end.milestone', { title: milestoneTitle(state.newMilestone) })}</b><i>${escapeHtml(state.newMilestone.perk)}</i></span>`;
    }
  }

  paintEndCodex(afterCodex);
  state.extras?.map.render(endingKey, survived);
  paintCrossroads();
  paintCollectTargets(afterCodex);


  const achBox = $('#end-ach');
  const ach = g.secret_achievement;
  if (achUnlocked) {
    achBox.className = 'ach ach--on';
    achBox.innerHTML = `<p class="ach__label">${t('end.achUnlocked')}</p><p class="ach__title">${escapeHtml(ach.title)}</p>
      <p class="ach__note">${t('end.achNote')}</p>`;
  } else {
    achBox.className = 'ach';
    achBox.innerHTML = `<p class="ach__label">${t('end.achMissed')} <span>${survived ? pick('미해금', 'not yet') : t('end.achBefore')}</span></p>
      <p class="ach__hint">${t('end.achHint', { hint: ach.hint })}</p>`;
  }

  const chBox = $('#end-challenge');
  if (chBox && state.challenge) {
    chBox.hidden = false;
    chBox.className = `challenge-end${state.challengePassed ? ' is-clear' : ''}`;
    chBox.innerHTML = `<span class="challenge-end__label">${state.challengePassed ? t('end.challengeClear') : t('end.challengeMissed')}</span>`
      + `<b>${escapeHtml(t(state.challenge.key))}</b>`
      + (state.challengePassed ? '<i class="challenge-end__seal">✦</i>' : '');
  }
  const echoBox = $('#end-echo');
  if (echoBox) {
    echoBox.hidden = !state.echoes.length;
    if (state.echoes.length) {
      echoBox.innerHTML = state.echoes.map((e) => `<span class="echo-line">🦋 ${escapeHtml(e.label)}</span>`).join('');
    }
  }

  paintCodexNote(codex);

  const totalScenes = state.game.game_data.events.length;
  const turnLabel = survived ? t('end.turnDone', { n: totalScenes }) : t('end.turnStop', { n: state.turn, total: totalScenes });
  const url = 'tlschs10038.github.io/Game';
  const cardCanvas = $('#card');
  const tierCounts = { great: 0, success: 0, fail: 0 };
  for (const tn of state.turns) if (Object.prototype.hasOwnProperty.call(tierCounts, tn.tier)) tierCounts[tn.tier] += 1;
  let clueTotal = 0;
  for (let i = 1; i <= totalScenes; i++) clueTotal += cluesFor(state.date, i).length;
  const clueFound = (state.foundClues || []).length;
  const cardData = {
    date: state.date,
    kindLabel: label,
    eraTitle: g.era_title,
    endingTitle: title,
    endingDesc: desc,
    endingColor: ENDING_COLOR[tone],
    stats: state.stats,
    achievement: achUnlocked ? ach.title : null,
    url,
    turnLabel,
    path: state.path,
    hook: g.era_hook,
    grade: grade ? { ...grade, label: gradeLabel(grade) } : null,
    traits: state.destiny.traits.map((tr) => ({ ...tr, display: traitName(tr) })),
    items: state.destiny.items.map((it) => ({ ...it, display: itemName(it) })),
    codex: afterCodex,
    wild: state.wild,
    epitaph,
    lifeType,
    npc: epilogue,
    cause,
    emoji: journey.text,
    lang: isEN ? 'en' : 'ko',
    siteName: t('site.name'),
    challenge: state.challengePassed ? { text: t(state.challenge.key), date: state.date } : null,
    echoes: state.echoes.length,
    clues: { found: clueFound, total: clueTotal },
    tiers: tierCounts,
    choices: state.turns.length,
  };
  drawResultCard(cardCanvas, cardData);

  const shareText = buildShareText(g, label, title, achUnlocked ? ach.title : null, grade, {
    epitaph, lifeType, codex: afterCodex, wild: state.wild, emoji: journey.text, cause,
    challenge: state.challengePassed ? t(state.challenge.key) : null, echoes: state.echoes.length,
  });
  state.shareText = shareText;

  $('#btn-download').onclick = async () => {
    sfx.tap();
    const ok = await downloadCard(cardCanvas, `${pick('살아본 적 없는 오늘', 'An-Unlived-Today')}-${state.date}-${endingKey}.png`);
    toast(ok ? t('card.saveOk') : t('card.saveFail'));
  };

  const quickShare = $('#btn-share-quick');
  if (quickShare) {
    quickShare.textContent = t('share.quick');
    const tease = (state.extras?.share.text({
      ending: title,
      grade: state.wild ? `${label}${t('end.wildSuffix')}` : label,
      percent: grade ? `· ${t('end.gradeUpper', { pct: grade.pct })}` : '',
      clueFound,
      clueTotal,
      emoji: journey.text,
    }) || '').replace(/\s·\s(?=·)/g, ' ');
    quickShare.onclick = async () => {
      sfx.tap();
      haptic(18);
      const result = await shareResult({
        text: tease,
        url: state.game.seo_meta.canonical,
        canvas: cardCanvas,
        filename: `${pick('살아본 적 없는 오늘', 'An-Unlived-Today')}-${state.date}.png`,
      });
      if (result === 'copied') toast(t('card.shareOk'));
      if (result === 'failed') toast(t('card.shareFail'));
    };
  }

  $('#btn-share').onclick = async () => {
    sfx.tap();
    const result = await shareResult({
      text: shareText,
      url: state.game.seo_meta.canonical,
      canvas: cardCanvas,
      filename: `${pick('살아본 적 없는 오늘', 'An-Unlived-Today')}-${state.date}.png`,
    });
    if (result === 'copied') toast(t('card.shareOk'));
    if (result === 'failed') toast(t('card.shareFail'));
  };

  $('#btn-copy').onclick = async () => {
    sfx.tap();
    const ok = await copyText(`${shareText}\n${state.game.seo_meta.canonical}`);
    toast(ok ? t('card.copyOk') : t('card.copyFail'));
  };

  const challenge = buildChallengeText(g, grade, afterCodex, journey.text);
  const challengeUrl = `${location.origin}${location.pathname}?date=${state.date}`;
  $('#btn-challenge').onclick = async () => {
    sfx.pick();
    const ok = await copyText(`${challenge}\n${challengeUrl}`);
    toast(ok ? t('card.challengeOk') : t('card.challengeFail'), {
      type: 'trophy', icon: '🔗', title: ok ? t('card.challengeTitle') : t('card.copyFailTitle'),
    });
  };

  $('#btn-retry').onclick = () => {
    sfx.tap();
    end.hidden = true;
    replay({ rerollTraits: false });
  };

  // 엔딩 화면에서도 바로 쾌속 재생을 켜고 다음 판을 시작할 수 있다.
  const fastEnd = $('#btn-fast-end');
  if (fastEnd) {
    fastEnd.hidden = false;
    fastEnd.setAttribute('aria-pressed', String(state.fast));
    setToggleLabel(fastEnd, state.fast ? t('start.fastOn') : t('start.fast'));
    fastEnd.classList.toggle('is-on', state.fast);
    fastEnd.onclick = () => { toggleFast(); fastEnd.classList.toggle('is-on', state.fast); setToggleLabel(fastEnd, state.fast ? t('start.fastOn') : t('start.fast')); };
  }

  const emojiBtn = $('#btn-emoji');
  if (emojiBtn) emojiBtn.onclick = async () => {
    sfx.tap();
    const ok = await copyText(`${journey.text}\n${state.game.seo_meta.canonical}`);
    toast(ok ? t('card.emojiOk') : t('card.emojiFail'));
  };

  renderHeirloomPanel();
  renderCrossGames();

  const rerollEnd = $('#btn-reroll-end');
  if (rerollEnd) rerollEnd.onclick = () => {
    sfx.pick();
    end.hidden = true;
    replay({ rerollTraits: true });
  };

  mountAds(end);
  if (state.newMilestone) {
      setTimeout(() => toast(`${state.newMilestone.glyph} ${milestoneTitle(state.newMilestone)}`, {
      type: 'trophy', icon: '🏆', title: t('card.milestoneTitle'),
    }), 700);
  }
  celebrate(survived && (grade?.key === 'mythic' || grade?.key === 'legendary' || endingKey === 'hidden' || !!state.newMilestone));
  narration.speak(`${label}. ${title}. ${desc}`);
  end.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function replay({ rerollTraits }) {
  const g = state.game.game_data;
  if (rerollTraits) state.destiny.traits = rollTraitPair(state.rng, { wild: state.wild });
  state.turn = 1;
  state.stats = startStatsWithCharm(g);
  state.startStats = { ...state.stats };
  state.tags = {};
  state.path = [];
  state.dead = false;
  state.ending = null;
  state.busy = false;
  state.table = null;
  state.lastRoll = null;
  state.destiny.items = [];
  state.destiny.midApplied = false;
  state.destiny.finalApplied = false;
  state.npc = { data: rollNpcFor(g), turn: 4 + Math.floor(state.rng() * 4), action: null, shown: false };
  state.newMilestone = null;
  state.turns = [];
  state.acts = [];
  state.flags = {};
  state.echoes = [];
  state.riskArmed = { wealth: true, reputation: true };
  state.riskCount = 0;
  state.flags = {};
  state.echoes = [];
  state.challengePassed = false;
  state.choiceTurn = 0;
  state.choiceList = null;
  const ally = startingItem(g, state.destiny.traits);
  if (ally) state.destiny.items.push(ally);
  equipHeirloom();
  $('#screen-start').hidden = true;
  $('#screen-play').hidden = false;
  $('#screen-mid').hidden = true;
  $('#screen-npc').hidden = true;
  document.body.classList.remove('is-ended');
  document.body.classList.add('is-playing');
  ensureStage();
  state.dialog?.setSpeed(state.fast ? 4 : 1);
  buildStatRows();
  buildTicks();
  bgm.start(g.visual_era);
  paintChallengeHud();
  renderTurn(1);
}

/* ------------------------------ 유물 계승 UI ----------------------------- */
/** 엔딩 화면에서 이번 생의 소지품 중 1개를 골라 다음 생으로 넘긴다. */
function renderHeirloomPanel() {
  const box = $('#end-heirloom');
  if (!box) return;
  const items = state.destiny.items || [];
  const saved = readHeirloom(localStorage);
  box.hidden = false;
  if (!items.length) {
    box.innerHTML = `<p class="heirloom__title">${t('heir.title')}</p>
      <p class="heirloom__desc">${t('heir.empty')}</p>`;
    return;
  }
  box.innerHTML = `
    <p class="heirloom__title">${t('heir.title')}</p>
    <p class="heirloom__desc">${t('heir.desc')}</p>
    <div class="heirloom__list">${items.map((it) => `
      <button class="heirloom__pick${it.heirloom ? ' is-heir' : ''}${saved?.id === it.id ? ' is-on' : ''}" type="button" data-item="${escapeHtml(it.id)}">
        <b>${escapeHtml(itemName(it))}</b><i>${kindLabel(it.kind)}${it.heirloom ? ` · ${t('heir.keeping')}` : ''}</i>
      </button>`).join('')}</div>
    <p class="heirloom__status tiny" id="heirloom-status">${saved ? t('heir.picked', { name: escapeHtml(itemName(saved)) }) : t('heir.none')}</p>`;
  box.querySelectorAll('.heirloom__pick').forEach((btn) => {
    btn.addEventListener('click', () => chooseHeirloom(btn.dataset.item));
  });
}

/* ------------------------------ 다른 게임 안내 ----------------------------- */
/* 한 판을 끝낸 자리에서 다른 게임으로 넘어가는 동선.
   /en/ 처럼 <base href="../"> 를 쓰는 페이지가 있어 링크는 루트 사이트 기준
   절대 경로로 적는다. */
const OTHER_GAMES = [
  { href: '/play/spend-100b/', key: 'spend', glyph: '₩', tint: 'warm' },
  { href: '/play/timeguess/', key: 'time', glyph: '◷', tint: 'cool' },
  { href: '/play/signup/', key: 'signup', glyph: '⌨', tint: 'cool' },
  { href: '/Game/', key: 'arcade', glyph: '✦', tint: 'warm' },
];

function renderCrossGames() {
  const box = $('#end-games');
  if (!box) return;
  box.hidden = false;
  box.setAttribute('aria-label', t('cross.aria'));
  box.innerHTML = `
    <p class="cross__kicker">${t('cross.kicker')}</p>
    <h3 class="cross__title">${t('cross.title')}</h3>
    <div class="cross__grid">${OTHER_GAMES.map((g) => `
      <a class="cross__card cross__card--${g.tint}" href="${g.href}">
        <span class="cross__glyph" aria-hidden="true">${g.glyph}</span>
        <b>${escapeHtml(t(`cross.${g.key}.name`))}</b>
        <span>${escapeHtml(t(`cross.${g.key}.desc`))}</span>
      </a>`).join('')}</div>
    <a class="cross__more" href="/">${t('cross.more')}<span aria-hidden="true">→</span></a>`;
}

/** 타이틀· 시대 시트에 '다른 게임' 링크를 붙인다(마크업은 번역 대상이 아니게 JS로). */
function mountGameLinks() {
  const nav = document.querySelector('.title__nav');
  if (nav && !nav.querySelector('[data-games-link]')) {
    const a = document.createElement('a');
    a.href = '/';
    a.dataset.gamesLink = '1';
    a.textContent = t('nav.games');
    nav.insertBefore(a, nav.querySelector('.lang') || null);
  }
  const sheet = document.querySelector('.sheet__links');
  if (sheet && !sheet.querySelector('[data-games-link]')) {
    const a = document.createElement('a');
    a.href = '/';
    a.dataset.gamesLink = '1';
    a.textContent = t('nav.games');
    sheet.appendChild(a);
  }
}

function chooseHeirloom(id) {
  const item = (state.destiny.items || []).find((it) => it.id === id);
  if (!item) return;
  const ok = writeHeirloom(localStorage, item, state.date);
  const box = $('#end-heirloom');
  box?.querySelectorAll('.heirloom__pick').forEach((b) => b.classList.toggle('is-on', b.dataset.item === id));
  const status = $('#heirloom-status');
  if (status) status.textContent = ok
    ? t('heir.next', { name: itemName(item) })
    : t('heir.saveFail');
  if (ok) {
    sfx.gain();
    toast(t('heir.toast', { name: itemName(item) }));
  }
}

function buildShareText(g, label, title, ach, grade, extra = {}) {
  const stats = STAT_KEYS.map((k) => `${STAT_LABEL[k]} ${state.stats[k]}`).join(' · ');
  const traits = state.destiny.traits.map((tr) => traitName(tr)).join(' · ');
  const items = state.destiny.items.map((it) => itemName(it)).join(' · ');
  if (isEN) {
    return [
      `${extra.wild ? '[Wild] ' : ''}${g.era_title}`,
      `${label} — ${title}${grade ? ` (${gradeLabel(grade)} · top ${grade.pct}%)` : ''}`,
      extra.epitaph ? `“${extra.epitaph}”` : null,
      extra.lifeType ? `Life type: ${extra.lifeType.name}` : null,
      stats,
      `Fate: ${traits}`,
      items ? `Held: ${items}` : null,
      extra.cause ? `Cause — ${extra.cause}` : null,
      extra.emoji ? `Path of this life ${extra.emoji}` : null,
      ach ? `Hidden achievement: ${ach}` : null,
      extra.challenge ? `Challenge cleared: ${extra.challenge}` : null,
      extra.echoes ? `Butterfly echoes: ${extra.echoes}` : null,
      extra.codex ? `Codex ${extra.codex.pct}%` : null,
      grade ? `I got [${gradeLabel(grade)} · top ${grade.pct}%]! How far can you go?` : null,
      '#AnUnlivedToday #10turnlife',
    ].filter(Boolean).join('\n');
  }
  return [
    `${extra.wild ? '[야생] ' : ''}${g.era_title}`,
    `${label} — ${title}${grade ? ` (${grade.label} · 상위 ${grade.pct}%)` : ''}`,
    extra.epitaph ? `“${extra.epitaph}”` : null,
    extra.lifeType ? `인생 유형: ${extra.lifeType.name}` : null,
    stats,
    `운명: ${traits}`,
    items ? `쥔 것: ${items}` : null,
    extra.cause ? `사인 — ${extra.cause}` : null,
    extra.emoji ? `이번 생의 궤적 ${extra.emoji}` : null,
    ach ? `히든 업적: ${ach}` : null,
    extra.challenge ? `오늘의 챌린지 클리어: ${extra.challenge}` : null,
    extra.echoes ? `나비효과 복선 ${extra.echoes}개 회수` : null,
    extra.codex ? `도감 ${extra.codex.pct}%${extra.codex.title ? ` · ${extra.codex.title}` : ''}` : null,
    grade ? `나는 [${grade.label} · 상위 ${grade.pct}%]! 너는 어디까지 가나 해봐` : null,
    '#살아본적없는오늘 #10턴인생',
  ].filter(Boolean).join('\n');
}

/** 친구에게 보내는 도전장 한 줄 — 같은 날짜 링크와 함께 쓴다. */
function buildChallengeText(g, grade, codex, emoji = '') {
  if (isEN) {
    const bit = grade ? `${gradeLabel(grade)} · top ${grade.pct}%` : 'life cut short';
    return `An Unlived Today [${g.era_title}] — I got [${bit}]! ${emoji} How far can you go?`;
  }
  const bit = grade ? `${grade.label} · 상위 ${grade.pct}%` : '중도 탈락';
  const codexBit = codex?.title ? ` (도감 ${codex.pct}% · ${codex.title})` : '';
  return `살아본 적 없는 오늘 [${g.era_title}] — 나는 [${bit}]${codexBit}! ${emoji} 너는 어디까지 가나 해봐`;
}

/* ----------------------------- 엔딩 도감 표시 ---------------------------- */
function paintEndCodex(s) {
  const badge = $('#end-codex-title');
  if (badge) {
    badge.hidden = !s.title;
    badge.textContent = s.title ? `${s.milestone.glyph} ${s.title}` : '';
    badge.dataset.level = String(s.milestone?.pct || 0);
  }
  const pct = $('#end-codex-pct');
  if (pct) pct.textContent = `${s.pct}%`;
  const bar = $('#end-codex-bar');
  if (bar) {
    bar.style.width = `${s.pct}%`;
    bar.parentElement?.classList.toggle('is-gold', s.pct >= 70);
  }
  const note = $('#end-codex-note');
  if (note) {
    note.textContent = t('codex.counts', {
      traits: s.traits, traitsTotal: s.traitsTotal,
      items: s.items, itemsTotal: s.itemsTotal,
      kinds: s.endingKinds, kindsTotal: s.endingKindsTotal,
    }) + (s.next ? (isEN ? ` · ${s.next.pct - s.pct}%p to “${milestoneTitle(s.next)}”` : ` · 다음 「${s.next.title}」까지 ${s.next.pct - s.pct}%p`) : (isEN ? ' · all collected' : ' · 모두 모음'));
  }
}

/** 신화·전설·히든·새 칭호에만 쓰는 가벼운 축하 연출. 동작 줄이기 설정은 따라간다. */
function celebrate(strong) {
  const box = $('#particles');
  if (!box) return;
  box.innerHTML = '';
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  const n = strong ? 26 : 12;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.className = 'particle';
    s.style.left = `${Math.round(Math.random() * 100)}%`;
    s.style.animationDelay = `${(Math.random() * 1.4).toFixed(2)}s`;
    s.style.animationDuration = `${(2.4 + Math.random() * 2).toFixed(2)}s`;
    s.style.setProperty('--drift', `${Math.round((Math.random() - 0.5) * 140)}px`);
    box.appendChild(s);
  }
  const gradeEl = $('#end-grade');
  if (strong && gradeEl) {
    gradeEl.classList.add('is-glow');
    setTimeout(() => gradeEl.classList.remove('is-glow'), 3200);
  }
  setTimeout(() => { box.innerHTML = ''; }, 5200);
}

/* -------------------------------- 나레이션 ------------------------------- */
function wireNarration() {
  const btn = $('#btn-narr');
  if (!btn) return;
  const paint = () => {
    const on = narration.enabled;
    btn.setAttribute('aria-pressed', String(on));
    setToggleLabel(btn, on ? t('narr.on') : (narration.supported ? t('narr.off') : t('narr.no')));
    btn.classList.toggle('is-off', !on);
  };
  paint();
  btn.addEventListener('click', () => {
    if (!narration.supported) {
      toast(t('narr.unsupported'));
      return;
    }
    const on = narration.toggle();
    paint();
    if (on) {
      narration.speak(t('narr.welcome'));
      toast(t('narr.onToast'));
    } else {
      toast(t('narr.offToast'));
    }
  });
}

/* --------------------------------- 햅틱 --------------------------------- */
const HAPTIC_KEY = 'sb.haptic';
function haptic(ms = 12) {
  try {
    if (localStorage.getItem(HAPTIC_KEY) === 'off') return;
    navigator.vibrate?.(ms);
  } catch { /* 미지원 기기 — 조용히 무시 */ }
}
function readHaptic() {
  try { return localStorage.getItem(HAPTIC_KEY) !== 'off'; } catch { return true; }
}
function paintHaptic() {
  const btn = $('#btn-haptic');
  if (!btn) return;
  const on = readHaptic();
  btn.setAttribute('aria-pressed', String(on));
  setToggleLabel(btn, on ? t('haptic.on') : t('haptic.off'));
}
function wireHaptic() {
  const btn = $('#btn-haptic');
  if (!btn) return;
  paintHaptic();
  btn.onclick = () => {
    const next = !readHaptic();
    try { localStorage.setItem(HAPTIC_KEY, next ? 'on' : 'off'); } catch { /* noop */ }
    paintHaptic();
    if (next) haptic(18);
  };
}

/* ------------------------------- 업적 저장 ------------------------------- */
function readAchievements() {
  try { return JSON.parse(localStorage.getItem(ACH_KEY) || '{}') || {}; } catch { return {}; }
}

function rememberAchievement(ach, date) {
  const all = readAchievements();
  if (!all[ach.id]) {
    all[ach.id] = { title: ach.title, date, at: new Date().toISOString() };
    try { localStorage.setItem(ACH_KEY, JSON.stringify(all)); } catch { /* noop */ }
  }
}

function countAchievements() {
  return Object.keys(readAchievements()).length;
}

/* ------------------------------ 모드 · 부적 ------------------------------ */
function readMode() {
  try { return localStorage.getItem(MODE_KEY) === 'wild'; } catch { return false; }
}

function writeMode(wild) {
  try { localStorage.setItem(MODE_KEY, wild ? 'wild' : 'normal'); } catch { /* noop */ }
}

/** 한국 시간 기준 오늘 날짜(YYYY-MM-DD). */
function kstDate() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    const d = new Date(Date.now() + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }
}

/**
 * 같은 origin 의 데일리 아케이드에서 한 판을 끝냈는지.
 *  1) da.daily.cleared  (새 아케이드가 남기는 날짜 키)
 *  2) da.daily.<게임>.<오늘>  (지금 아케이드가 이미 남기는 기록 — 그대로 호환)
 */
function arcadeClearedToday() {
  const today = kstDate();
  try {
    const raw = localStorage.getItem(ARCADE_KEY);
    if (raw) {
      let value = raw;
      try { value = JSON.parse(raw); } catch { /* 문자열 그대로 */ }
      const text = typeof value === 'object' && value ? String(value.date || value.at || '') : String(value);
      if (text.includes(today)) return true;
    }
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i) || '';
      if (key.startsWith('da.daily.') && key.endsWith(today)) return true;
    }
  } catch { /* 저장소를 못 읽어도 게임은 돈다 */ }
  return false;
}

function paintMode() {
  const normal = $('#btn-mode-normal');
  const wild = $('#btn-mode-wild');
  if (!normal || !wild) return;
  normal.classList.toggle('is-on', !state.wild);
  wild.classList.toggle('is-on', state.wild);
  normal.setAttribute('aria-pressed', String(!state.wild));
  wild.setAttribute('aria-pressed', String(state.wild));
  document.body.classList.toggle('is-wild', state.wild);
  const setMode = (on) => {
    if (state.wild === on) return;
    state.wild = on;
    writeMode(on);
    paintMode();
    state.destiny.traits = rollTraitPair(state.rng, { wild: state.wild });
    renderTraits(true);
    if (on) toast(t('wild.on'));
    else toast(t('wild.off'));
  };
  normal.onclick = () => { sfx.tap(); setMode(false); };
  wild.onclick = () => { sfx.tap(); setMode(true); };
}

function paintArcadeNote() {
  const el = $('#arcade-note');
  if (!el) return;
  el.hidden = !state.arcade;
  if (state.arcade) {
    el.innerHTML = `<span class="charm__badge">${t('start.arcadeCharm')}</span> ${t('start.arcadeNote', { n: ARCADE_CHARM })}`;
  }
}

/** 연속 플레이 — 같은 origin 의 아케이드와 기록을 공유한다. 3일부터 시작 운 부적이 붙는다. */
function paintStreakNote() {
  const el = $('#streak-note');
  if (!el) return;
  const info = state.streak || readStreak(localStorage, kstDate());
  if (!info.count) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  const next = nextTier(info.count);
  const nextTitle = isEN && next ? (STREAK_EN[next.title] || next.title) : (next?.title || '');
  const line = info.todayMarked
    ? t('streak.today')
    : t('streak.tomorrow', {
      n: info.count + 1,
      title: next && next.days === info.count + 1 ? ` · ${nextTitle}` : '',
    });
  const bonus = info.bonus ? t('streak.bonus', { n: info.bonus }) : '';
  el.innerHTML = `<span class="streak-note__badge">${localStreakLine(info)}</span> ${escapeHtml(line)}${escapeHtml(bonus)}`;
}

/** 지난 생에서 넘긴 유물. 다음 판 1턴부터 소지품으로 들고 시작한다. */
function paintHeirloomNote() {
  const el = $('#heirloom-note');
  if (!el) return;
  const item = readHeirloom(localStorage);
  el.hidden = !item;
  if (!item) { el.innerHTML = ''; return; }
  const badge = isEN ? `✨ Heirloom: ${itemName(item)}` : heirloomBadge(item);
  el.innerHTML = `<span class="heirloom__badge">${escapeHtml(badge)}</span>`
    + `<span class="heirloom__sub">${t('heir.sub', { kind: kindLabel(item.kind) })}</span>`;
}

/* -------------------------------- 도감 저장 ------------------------------- */
function readCodex() {
  return readCodexStore(localStorage);
}

function writeCodex(codex) {
  return writeCodexStore(localStorage, normalizeCodex(codex));
}

function rememberCodex({ traits = [], items = [], ending = null }) {
  const codex = readCodex();
  const at = new Date().toISOString();
  for (const t of traits) {
    if (!codex.traits[t.id]) codex.traits[t.id] = { name: t.name, rarity: t.rarity, date: state.date, at };
  }
  for (const it of items) {
    if (!codex.items[it.id]) codex.items[it.id] = { name: it.name, kind: it.kind, date: state.date, at };
  }
  if (ending) {
    const key = `${state.date}:${ending.key}`;
    codex.endings[key] = {
      title: ending.title,
      grade: ending.grade?.label || '',
      pct: ending.grade?.pct ?? null,
      date: state.date,
      eraTitle: ending.eraTitle,
      wild: !!state.wild,
      at,
    };
  }
  writeCodex(codex);
  return codex;
}

/** 시작 화면·도감 헤더·엔딩이 함께 쓰는 수집률 요약. */
function codexSummary(codex = readCodex()) {
  const c = codexCounts(codex);
  const milestone = milestoneFor(c.pct);
  const next = nextMilestone(c.pct);
  return { ...c, milestone, next, title: milestone?.title || null };
}

function paintCodexNote(codex = readCodex()) {
  const c = codexCounts(codex);
  const text = t('start.codexNote', {
    traits: c.traits, traitsTotal: c.traitsTotal,
    items: c.items, itemsTotal: c.itemsTotal,
    kinds: c.endingKinds, kindsTotal: c.endingKindsTotal,
  });
  const a = $('#codex-note');
  if (a) a.textContent = text;
}

function paintCodexProgress(codex = readCodex()) {
  const s = codexSummary(codex);
  const badge = $('#codex-title-badge');
  if (badge) {
    badge.hidden = !s.title;
    badge.textContent = s.title ? `${s.milestone.glyph} ${s.title}` : '';
    badge.dataset.level = String(s.milestone?.pct || 0);
  }
  const pct = $('#codex-pct');
  if (pct) pct.textContent = `${s.pct}%`;
  const topBadge = $('#codex-badge');
  if (topBadge) topBadge.textContent = `${s.pct}%`;
  const bar = $('#codex-bar');
  if (bar) bar.style.width = `${s.pct}%`;
  const wrap = $('#codex-bar-wrap');
  if (wrap) {
    wrap.setAttribute('aria-valuenow', String(s.pct));
    wrap.classList.toggle('is-gold', s.pct >= 70);
  }
  const note = $('#codex-progress-note');
  if (note) {
    note.textContent = s.next
      ? t('codex.next', { title: milestoneTitle(s.next), left: s.next.pct - s.pct, got: s.got, total: s.total })
      : t('codex.all', { got: s.got, total: s.total });
  }
  return s;
}

/* ----------------------- v8: 갈림길 · 수집 힌트 ----------------------- */
function displayNames() {
  return {
    item: (id) => { const it = itemById(id); return it ? itemName(it) : id; },
    trait: (id) => { const tr = traitById(id); return tr ? traitName(tr) : id; },
  };
}

/** 잠금 선택지의 짧은 조건 이름 — 소지품·특성 이름까지 화면 언어로 바꾼다. */
function needLabelOf(choice) {
  const cond = choice?.requires;
  if (!cond) return '';
  const names = [
    ...(cond.items_all || []).map((id) => { const it = itemById(id); return it ? itemName(it) : id; }),
    ...(cond.traits_any || []).map((id) => { const tr = traitById(id); return tr ? traitName(tr) : id; }),
  ];
  if (names.length) return names.join(pick(' 또는 ', ' or '));
  return Object.entries(cond.min_stats || {}).map(([k, v]) => `${STAT_LABEL[k] || k} ${v}`).join(' · ')
    || translateLabel(requirementLabel(cond));
}

/** 잠금 엔딩의 조건을 이 시대 데이터에서 사람말로. */
function endingConditionText(kind, gd) {
  if (!gd) return pick('한 판을 끝까지 넘겨 보세요', 'Finish a run to see this');
  if (kind === 'hidden' && !gd.hidden_ending) return pick('이 시대에는 히든 엔딩이 없습니다', 'No hidden ending in this era');
  const e = kind === 'hidden' ? gd.hidden_ending : gd.endings?.[kind];
  if (!e) return pick('이 시대에는 없는 엔딩', 'Not in this era');
  const bits = conditionBits(e.condition, { lang: isEN ? 'en' : 'ko', names: displayNames() });
  if (!bits.length) return pick('어떤 결말이든 가능합니다', 'Anything can happen here');
  return pick(`특별 조건 — ${bits.join(' · ')}`, `Needs ${bits.join(' · ')}`);
}

function collectListHtml(targets) {
  if (!targets) return '';
  const rows = targets.endings.map((e) => `<li class="collect__row">
      <span class="collect__kind">${endingKindEn(e.kind)}</span>
      <b>${escapeHtml(e.title)}</b>
      ${e.bits.length ? `<i>${escapeHtml(t('end.collectCond', { bits: e.bits.join(' · ') }))}</i>` : ''}
    </li>`);
  for (const d of targets.doors) {
    rows.push(`<li class="collect__row collect__row--door">
      <span class="collect__kind">🔒</span>
      <b>${escapeHtml(t('end.collectDoor', { n: d.turn, need: d.need }))}</b>
    </li>`);
  }
  return rows.length ? `<ul class="collect__list">${rows.join('')}</ul>` : '';
}

/** 엔딩 아래 — 이번 생의 갈림길 2~3개. 결과는 쓰지 않는다. */
function paintCrossroads() {
  const box = $('#end-cross');
  if (!box) return;
  const gd = state.game?.game_data;
  const rows = gd
    ? crossroadsFor(gd, { turns: state.turns }, { lang: isEN ? 'en' : 'ko', needOf: needLabelOf })
    : [];
  if (!rows.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = `<p class="crossroads__label">${t('end.crossLabel')}</p>`
    + rows.map((r) => `<div class="crossroads__card">
        <span class="crossroads__turn">${t('end.turnCount', { n: r.turn })}</span>
        <p class="crossroads__chosen">${escapeHtml(t('end.crossChosen', { label: r.chosen.label }))}</p>
        <p class="crossroads__other">${escapeHtml(r.other.locked
          ? t('end.crossOtherLocked', { label: r.other.label, need: r.other.need })
          : t('end.crossOther', { label: r.other.label }))}</p>
        <p class="crossroads__hint">${escapeHtml(r.hint)}</p>
      </div>`).join('')
    + `<p class="crossroads__note">${t('end.crossNote')}</p>`;
}

/** 두 번째 생부터 — 아직 못 본 엔딩과 이 시대의 자물쇠를 짧게 짚어 준다. */
function paintCollectTargets(codex) {
  const box = $('#end-collect');
  if (!box) return;
  const gd = state.game?.game_data;
  if (!gd || readRuns() < 2) { box.hidden = true; box.innerHTML = ''; return; }
  const targets = collectionTargets(gd, endingKinds(codex), {
    lang: isEN ? 'en' : 'ko', needOf: needLabelOf, names: displayNames(),
  });
  const list = collectListHtml(targets);
  box.hidden = !list;
  box.innerHTML = list ? `<p class="collect__label">${t('end.collectLabel')}</p>${list}
    <p class="collect__note">${t('end.collectFoot')}</p>` : '';
}

/* --------------------------------- 도감 UI -------------------------------- */
function wireCodex() {
  const modal = $('#codex');
  if (!modal) return;
  const open = () => {
    sfx.tap();
    renderCodex();
    modal.hidden = false;
    document.body.classList.add('is-modal');
    $('#btn-codex-close')?.focus({ preventScroll: true });
  };
  const close = () => {
    modal.hidden = true;
    document.body.classList.remove('is-modal');
  };
  for (const id of ['#btn-codex', '#btn-codex-end']) {
    const el = $(id);
    if (el) el.onclick = open;
  }
  $('#btn-codex-close')?.addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) close();
  });
  const body = $('#codex-body');
  const toggleHint = (cell) => {
    const more = cell?.querySelector('.codex__hint-more');
    if (!more) return;
    const open = more.hidden;
    more.hidden = !open;
    cell.classList.toggle('is-open', open);
    cell.setAttribute('aria-expanded', String(open));
  };
  body?.addEventListener('click', (e) => {
    const cell = e.target.closest('.codex__cell.is-locked');
    if (cell) toggleHint(cell);
  });
  body?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const cell = e.target.closest('.codex__cell.is-locked');
    if (!cell) return;
    e.preventDefault();
    toggleHint(cell);
  });
}

function renderCodex() {
  const codex = readCodex();
  const s = codexSummary(codex);
  const kinds = endingKinds(codex);
  const gd = state.game?.game_data;

  const traitGrid = TRAITS.map((tr) => {
    const got = codex.traits[tr.id];
    const r = traitRarity(tr);
    if (got) {
      return `<li class="codex__cell is-got" data-rarity="${tr.rarity}">
        <span class="codex__badge">${t(`rarity.${r.key}`)}</span>
        <span class="codex__name">${escapeHtml(traitName(tr))}</span>
        <span class="codex__sub">${escapeHtml(traitDesc(tr))}</span>
      </li>`;
    }
    return `<li class="codex__cell is-locked" data-rarity="${tr.rarity}" tabindex="0" role="button" aria-expanded="false">
      <span class="codex__badge">${t(`rarity.${r.key}`)}</span>
      <span class="codex__name">${t('codex.locked')}</span>
      <span class="codex__sub">${escapeHtml(isEN ? hintFor('trait') : traitHint(tr, { wild: state.wild }))}</span>
      <span class="codex__hint-more" hidden>${escapeHtml(effectText(tr))}</span>
    </li>`;
  }).join('');

  const itemGrid = Object.entries(itemsByEra()).map(([era, items]) => {
    const cells = items.map((it) => {
      const got = codex.items[it.id];
      if (got) {
        return `<li class="codex__cell is-got">
          <span class="codex__badge">${kindLabel(it.kind)}</span>
          <span class="codex__name">${escapeHtml(itemName(it))}</span>
          <span class="codex__sub">${escapeHtml(itemDesc(it))}</span>
        </li>`;
      }
      return `<li class="codex__cell is-locked" tabindex="0" role="button" aria-expanded="false">
        <span class="codex__badge">${kindLabel(it.kind)}</span>
        <span class="codex__name">${t('codex.locked')}</span>
        <span class="codex__sub">${escapeHtml(isEN ? hintFor('item') : itemHint(it, era))}</span>
        <span class="codex__hint-more" hidden>${escapeHtml(t('codex.tags', { tags: (it.tags || []).join(' · '), roll: it.roll || 0 }))}</span>
      </li>`;
    }).join('');
    return `<p class="codex__group">${isEN ? eraLabelEn(era) : (ERA_LABEL[era] || era)}</p><ul class="codex__grid">${cells}</ul>`;
  }).join('');

  const endingRows = ENDING_KINDS.map((kind) => {
    const found = Object.entries(codex.endings)
      .filter(([key]) => endingKindOf(key) === kind)
      .sort((a, b) => String(b[1].at).localeCompare(String(a[1].at)));
    const unlocked = kinds.has(kind);
    const titles = found.slice(0, 2).map(([, e]) => escapeHtml(e.title)).join(' · ');
    return `<li class="codex__endingRow ${unlocked ? 'is-got' : 'is-locked'}">
      <span class="codex__badge">${isEN ? endingKindEn(kind) : ENDING_KIND_LABEL[kind]}</span>
      <b>${unlocked ? titles : t('codex.locked')}</b>
      <span class="codex__sub">${escapeHtml(endingConditionText(kind, gd))}</span>
      ${found.length > 2 ? `<span class="codex__sub">${t('codex.other', { n: found.length - 2 })}</span>` : ''}
    </li>`;
  }).join('');

  const ladder = MILESTONES.map((m) => {
    const on = s.pct >= m.pct;
    return `<span class="ladder__step ${on ? 'is-on' : ''}" data-pct="${m.pct}">
      <b>${m.glyph}</b><i>${m.pct}%</i><em>${milestoneTitle(m)}</em></span>`;
  }).join('');

  $('#codex-body').innerHTML = `
    <div class="codex__prog">
      <div class="codexprog__head">
        <span class="codexprog__title" ${s.title ? '' : 'hidden'}>${s.title ? `${s.milestone.glyph} ${escapeHtml(milestoneTitle(s.milestone))}` : ''}</span>
        <span class="codexprog__label">${t('codex.rate')}</span>
        <span class="codexprog__pct">${s.pct}%</span>
      </div>
      <div class="bar ${s.pct >= 70 ? 'is-gold' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.pct}"><i style="width:${s.pct}%"></i></div>
      <p class="tiny">${s.next ? t('codex.next', { title: milestoneTitle(s.next), left: s.next.pct - s.pct, got: s.got, total: s.total }) : t('codex.all', { got: s.got, total: s.total })}</p>
      <div class="ladder">${ladder}</div>
    </div>
    ${(() => {
      const targets = gd ? collectionTargets(gd, kinds, { lang: isEN ? 'en' : 'ko', needOf: needLabelOf, names: displayNames() }) : null;
      const list = collectListHtml(targets);
      return list ? `<div class="collect collect--codex">
        <p class="collect__label">${t('codex.targets')}</p>${list}
        <p class="collect__note">${t('codex.targetsFoot')}</p>
      </div>` : '';
    })()}
    <div class="codex__totals">
      <span><b>${s.traits}</b><i>/${s.traitsTotal}</i> ${t('codex.traits')}</span>
      <span><b>${s.items}</b><i>/${s.itemsTotal}</i> ${t('codex.items')}</span>
      <span><b>${s.endingKinds}</b><i>/${s.endingKindsTotal}</i> ${pick('엔딩 종류', 'endings')}</span>
    </div>
    <p class="codex__title">${t('codex.traits')}</p>
    <ul class="codex__grid">${traitGrid}</ul>
    <p class="codex__title">${t('codex.items')}</p>
    ${itemGrid}
    <p class="codex__title">${t('codex.endings')}</p>
    <ul class="codex__endings">${endingRows}</ul>
    ${state.extras?.sets.html(codex) || ''}
    <p class="codex__foot">${t('codex.foot')}</p>
  `;
}

function itemsByEra() {
  return ITEM_PACKS;
}

/** 스위치 라벨만 바꾼다 — textContent 로 갈아끼우면 트랙 요소가 사라진다. */
function setToggleLabel(btn, text) {
  const label = btn.querySelector('span:not(.switch__track):not(.switch__knob)');
  if (label) label.textContent = text;
  else btn.textContent = text;
}

/* --------------------------------- 소리 --------------------------------- */
function wireSound() {
  const btn = $('#btn-sound');
  if (!btn) return;
  const paint = () => {
    btn.setAttribute('aria-pressed', String(sfx.enabled));
    setToggleLabel(btn, sfx.enabled ? t('sound.on') : t('sound.off'));
  };
  paint();
  btn.addEventListener('click', () => {
    sfx.toggle();
    bgm.sync();
    paint();
    paintBgm();
    if (sfx.enabled) sfx.tap();
  });
  wireBgm();
}

/** 배경 음악 — 효과음과 별개로 켜고 끄고, 볼륨을 기억한다. */
function wireBgm() {
  const btn = $('#btn-bgm');
  const range = $('#bgm-vol');
  if (range) {
    range.value = String(Math.round(bgm.volume * 100));
    range.addEventListener('input', () => {
      bgm.setVolume(Number(range.value) / 100);
      paintBgm();
    });
  }
  if (!btn) return;
  btn.addEventListener('click', () => {
    sfx.unlock();
    if (bgm.volume > 0 && bgm.playing) {
      bgm.setVolume(0);
      if (range) range.value = '0';
    } else {
      bgm.setVolume(0.55);
      if (range) range.value = '55';
      bgm.start(state.game?.game_data?.visual_era || 'default');
    }
    paintBgm();
    sfx.tap();
  });
}

function paintBgm() {
  const btn = $('#btn-bgm');
  if (btn) {
    const on = bgm.volume > 0;
    btn.setAttribute('aria-pressed', String(on));
    setToggleLabel(btn, on ? t('bgm.on') : t('bgm.off'));
  }
  const label = $('#bgm-vol-label');
  if (label) label.textContent = `${t('bgm.volume')} ${Math.round(bgm.volume * 100)}`;
}

/* ------------------------------ 무대 크롬 ------------------------------ */
function wireStageChrome() {
  $('#btn-exit')?.addEventListener('click', () => {
    if (window.confirm(t('play.exitConfirm'))) returnToStart();
  });
  // 비주얼 노벨처럼 무대를 눌러도 대사가 넘어간다(선택지·주사위 위에서는 제외).
  $('#stage-scene')?.addEventListener('click', (e) => {
    if (e.target.closest('#btn-exit')) return;
    // 무대를 드래그해 둘러본 직후의 클릭은 대사 넘김으로 치지 않는다.
    if (state.stage?.consumedDrag?.()) return;
    if ($('#choices')?.classList.contains('is-open')) return;
    state.dialog?.tap();
  });
  document.addEventListener('keydown', (e) => {
    if ($('#screen-play')?.hidden) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const box = $('#choices');
    const open = box?.classList.contains('is-open');

    // 1/2/3 — 열린 선택지 고르기
    if (/^[1-9]$/.test(e.key)) {
      if (!open) return;
      const options = [...box.querySelectorAll('.choice:not([disabled])')];
      const pick = options[Number(e.key) - 1];
      if (pick) { e.preventDefault(); pick.click(); }
      return;
    }
    // Space / Enter — 대사 넘기기
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (e.target.closest('button, a, input, textarea, [role="button"]')) return;
    if (open) return;
    e.preventDefault();
    state.dialog?.tap();
  });
}

function returnToStart() {
  state.dialog?.reset();
  state.stage?.clearCritical();
  state.stage?.stopLoop();
  sfx.stopAmbience();
  bgm.stop();
  state.busy = false;
  document.body.classList.remove('is-playing', 'is-critical', 'is-beat', 'is-ended');
  $('#screen-play').hidden = true;
  $('#screen-start').hidden = false;
  document.body.classList.add('is-title');
  document.body.classList.remove('is-ended');
  state.title3d?.setPaused(false);
}

/* ----------------------- v12: 3D 무대 · 숨은 연출 ----------------------- */

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

/** 지금 시각의 하루 구간 — 타이틀 무대의 빛. */
function phaseOfHour(h = new Date().getHours()) {
  if (h < 5 || h >= 22) return 'night';
  if (h < 9) return 'dawn';
  if (h < 12) return 'morning';
  if (h < 17) return 'noon';
  return 'dusk';
}

/** 타이틀 화면의 3D 배경 — 오늘 시대의 키 아트를 디오라마로 세운다. */
async function ensureTitle3D(g, poster) {
  const surface = $('#screen-start');
  const host = document.getElementById('title-3d');
  if (!surface || !host || state.title3d || state.title3dOff) return;
  // QA·빠른 재생 모드(is-quiet)에서는 3D 를 세우지 않는다 — 정지 그림 그대로.
  if (document.body.classList.contains('is-quiet')) { state.title3dOff = true; return; }
  const dio = await createStage3D({
    host,
    surface,
    mode: 'title',
    reduce: reducedMotion(),
    onSecret: () => triggerSkySecret('title'),
    onLook: () => hideTitleHint(),
  });
  if (!dio) { state.title3dOff = true; return; }
  state.title3d = dio;
  window.__title3d = dio;
  surface.classList.add('is-3d');
  dio.setEra(g.visual_era, stageBgFor(g));
  const wide = window.matchMedia?.('(min-width: 768px)').matches;
  dio.setArt(wide ? poster.wide : poster.tall);
  dio.setPhase(phaseOfHour());
  dio.setWeather(weatherFor(g.visual_era, `${g.era_title} ${g.era_hook || ''}`, monthOf(state.date)));
  showTitleHint();
}

/** 로비의 2.5D 무대를 정리한다. 다시 로비로 오면 ensureTitle3D 가 새로 세운다. */
function dropTitle3D() {
  if (!state.title3d) return;
  try { state.title3d.dispose?.(); } catch { /* noop */ }
  state.title3d = null;
  window.__title3d = null;
  $('#screen-start')?.classList.remove('is-3d');
}

function showTitleHint() {
  const el = $('#title-look');
  if (!el) return;
  el.hidden = false;
  clearTimeout(state._titleHintOn);
  clearTimeout(state._titleHintOff);
  state._titleHintOn = setTimeout(() => el.classList.add('is-on'), 1500);
  state._titleHintOff = setTimeout(() => hideTitleHint(), 16000);
}

function hideTitleHint() {
  const el = $('#title-look');
  if (!el) return;
  clearTimeout(state._titleHintOn);
  clearTimeout(state._titleHintOff);
  el.classList.remove('is-on');
}

/**
 * 숨은 연출 ① — 3D 배경(하늘·등불)을 2.6초 안에 다섯 번 톡.
 * 조명이 금빛·오로라로 물들고 신비로운 화음이 울린다. 한 판에 한 번 운 +1.
 */
function triggerSkySecret(where = 'play') {
  const now = performance.now();
  if (now - (state._skyAt || 0) < 2200) return;
  state._skyAt = now;
  // 3D 가 없어도(2D 폴백) 연출은 그대로 — 무대가 금빛으로 물든다.
  const target = where === 'title' ? state.title3d : state.stage;
  target?.secretAura?.(true);
  state.secretAuraOn = true;
  sfx.secretChime?.();
  clearTimeout(state._auraTimer);
  state._auraTimer = setTimeout(() => {
    target?.secretAura?.(false);
    state.secretAuraOn = false;
  }, 5400);
  noteSecret('sky');

  if (where === 'title' || !state.stats) {
    toast(t('secret.skyLine'), { type: 'trophy', icon: '✦', title: t('secret.skyTitle') });
    return;
  }
  if (!state.secretLuckGiven) {
    state.secretLuckGiven = true;
    const prev = { ...state.stats };
    state.stats = applyChange(state.stats, { luck: SKY_SECRET_LUCK });
    renderStats(prev);
    state.stage?.pulse('gain');
    toast(t('secret.skyLine'), { type: 'trophy', icon: '✦', title: t('secret.skyTitle') });
  } else {
    toast(t('secret.skySeen'), { type: 'trophy', icon: '✦', title: t('secret.skyTitle') });
  }
}

/** 숨은 연출 ② — '어느 평행세계의 쪽지'. */
function openSecretNote() {
  const el = $('#secret-note');
  if (!el) return;
  $('#secret-note-kicker').textContent = t('secret.noteKicker');
  $('#secret-note-title').textContent = t('secret.noteTitle');
  $('#secret-note-body').textContent = t('secret.noteBody');
  $('#secret-note-sign').textContent = t('secret.noteSign');
  $('#secret-note-close').textContent = t('secret.noteClose');
  el.hidden = false;
  document.documentElement.classList.add('is-sheet');
  sfx.secretChime?.();
  noteSecret('note');
  $('#secret-note-close')?.focus({ preventScroll: true });
}

function closeSecretNote() {
  const el = $('#secret-note');
  if (!el || el.hidden) return;
  el.hidden = true;
  document.documentElement.classList.remove('is-sheet');
}

/** 숨은 연출 배선 — 공식 UI 에는 아무 안내도 남기지 않는다. */
function wireSecrets() {
  document.querySelectorAll('[data-look-text]').forEach((el) => { el.textContent = t('look.hint'); });
  document.querySelectorAll('.look-hint').forEach((el) => el.setAttribute('aria-hidden', 'true'));

  const logo = document.querySelector('[data-secret-logo]');
  if (logo) {
    let taps = [];
    const bump = () => {
      const now = performance.now();
      taps.push(now);
      taps = taps.filter((x) => now - x < 4200);
      if (taps.length >= 7) { taps = []; openSecretNote(); }
    };
    logo.addEventListener('click', bump);
    logo.style.cursor = 'default';
  }

  $('#secret-note-close')?.addEventListener('click', closeSecretNote);
  $('#secret-note')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'secret-note') closeSecretNote();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#secret-note') && !$('#secret-note').hidden) { e.stopPropagation(); closeSecretNote(); }
  });
}

/* ------------------------- v9: 설정·이야기 시트 · 엔딩 탭 ------------------------- */
function openSheet(id) {
  const el = document.getElementById(id);
  if (!el) return;
  document.querySelectorAll('.sheet:not([hidden])').forEach((s) => { if (s !== el) closeSheet(s.id); });
  el.hidden = false;
  document.documentElement.classList.add('is-sheet');
  document.querySelectorAll('[data-open-settings]').forEach((b) => b.setAttribute('aria-expanded', String(id === 'settings')));
  el.querySelector('.sheet__panel')?.scrollTo?.({ top: 0 });
  const first = el.querySelector('.sheet__close');
  setTimeout(() => first?.focus({ preventScroll: true }), 60);
}

function closeSheet(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.hidden = true;
  if (!document.querySelector('.sheet:not([hidden])')) document.documentElement.classList.remove('is-sheet');
  document.querySelectorAll('[data-open-settings]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}

function wireSheets() {
  document.querySelectorAll('[data-open-settings]').forEach((b) => b.addEventListener('click', () => {
    sfx.tap?.();
    openSheet('settings');
  }));
  document.querySelectorAll('[data-open-sheet]').forEach((b) => b.addEventListener('click', () => {
    sfx.pick?.();
    openSheet('era-sheet');
  }));
  document.querySelectorAll('[data-close-settings]').forEach((b) => b.addEventListener('click', () => closeSheet('settings')));
  document.querySelectorAll('[data-close-sheet]').forEach((b) => b.addEventListener('click', () => closeSheet('era-sheet')));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = document.querySelector('.sheet:not([hidden])');
    if (open) { e.preventDefault(); closeSheet(open.id); }
  });
}

/** 엔딩 화면 탭 — 여운·갈림길·도감·결과 카드 */
function wireEndTabs() {
  const tabs = [...document.querySelectorAll('.end__tab')];
  if (!tabs.length) return;
  const select = (name) => {
    tabs.forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.end__panel').forEach((p) => {
      const on = p.dataset.panel === name;
      p.classList.toggle('is-on', on);
      p.hidden = !on;
    });
  };
  tabs.forEach((t) => t.addEventListener('click', () => { sfx.tap?.(); select(t.dataset.tab); }));
  window.__endTab = select;
}

/* ---------------------- v7: 쾌속 재생 · 오늘의 챌린지 · 언어 ---------------------- */
function readFast() {
  try { return localStorage.getItem(FAST_KEY) === '1'; } catch { return false; }
}

function writeFast(on) {
  try { localStorage.setItem(FAST_KEY, on ? '1' : '0'); } catch { /* noop */ }
}

/** 한 번이라도 엔딩을 봤는가 — 쾌속 모드 해금 조건. */
function playedBefore() {
  try { return localStorage.getItem('sb.played.v1') === '1'; } catch { return false; }
}

function markPlayed() {
  try {
    localStorage.setItem('sb.played.v1', '1');
    localStorage.setItem(RUNS_KEY, String(readRuns() + 1));
  } catch { /* noop */ }
}

/** 끝까지 간 판 수. 2회차부터 수집 힌트를 엔다 화면에 띄운다. */
function readRuns() {
  try { return Number(localStorage.getItem(RUNS_KEY)) || 0; } catch { return 0; }
}

function paintFast() {
  const wrap = $('#fast-row');
  const btn = $('#btn-fast');
  if (!wrap || !btn) return;
  const unlocked = playedBefore();
  wrap.hidden = !unlocked;
  if (!unlocked) return;
  btn.setAttribute('aria-pressed', String(state.fast));
  setToggleLabel(btn, state.fast ? t('start.fastOn') : t('start.fast'));
  btn.classList.toggle('is-on', state.fast);
  const hint = $('#fast-hint');
  if (hint) hint.textContent = state.fast ? t('start.fastHint') : '';
}

function toggleFast() {
  state.fast = !state.fast;
  writeFast(state.fast);
  state.dialog?.setSpeed(state.fast ? 4 : 1);
  paintFast();
  sfx.tap();
  toast(t(state.fast ? 'start.fastOn' : 'start.normalSpeed'));
}

/** 시작 화면의 오늘의 챌린지 카드. */
function paintChallenge() {
  const el = $('#challenge-chip');
  if (!el || !state.challenge) return;
  el.hidden = false;
  const done = state.challengeCleared;
  el.className = `challenge-chip${done ? ' is-clear' : ''}`;
  el.innerHTML = `<span class="challenge-chip__label">${done ? t('start.challengeDone') : t('start.challenge')}</span>`
    + `<b>${escapeHtml(t(state.challenge.key))}</b>`
    + (done ? '<span class="challenge-chip__seal">✦</span>' : '');
}

/** HUD 안의 작은 챌린지 표시 — 한 줄만. */
function paintChallengeHud() {
  const el = $('#hud-challenge');
  if (!el || !state.challenge) return;
  el.hidden = false;
  el.textContent = `✦ ${t(state.challenge.key)}`;
}

/** 영어판인데 그 날짜의 영어 원고가 없을 때 한 줄 안내. */
function paintLangNote() {
  const el = $('#en-note');
  if (!el) return;
  el.hidden = !(isEN && state.enFallback);
  el.textContent = isEN && state.enFallback ? t('boot.enMissing') : '';
}

function milestoneTitle(m) {
  if (!m) return '';
  if (!isEN) return m.title || '';
  const i = MILESTONES.indexOf(m);
  return (i >= 0 && MILESTONE_EN[i]) || m.title || '';
}

const GRADE_EN = { mythic: 'Mythic', legendary: 'Legendary', epic: 'Heroic', rare: 'Rare', common: 'Ordinary' };
function gradeLabel(grade) {
  if (!grade) return '';
  return isEN ? (GRADE_EN[grade.key] || grade.label) : grade.label;
}

function streakTitle(tier) {
  if (!tier) return '';
  return isEN ? (STREAK_EN[tier.title] || tier.title) : tier.title;
}

function eraLabelEn(era) {
  return {
    ancient: 'Three Kingdoms', goryeo: 'Goryeo', joseon: 'Joseon', modern_korea: 'Modern Korea',
    contemporary: 'Contemporary', sci_future: '2086', fantasy: 'Fallen Kingdom', default: 'Times past',
  }[era] || era;
}

function endingKindEn(kind) {
  return { legendary: t('ending.legendary'), normal: t('ending.normal'), bad: t('ending.bad'), hidden: t('ending.hidden'), gameover: t('ending.gameover') }[kind] || kind;
}

const EMOJI_LEGEND_EN = {
  '크게 나아간 턴': 'a big step forward',
  '조금 나아갔거나 오르내린 턴': 'a small gain or a swing',
  '손해 본 턴': 'a loss',
  '소지품·인연을 얻은 턴': 'an item or bond gained',
  '전설·히든 엔딩': 'legendary or hidden ending',
  '중도 탈락': 'life cut short',
  '끝난 뒤의 턴': 'turns after the end',
};

/* --------------------------------- 유틸 --------------------------------- */
let toastTimer = null;
function hideToast() {
  clearTimeout(toastTimer);
  $('#toast')?.classList.remove('is-on');
}
function toast(message, { type = '', icon = '', title = '' } = {}) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  const glyph = icon || (type === 'gain' ? '▲' : type === 'loss' ? '▼' : type === 'trophy' ? '✦' : '✦');
  el.className = `toast is-on${type ? ` toast--${type}` : ''}`;
  el.innerHTML = `<span class="toast__icon" aria-hidden="true">${escapeHtml(glyph)}</span>`
    + `<span class="toast__body">${title ? `<b>${escapeHtml(title)}</b><span>${escapeHtml(message)}</span>` : `<b>${escapeHtml(message)}</b>`}</span>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), type === 'trophy' ? 3200 : 2400);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
