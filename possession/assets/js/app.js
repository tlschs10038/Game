/**
 * app.js — 게임 상태기계와 화면 렌더링.
 * 시작(운명 뽑기) → 10턴(주사위 판정) → (5턴 결산) → 엔딩/중도 탈락 → 결과 카드 → 도감.
 */
import { SITE } from './config.js';
import { assignImages, evaluateCondition, applyChange, isDead } from './match-core.js';
import {
  TRAITS, ITEM_PACKS, traitOdds, traitRarity, traitById,
  rollTraitPair, startingStats, startingItem, traitBundle,
  successChance, resolveOutcome, acquireItemFor, choiceOpen,
  finalBonuses, pickEndingKey, scoreTable, endingGrade,
  totalItemCount, makeRng,
} from './destiny.js';
import {
  codexCounts, MILESTONES, milestoneFor, nextMilestone, titleOf,
  traitHint, itemHint, endingHint, endingKinds, endingKindOf,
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
  choiceRequirement, overflowRisks, overflowPenalty,
  funnyCause, journeyEmojis,
} from './v4.js';
import { markToday, readStreak, streakLine, nextTier } from './streak.js';

const $ = (sel) => document.querySelector(sel);
const STAT_LABEL = { health: '체력', wealth: '재산', luck: '운', reputation: '평판' };
const STAT_KEYS = ['health', 'wealth', 'luck', 'reputation'];
const ACH_KEY = 'sb.achievements';
const CODEX_KEY = 'sb.codex.v1';
const MODE_KEY = 'sb.mode';
const ARCADE_KEY = 'da.daily.cleared';
const ARCADE_CHARM = 5;
const WILD_LABEL = '야생 모드';
const ENDING_LABEL = { legendary: '전설 엔딩', normal: '현실 엔딩', bad: '몰락 엔딩', hidden: '히든 엔딩' };
const ENDING_COLOR = { legendary: '#a4402c', normal: '#3f6b60', bad: '#5a554b', gameover: '#5a554b', hidden: '#8a6a24' };
const TIER_LABEL = { great: '대성공', success: '성공', fail: '실패' };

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
};

/* --------------------------------- 부팅 --------------------------------- */
boot();

async function boot() {
  mountAds();
  mountFeedback($('#feedback'));
  wireSound();
  wireNarration();
  wireCodex();
  state.wild = readMode();
  state.arcade = arcadeClearedToday();
  state.streak = readStreak(localStorage, kstDate());

  const params = new URLSearchParams(location.search);
  const wanted = params.get('date');
  state.seed = params.get('seed');
  if (state.seed) state.rng = makeRng(state.seed);
  // ?traits=값을-아는-코,... — 테스트·재현용으로 초기 운명을 고정한다.
  const forced = params.get('traits');
  if (forced) {
    const picked = forced.split(',').map((id) => traitById(id.trim())).filter(Boolean).slice(0, 2);
    if (picked.length) state.forcedTraits = picked;
  }
  // ?debug=1 — QA·재현용. 수치를 직접 밀어 과잉 리스크·사인을 확인한다.
  if (params.get('debug') === '1') {
    window.__sb = {
      state,
      apply(delta) {
        state.stats = applyChange(state.stats, delta);
        renderStats();
        paintRiskBadge();
        return { ...state.stats };
      },
    };
  }

  try {
    const index = await fetch('data/index.json', { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error(r.status);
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
  const [game, manifest] = await Promise.all([
    fetch(entry.path, { cache: 'no-cache' }).then((r) => r.json()),
    fetch('data/image-manifest.json', { cache: 'force-cache' }).then((r) => r.json()),
  ]);
  state.game = game;
  state.date = entry.date;
  state.images = assignImages(game.game_data, manifest);
  state.startStats = { ...game.game_data.starting_stats };
  document.body.dataset.ready = '1';
  applySeo(game, entry, index);
  renderStart();
}

function showBootError(e, wanted) {
  const main = $('#main');
  const start = $('#screen-start');
  if (start) start.hidden = true;
  const box = document.createElement('section');
  box.className = 'screen is-on';
  box.innerHTML = wanted
    ? `<h1 class="era__title">그 날짜의 게임이 없습니다</h1>
       <p class="intro">${escapeHtml(wanted)} 은(는) 아카이브에 없습니다.</p>
       <p><a class="btn btn--primary" href="./">오늘의 게임으로</a>
          <a class="btn btn--ghost" href="archive.html">지난 인생 보기</a></p>`
    : `<h1 class="era__title">게임을 불러오지 못했습니다</h1>
       <p class="intro">잠시 뒤 다시 열어 주세요. 계속되면 ${escapeHtml(SITE.email)} 로 알려 주세요.</p>
       <p><a class="btn btn--primary" href="./">다시 열기</a></p>`;
  main.insertBefore(box, main.firstChild);
  console.error(e);
}

function applySeo(game, entry, index) {
  const s = game.seo_meta;
  document.title = `${s.page_title} | ${SITE.name}`;
  setMeta('name', 'description', s.meta_description);
  setMeta('property', 'og:title', s.og_title);
  setMeta('property', 'og:description', s.og_description);
  setMeta('property', 'og:url', s.canonical);
  setMeta('name', 'twitter:title', s.og_title);
  setMeta('name', 'twitter:description', s.og_description);
  const canon = document.querySelector('link[rel="canonical"]');
  if (canon) canon.href = s.canonical;
  const dateLabel = $('#date-label');
  if (dateLabel) dateLabel.textContent = entry.date.replace(/-/g, '.');
  const badge = $('#mode-badge');
  if (badge) {
    const isPast = state.mode === 'past';
    badge.textContent = isPast ? '지난 인생' : '오늘의 시대';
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
function renderStart() {
  const g = state.game.game_data;
  const start = $('#screen-start');
  start.hidden = false;

  const hero = $('#hero-img');
  if (state.images?.era) {
    hero.src = state.images.era.path;
    hero.alt = state.images.era.alt || g.era_title;
  }

  $('#era-title').textContent = g.era_title;
  $('#era-hook').textContent = g.era_hook;
  $('#era-intro').textContent = g.era_intro;
  $('#start-kicker').textContent = state.mode === 'past' ? '지난 인생' : '오늘의 시대';

  if (!state.destiny.traits.length) {
    state.destiny.traits = state.forcedTraits?.length
      ? [...state.forcedTraits]
      : rollTraitPair(state.rng, { wild: state.wild });
  }
  renderTraits();

  const unlocked = countAchievements();
  const note = $('#ach-note');
  if (note) {
    note.textContent = unlocked ? `해금한 히든 업적 ${unlocked}개` : '';
    note.hidden = !unlocked;
  }
  paintCodexNote();
  paintCodexProgress();
  paintMode();
  paintArcadeNote();
  paintHeirloomNote();
  paintStreakNote();

  const reroll = $('#btn-reroll');
  if (reroll) reroll.onclick = () => {
    sfx.pick();
    state.destiny.traits = rollTraitPair(state.rng, { wild: state.wild });
    state.destiny.rerolls += 1;
    renderTraits(true);
  };
  const startBtn = $('#btn-start');
  startBtn.onclick = startGame;
}

/** 시작 수치 + 아케이드 부적(시작 운 +5) + 연속 플레이 부적(3일부터 +3). 화면과 실제 시작값이 같은 함수를 쓴다. */
function startStatsWithCharm(g) {
  const base = startingStats(g, state.destiny.traits);
  const charm = (state.arcade ? ARCADE_CHARM : 0) + (state.streak?.bonus || 0);
  return charm ? applyChange(base, { luck: charm }) : base;
}

function renderTraits(animate = false) {
  const g = state.game.game_data;
  const adj = startStatsWithCharm(g);
  const wrapEl = $('#start-traits');

  wrapEl.innerHTML = state.destiny.traits.map((t) => {
    const rarity = traitRarity(t);
    return `<article class="trait trait--${t.rarity}" data-trait="${escapeHtml(t.id)}">
      <p class="trait__rarity"><span class="trait__badge">${rarity.label}</span><span class="trait__odds">${formatOdds(t)}</span></p>
      <h3 class="trait__name">${escapeHtml(t.name)}</h3>
      <p class="trait__desc">${escapeHtml(t.desc || '')}</p>
      <p class="trait__effect">${escapeHtml(effectText(t))}</p>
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
    line.innerHTML = '초기 운명 · ' + state.destiny.traits.map((t) => {
      const r = traitRarity(t);
      return `<b>${escapeHtml(t.name)}</b><span class="trait-line__rarity trait-line__rarity--${t.rarity}">${r.label}</span>`;
    }).join(' ');
  }

  const note = $('#reroll-note');
  if (note) {
    note.textContent = state.destiny.rerolls
      ? `${state.destiny.rerolls}번 다시 뽑았습니다 · 횟수 제한 없음`
      : '마음에 들지 않으면 몇 번이든 다시 뽑으세요.';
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

function effectText(t) {
  const bits = [];
  for (const k of STAT_KEYS) {
    const v = t.stat?.[k];
    if (v) bits.push(`시작 ${STAT_LABEL[k]} ${signed(v)}`);
  }
  for (const k of STAT_KEYS) {
    const v = t.guard?.[k];
    if (v) bits.push(`${STAT_LABEL[k]} 손실 -${v}`);
  }
  if (t.roll) bits.push(`판정 성공 +${t.roll}%`);
  if (t.great) bits.push(`대성공 구간 +${t.great}%`);
  if (t.items) bits.push(`인연 ${t.items}명과 시작`);
  for (const k of STAT_KEYS) {
    const v = t.mid?.[k];
    if (v) bits.push(`5턴에 ${STAT_LABEL[k]} ${signed(v)}`);
  }
  return bits.join(' · ') || '수치 변화 없음';
}

function startGame() {
  sfx.tap();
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
  state.npc = { data: rollNpc(g.visual_era, state.rng), turn: 4 + Math.floor(state.rng() * 4), action: null, shown: false };
  state.newMilestone = null;
  state.lastSynergy = null;
  state.turns = [];
  state.riskArmed = { wealth: true, reputation: true };
  state.riskCount = 0;

  const ally = startingItem(g, state.destiny.traits);
  if (ally) state.destiny.items.push(ally);
  equipHeirloom();

  $('#screen-start').hidden = true;
  $('#screen-end').hidden = true;
  $('#screen-mid').hidden = true;
  $('#screen-npc').hidden = true;
  $('#screen-play').hidden = false;
  $('#era-mini').textContent = g.era_title;

  buildStatRows();
  buildTicks();
  renderTurn(1);
}

/** 저장된 계승 유물을 이번 생 소지품에 장착한다(1턴부터). */
function equipHeirloom() {
  const item = readHeirloom(localStorage);
  state.inheritedId = item?.id || null;
  if (item && !state.destiny.items.some((it) => it.id === item.id)) state.destiny.items.push(item);
}

/** --------------------------------- 게임 화면 ------------------------------ */
function buildStatRows() {
  $('#stats').innerHTML = STAT_KEYS.map((k) => `
    <div class="stat" role="img" data-stat="${k}">
      <span class="stat__label">${STAT_LABEL[k]}</span>
      <span class="stat__bars" aria-hidden="true">${'<i></i>'.repeat(10)}</span>
      <span class="stat__num" aria-hidden="true">0</span>
    </div>
  `).join('');
}

function buildTicks() {
  $('#ticks').innerHTML = Array.from({ length: 10 }, (_, i) => `<i data-tick="${i + 1}"></i>`).join('');
}

function renderStats(prev) {
  for (const k of STAT_KEYS) {
    const row = document.querySelector(`.stat[data-stat="${k}"]`);
    if (!row) continue;
    const value = state.stats[k];
    const cells = row.querySelectorAll('.stat__bars i');
    const filled = Math.round(value / 10);
    cells.forEach((c, i) => c.classList.toggle('is-on', i < filled));
    const num = row.querySelector('.stat__num');
    num.textContent = String(value);
    row.setAttribute('aria-label', `${STAT_LABEL[k]} ${value}`);
    if (prev && prev[k] !== value) {
      num.classList.remove('pop');
      void num.offsetWidth;
      num.classList.add('pop');
      const d = value - prev[k];
      const badge = document.createElement('span');
      badge.className = `floatdelta ${d > 0 ? 'up' : 'down'}`;
      badge.textContent = `${d > 0 ? '+' : ''}${d}`;
      badge.setAttribute('aria-hidden', 'true');
      row.appendChild(badge);
      setTimeout(() => badge.remove(), 1600);
    }
  }
}

function checkContext() {
  return { stats: state.stats, traits: state.destiny.traits, items: state.destiny.items, wild: state.wild };
}

function renderTurn(turn) {
  state.turn = turn;
  const ev = state.game.game_data.events[turn - 1];
  const img = state.images?.turns.find((t) => t.turn === turn);

  $('#turn-label').textContent = `${turn} / 10`;
  document.querySelectorAll('#ticks i').forEach((el, i) => {
    el.classList.toggle('is-done', i + 1 < turn);
    el.classList.toggle('is-now', i + 1 === turn);
  });

  const scene = $('#scene-img');
  if (img) {
    scene.src = img.path;
    scene.alt = img.alt || '';
  }
  $('#scene-cap').textContent = ev.is_issue_event ? `이슈 · ${turn}턴` : `${turn}턴`;
  $('#scene-cap').classList.toggle('is-issue', ev.is_issue_event);

  $('#situation').textContent = ev.situation;

  const ctx = checkContext();
  const box = $('#choices');
  box.innerHTML = '';
  ev.choices.forEach((ch, i) => {
    const req = choiceRequirement(ch, ctx);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice';
    if (req.gated) btn.classList.add('choice--sealed', req.open ? 'is-open' : 'is-locked');
    btn.dataset.index = String(i);
    btn.innerHTML = `<span class="choice__key">${String.fromCharCode(65 + i)}</span><span class="choice__label"></span>`;
    btn.querySelector('.choice__label').textContent = ch.label;

    if (req.gated) {
      const lock = document.createElement('span');
      lock.className = 'choice__lock';
      lock.textContent = req.open ? `✨ 자물쇠 열림 — ${req.label}` : `🔒 [${req.label}] 필요`;
      btn.appendChild(lock);
      btn.setAttribute('data-lock', req.label);
      if (!req.open) {
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
        btn.setAttribute('aria-label', `${ch.label} — 잠김, ${req.label} 필요`);
        btn.title = `${req.summary} 조건이면 열립니다`;
      }
    }

    const chance = successChance(ch, ctx);
    if (chance) {
      const parts = chance.parts.slice(0, 3)
        .map((p) => `${escapeHtml(p.label)} ${signed(p.value)}%`)
        .join(' · ');
      const odds = document.createElement('span');
      odds.className = 'choice__odds';
      odds.innerHTML = `<b>성공 ${chance.p}%</b>${parts ? `<i>${parts}</i>` : ''}`;
      btn.appendChild(odds);
      btn.classList.add('choice--risk');
      if (!req.gated || req.open) btn.setAttribute('aria-label', `${ch.label} — 성공 확률 ${chance.p}%`);
    }
    if (!req.gated || req.open) btn.addEventListener('click', () => choose(i));
    box.appendChild(btn);
  });

  const outcome = $('#outcome');
  outcome.hidden = true;
  outcome.classList.remove('is-in');
  $('#roll').hidden = true;
  $('#roll').dataset.tier = '';
  $('#outcome-text').textContent = '';
  $('#deltas').innerHTML = '';
  $('#item-note').hidden = true;
  const riskNote = $('#risk-note');
  if (riskNote) { riskNote.hidden = true; riskNote.textContent = ''; }
  const synergy = $('#synergy-note');
  if (synergy) { synergy.hidden = true; synergy.textContent = ''; }
  $('#btn-next').disabled = true;
  state.busy = false;
  renderStats();
  renderDestinyBar();
  paintRiskBadge();
  const scr = $('#screen-play');
  scr.classList.remove('is-enter');
  void scr.offsetWidth;
  scr.classList.add('is-enter');
  narration.speak(ev.situation);
  scr.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function renderDestinyBar() {
  const bar = $('#destiny-bar');
  if (!bar) return;
  const traits = state.destiny.traits.map((t) => {
    const r = traitRarity(t);
    return `<span class="pill pill--trait" data-rarity="${t.rarity}" title="${escapeHtml(r.label)} · ${escapeHtml(effectText(t))}">${escapeHtml(t.name)}</span>`;
  });
  const items = state.destiny.items.map((it) => `<span class="pill pill--item" title="${escapeHtml(it.desc || '')}">${it.heirloom ? '✨ 계승 · ' : (it.kind === '인연' ? '인연 · ' : '소지품 · ')}${escapeHtml(it.name)}</span>`);
  bar.innerHTML = [...traits, ...items].join('');
  bar.dataset.count = String(state.destiny.items.length);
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
  el.textContent = risks.map((r) => `⚠ ${STAT_LABEL[r.key]} ${r.value} — ${r.short}`).join(' · ');
}

/** 돌발 리스크 결과를 결과 문장 아래에 한 줄로 붙인다. */
function paintOverflowNote(fired = []) {
  const el = $('#risk-note');
  if (!el) return;
  if (!fired.length) { el.hidden = true; el.textContent = ''; return; }
  const chips = fired.map((f) => STAT_KEYS.filter((k) => f.change[k])
    .map((k) => `<span class="chip chip--down">${signed(f.change[k])} ${STAT_LABEL[k]}</span>`).join('')).join('');
  el.hidden = false;
  el.innerHTML = `<b>💥 ${fired[0].label} — 표적이 되었습니다</b><span>${escapeHtml(fired[0].line)}</span><div class="deltas">${chips}</div>`;
  toast(`${fired[0].label} — 돌발 패널티`);
  sfx.lose();
}

async function choose(index) {
  if (state.busy) return;

  const ev = state.game.game_data.events[state.turn - 1];
  const ch = ev.choices[index];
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
    const box = $('#roll');
    box.hidden = false;
    box.dataset.tier = '';
    $('#roll-of').textContent = `${chance.p} 이하 성공 · 대성공 ${chance.greatAt} 이하`;
    await animateRoll(box, roll);
    resolved = resolveOutcome(ch, roll, ctx);
    $('#roll').dataset.tier = resolved.tier;
    $('#roll-tier').textContent = TIER_LABEL[resolved.tier];
    state.lastRoll = { roll, p: chance.p, tier: resolved.tier };
    if (resolved.tier === 'fail') sfx.lose();
    else if (resolved.tier === 'great') sfx.gain();
    else sfx.tap();
  } else {
    resolved = resolveOutcome(ch, 0, ctx);
    state.lastRoll = null;
  }

  state.stats = applyChange(state.stats, resolved.change);
  for (const t of ch.tags || []) state.tags[t] = (state.tags[t] || 0) + 1;
  state.path.push(ch.id || `${state.turn}${String.fromCharCode(65 + index)}`);
  state.dead = isDead(state.stats);

  const got = acquireItemFor(ch, { era: state.game.game_data.visual_era, owned: state.destiny.items });
  if (got) {
    state.destiny.items.push(got);
    const note = $('#item-note');
    note.hidden = false;
    note.innerHTML = `<span class="pill pill--item">${got.kind === '인연' ? '인연' : '소지품'} · ${escapeHtml(got.name)}</span><span>을(를) 얻었습니다</span>`;
    toast(`${got.kind === '인연' ? '인연' : '소지품'} 획득 — ${got.name}`);
    sfx.gain();
  }

  // 재산·평판이 92를 넘으면 표적이 된다(Reigns 식 과잉 리스크).
  const overflow = fireOverflow(prev);

  state.turns.push({
    turn: state.turn,
    tier: resolved.tier || 'plain',
    change: Object.fromEntries(STAT_KEYS.map((k) => [k, state.stats[k] - prev[k]])),
    item: got?.id || null,
    dead: state.dead,
  });

  renderStats(prev);
  if (!got) playDeltaSound(prev, state.stats);

  $('#outcome-text').textContent = resolved.text;
  const synergyText = synergyFor(ch, ctx);
  const synergyEl = $('#synergy-note');
  if (synergyEl) {
    synergyEl.hidden = !synergyText;
    synergyEl.textContent = synergyText || '';
  }
  narration.speak(`${resolved.text}${synergyText ? ` ${synergyText}` : ''}`);
  const deltas = $('#deltas');
  deltas.innerHTML = STAT_KEYS.filter((k) => state.stats[k] !== prev[k]).map((k) => {
    const d = state.stats[k] - prev[k];
    return `<span class="chip ${d > 0 ? 'chip--up' : 'chip--down'}">${signed(d)} ${STAT_LABEL[k]}</span>`;
  }).join('');

  renderDestinyBar();
  paintRiskBadge();
  paintOverflowNote(overflow);

  const next = $('#btn-next');
  next.textContent = state.dead || state.turn === 10 ? '결과 보기' : '다음';
  next.disabled = false;
  next.onclick = () => advance();
  next.focus({ preventScroll: true });
}

function animateRoll(box, roll) {
  return new Promise((resolve) => {
    const num = $('#roll-num');
    let done = false;
    const land = () => {
      if (done) return;
      done = true;
      num.textContent = String(roll);
      resolve();
    };
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { land(); return; }

    // 굴리는 숫자는 연출일 뿐이라 게임 난수(state.rng)를 쓰지 않는다.
    const start = performance.now();
    const tick = (now) => {
      if (done) return;
      if (now - start < 380) {
        num.textContent = String(1 + Math.floor(Math.random() * 100));
        requestAnimationFrame(tick);
      } else {
        land();
      }
    };
    // 탭이 가려져 rAF 가 멈추는 경우에도 판정은 진행된다.
    setTimeout(land, 800);
    box.classList.remove('is-rolling');
    void box.offsetWidth;
    box.classList.add('is-rolling');
    requestAnimationFrame(tick);
    sfx.roll();
  });
}

/**
 * 시너지 대사: 고른 선택의 태그와 맞아떨어진 소지품·특성을 한 줄로 엮는다.
 * (새 데이터 없이 destiny.js 의 태그·roll 값만으로 계산한다)
 */
function synergyFor(choice, ctx = {}) {
  const bits = [];
  const tags = choice?.tags || [];
  const item = (ctx.items || []).find((it) => (it.tags || []).some((t) => tags.includes(t)));
  if (item) bits.push(`『${item.name}』이(가) 이 판단을 거들었습니다.`);
  const rollTraits = (ctx.traits || []).filter((t) => t.roll);
  if (rollTraits.length) {
    const sum = rollTraits.reduce((n, t) => n + t.roll, 0);
    bits.push(`『${rollTraits.map((t) => t.name).join(' · ')}』 덕에 성공 확률 +${sum}%p.`);
  }
  const guarded = (ctx.traits || []).filter((t) => t.guard && Object.keys(t.guard).length);
  if (!item && guarded.length && (choice?.stat_change?.health || 0) < 0) {
    bits.push(`『${guarded[0].name}』이(가) 잃는 기력을 붙잡았습니다.`);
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
  if (state.turn === 10) return finish('finish');
  if (state.turn === 5) return showMid();
  if (state.npc.data && !state.npc.shown && state.turn >= state.npc.turn) return showNpc();
  renderTurn(state.turn + 1);
}

/* ----------------------------- 길에서 만난 사람 ---------------------------- */
function showNpc() {
  const npc = state.npc.data;
  if (!npc) { renderTurn(state.turn + 1); return; }
  state.npc.shown = true;
  state.busy = false;
  $('#screen-play').hidden = true;
  $('#screen-mid').hidden = true;
  const screen = $('#screen-npc');
  screen.hidden = false;
  $('#npc-turn').textContent = `${state.turn}턴 뒤`;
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
    btn.querySelector('.choice__label').textContent = ch.label;
    btn.addEventListener('click', () => pickNpc(ch.key, i));
    box.appendChild(btn);
  });
  narration.speak(`길에서 ${npc.name}을(를) 만났습니다. ${npc.situation}`);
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
  $('#npc-outcome-text').textContent = NPC_ACTION_LINE[action] || '';
  $('#npc-deltas').innerHTML = STAT_KEYS.filter((k) => state.stats[k] !== prev[k]).map((k) => {
    const d = state.stats[k] - prev[k];
    return `<span class="chip ${d > 0 ? 'chip--up' : 'chip--down'}">${signed(d)} ${STAT_LABEL[k]}</span>`;
  }).join('');
  playDeltaSound(prev, state.stats);
  narration.speak(`${npc.name}. ${NPC_ACTION_LINE[action] || ''}`);
  const next = $('#btn-npc-next');
  next.disabled = false;
  next.textContent = state.dead ? '결과 보기' : '계속';
  next.onclick = () => {
    sfx.tap();
    $('#screen-npc').hidden = true;
    if (state.dead) return finish('gameover');
    $('#screen-play').hidden = false;
    if (state.turn === 5) return showMid();
    renderTurn(state.turn + 1);
  };
  next.focus({ preventScroll: true });
}

/* -------------------------------- 5턴 결산 -------------------------------- */
function showMid() {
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
  const screen = $('#screen-mid');
  screen.hidden = false;

  const summary = changed.length
    ? changed.map((k) => {
      const d = state.stats[k] - state.startStats[k];
      return `<span class="chip ${d > 0 ? 'chip--up' : 'chip--down'}">${signed(d)} ${STAT_LABEL[k]}</span>`;
    }).join('')
    : '<span class="chip">변화 없음</span>';

  const destiny = [
    ...state.destiny.traits.map((t) => `<span class="pill pill--trait" data-rarity="${t.rarity}">${escapeHtml(t.name)}</span>`),
    ...state.destiny.items.map((it) => `<span class="pill pill--item">${it.heirloom ? '✨ 계승 · ' : (it.kind === '인연' ? '인연 · ' : '소지품 · ')}${escapeHtml(it.name)}</span>`),
  ].join('');

  $('#mid-body').innerHTML = `
    <p class="eyebrow">5턴 결산</p>
    <h2 class="mid__title">절반을 지났습니다</h2>
    <p class="mid__line">${escapeHtml(g.era_title)}에서 다섯 번의 선택.</p>
    <div class="deltas">${summary}</div>
    ${midGain.length ? `<p class="mid__trait">늦게 피는 힘이 붙었습니다 — ${midGain.map((k) => `${STAT_LABEL[k]} ${signed(state.stats[k] - before[k])}`).join(' · ')}</p>` : ''}
    ${destiny ? `<p class="mid__label">지금까지 쥔 것</p><div class="destiny-bar destiny-bar--mid">${destiny}</div>` : ''}
    <p class="mid__hint">${state.stats.health <= 20 ? '체력이 얇습니다. 남은 다섯 턴은 몸을 먼저 보세요.' : state.stats.wealth <= 15 ? '재산이 바닥에 가깝습니다. 큰 지출은 피하는 편이 낫습니다.' : '아직 버틸 만합니다. 무엇을 남길지가 남았습니다.'}</p>
  `;

  mountAds(screen);
  $('#btn-mid-next').onclick = () => {
    sfx.tap();
    screen.hidden = true;
    $('#screen-play').hidden = false;
    renderTurn(6);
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

  const epitaph = epitaphFor({
    stats: state.stats,
    tags: state.tags,
    traits: state.destiny.traits,
    items: state.destiny.items,
    endingKey: survived ? endingKey : 'gameover',
    date: state.date,
  });
  const lifeType = lifeTypeFor({
    stats: state.stats,
    tags: state.tags,
    traits: state.destiny.traits,
    items: state.destiny.items,
  });
  const epilogue = state.npc?.data && state.npc.action ? npcEpilogue(state.npc.data, state.npc.action) : null;

  // 이번 생에 들고 온 계승 유물은 여기서 소모된다. 고르면 다음 생에 다시 이어진다.
  if (state.inheritedId) {
    clearHeirloom(localStorage);
    state.inheritedId = null;
  }

  const cause = funnyCause({
    survived,
    endingKey: survived ? endingKey : 'gameover',
    stats: state.stats,
    tags: state.tags,
    turn: state.turn,
    date: state.date,
  });
  const journey = journeyEmojis(state.turns, { survived, endingKey: survived ? endingKey : 'bad' });

  sfx.end(survived ? endingKey : 'gameover');

  $('#screen-play').hidden = true;
  $('#screen-mid').hidden = true;
  const end = $('#screen-end');
  end.hidden = false;

  const label = survived ? ENDING_LABEL[endingKey] : '중도 탈락';
  const title = survived ? ending.title : '여기서 끝났습니다';
  const desc = survived ? ending.description : g.game_over_reason;
  const tone = survived ? endingKey : 'gameover';

  $('#end-kind').textContent = state.wild ? `${label} · 야생` : label;
  $('#end-kind').className = `eyebrow eyebrow--${tone}`;
  const endStreak = $('#end-streak');
  if (endStreak) {
    const info = state.streak;
    const show = survived && info && info.count;
    endStreak.hidden = !show;
    if (show) {
      const next = nextTier(info.count);
      endStreak.textContent = `${streakLine(info)}${next ? ` · ${next.title}까지 ${next.days - info.count}일` : ''}`;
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
    causeEl.textContent = cause ? `사인 — ${cause}` : '';
  }
  const emojiEl = $('#end-emoji');
  if (emojiEl) emojiEl.textContent = journey.text;
  const emojiLegend = $('#end-emoji-legend');
  if (emojiLegend) emojiLegend.textContent = EMOJI_LEGEND.map(([e, t]) => `${e} ${t}`).join(' · ');

  const gradeEl = $('#end-grade');
  if (grade) {
    gradeEl.hidden = false;
    gradeEl.className = `grade grade--${grade.key}`;
    gradeEl.innerHTML = `<span class="grade__label">${grade.label}</span><span class="grade__pct">상위 ${grade.pct}%</span><span class="grade__hint">오늘 끝까지 간 ${state.table ? state.table.length : '—'}가지 중</span>`;
  } else {
    gradeEl.hidden = false;
    gradeEl.className = 'grade grade--gameover';
    gradeEl.innerHTML = `<span class="grade__label">여기서 끝</span><span class="grade__pct">${state.turn}턴</span><span class="grade__hint">끝까지 가지 못했습니다</span>`;
  }

  const imgKey = survived ? (endingKey === 'hidden' ? 'legendary' : endingKey) : 'bad';
  const img = state.images?.endings[imgKey];
  if (img) {
    $('#end-img').src = img.path;
    $('#end-img').alt = img.alt || '';
  }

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
    ? `<p class="destiny__label">쥔 것</p><div class="destiny-bar">${state.destiny.traits.map((t) => `<span class="pill pill--trait" data-rarity="${t.rarity}">${escapeHtml(t.name)}</span>`).join('')}${state.destiny.items.map((it) => `<span class="pill pill--item">${it.heirloom ? '✨ 계승 · ' : (it.kind === '인연' ? '인연 · ' : '소지품 · ')}${escapeHtml(it.name)}</span>`).join('')}</div>`
    : `<div class="destiny-bar">${state.destiny.traits.map((t) => `<span class="pill pill--trait" data-rarity="${t.rarity}">${escapeHtml(t.name)}</span>`).join('')}</div>`;
  $('#end-destiny').innerHTML = heldItems;

  const epitaphEl = $('#end-epitaph');
  if (epitaphEl) epitaphEl.textContent = `“${epitaph}”`;
  const typeEl = $('#end-type');
  if (typeEl) {
    typeEl.hidden = false;
    typeEl.innerHTML = `<span class="lifetype__label">인생 유형</span><b>${escapeHtml(lifeType.name)}</b><i>${escapeHtml(lifeType.note)}</i>`;
  }
  const wildEl = $('#end-wild');
  if (wildEl) wildEl.hidden = !state.wild;

  const npcEl = $('#end-npc');
  if (npcEl) {
    npcEl.hidden = !epilogue;
    if (epilogue) {
      npcEl.innerHTML = `<span class="npc-epilogue__label">그날의 후일담</span>${epilogue.map((line) => `<span>${escapeHtml(line)}</span>`).join('')}`;
    }
  }

  const msEl = $('#end-milestone');
  if (msEl) {
    msEl.hidden = !state.newMilestone;
    if (state.newMilestone) {
      msEl.innerHTML = `<span class="milestone-pop__glyph">${state.newMilestone.glyph}</span>` +
        `<span><b>칭호 획득 — ${escapeHtml(state.newMilestone.title)}</b><i>${escapeHtml(state.newMilestone.perk)}</i></span>`;
    }
  }

  paintEndCodex(afterCodex);


  const achBox = $('#end-ach');
  const ach = g.secret_achievement;
  if (achUnlocked) {
    achBox.className = 'ach ach--on';
    achBox.innerHTML = `<p class="ach__label">히든 업적 해금</p><p class="ach__title">${escapeHtml(ach.title)}</p>
      <p class="ach__note">다음 판에도 기록에 남습니다.</p>`;
  } else {
    achBox.className = 'ach';
    achBox.innerHTML = `<p class="ach__label">히든 업적 <span>${survived ? '미해금' : '도전 전'}</span></p>
      <p class="ach__hint">힌트 — ${escapeHtml(ach.hint)}</p>`;
  }

  paintCodexNote(codex);

  const turnLabel = survived ? '10턴 완주' : `${state.turn}턴에서 중단`;
  const url = 'tlschs10038.github.io/Game';
  const cardCanvas = $('#card');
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
    grade,
    traits: state.destiny.traits,
    items: state.destiny.items,
    codex: afterCodex,
    wild: state.wild,
    epitaph,
    lifeType,
    npc: epilogue,
    cause,
    emoji: journey.text,
  };
  drawResultCard(cardCanvas, cardData);

  const shareText = buildShareText(g, label, title, achUnlocked ? ach.title : null, grade, {
    epitaph, lifeType, codex: afterCodex, wild: state.wild, emoji: journey.text, cause,
  });
  state.shareText = shareText;

  $('#btn-download').onclick = async () => {
    sfx.tap();
    const ok = await downloadCard(cardCanvas, `시대빙의-${state.date}-${endingKey}.png`);
    toast(ok ? '카드를 저장했습니다' : '저장하지 못했습니다. 길게 눌러 저장해 주세요.');
  };

  $('#btn-share').onclick = async () => {
    sfx.tap();
    const result = await shareResult({
      text: shareText,
      url: state.game.seo_meta.canonical,
      canvas: cardCanvas,
      filename: `시대빙의-${state.date}.png`,
    });
    if (result === 'copied') toast('공유 문구를 복사했습니다');
    if (result === 'failed') toast('공유할 수 없습니다. 카드를 저장해 주세요.');
  };

  $('#btn-copy').onclick = async () => {
    sfx.tap();
    const ok = await copyText(`${shareText}\n${state.game.seo_meta.canonical}`);
    toast(ok ? '복사했습니다' : '복사하지 못했습니다');
  };

  const challenge = buildChallengeText(g, grade, afterCodex, journey.text);
  const challengeUrl = `${location.origin}${location.pathname}?date=${state.date}`;
  $('#btn-challenge').onclick = async () => {
    sfx.tap();
    const result = await shareResult({ text: challenge, url: challengeUrl });
    if (result === 'shared') toast('도전장을 보냈습니다');
    if (result === 'copied') toast('도전장 문구를 복사했습니다');
    if (result === 'failed') toast('공유할 수 없습니다. 문구 복사를 이용해 주세요.');
  };

  $('#btn-retry').onclick = () => {
    sfx.tap();
    end.hidden = true;
    replay({ rerollTraits: false });
  };

  const emojiBtn = $('#btn-emoji');
  if (emojiBtn) emojiBtn.onclick = async () => {
    sfx.tap();
    const ok = await copyText(`${journey.text}\n${state.game.seo_meta.canonical}`);
    toast(ok ? '이모지 궤적을 복사했습니다' : '복사하지 못했습니다');
  };

  renderHeirloomPanel();

  const rerollEnd = $('#btn-reroll-end');
  if (rerollEnd) rerollEnd.onclick = () => {
    sfx.pick();
    end.hidden = true;
    replay({ rerollTraits: true });
  };

  mountAds(end);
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
  state.npc = { data: rollNpc(g.visual_era, state.rng), turn: 4 + Math.floor(state.rng() * 4), action: null, shown: false };
  state.newMilestone = null;
  state.turns = [];
  state.riskArmed = { wealth: true, reputation: true };
  state.riskCount = 0;
  const ally = startingItem(g, state.destiny.traits);
  if (ally) state.destiny.items.push(ally);
  equipHeirloom();
  $('#screen-start').hidden = true;
  $('#screen-play').hidden = false;
  $('#screen-mid').hidden = true;
  $('#screen-npc').hidden = true;
  buildStatRows();
  buildTicks();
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
    box.innerHTML = `<p class="heirloom__title">✨ 유물 계승</p>
      <p class="heirloom__desc">이번 생에는 남길 만한 물건이 없었습니다. 다음 생은 빈손으로 시작합니다.</p>`;
    return;
  }
  box.innerHTML = `
    <p class="heirloom__title">✨ 유물 계승</p>
    <p class="heirloom__desc">이번 생이 끝나면 쥔 것은 사라집니다. <b>1개</b>를 골라 다음 생 1턴부터 들고 시작하세요.</p>
    <div class="heirloom__list">${items.map((it) => `
      <button class="heirloom__pick${it.heirloom ? ' is-heir' : ''}${saved?.id === it.id ? ' is-on' : ''}" type="button" data-item="${escapeHtml(it.id)}">
        <b>${escapeHtml(it.name)}</b><i>${it.kind === '인연' ? '인연' : '소지품'}${it.heirloom ? ' · 계승 중' : ''}</i>
      </button>`).join('')}</div>
    <p class="heirloom__status tiny" id="heirloom-status">${saved ? `지금 지정된 유물 — ${escapeHtml(saved.name)}` : '아직 고르지 않았습니다.'}</p>`;
  box.querySelectorAll('.heirloom__pick').forEach((btn) => {
    btn.addEventListener('click', () => chooseHeirloom(btn.dataset.item));
  });
}

function chooseHeirloom(id) {
  const item = (state.destiny.items || []).find((it) => it.id === id);
  if (!item) return;
  const ok = writeHeirloom(localStorage, item, state.date);
  const box = $('#end-heirloom');
  box?.querySelectorAll('.heirloom__pick').forEach((b) => b.classList.toggle('is-on', b.dataset.item === id));
  const status = $('#heirloom-status');
  if (status) status.textContent = ok
    ? `다음 생은 『${item.name}』과(와) 함께 시작합니다.`
    : '저장하지 못했습니다(시크릿 모드일 수 있습니다).';
  if (ok) {
    sfx.gain();
    toast(`계승 유물 지정 — ${item.name}`);
  }
}

function buildShareText(g, label, title, ach, grade, extra = {}) {
  const stats = STAT_KEYS.map((k) => `${STAT_LABEL[k]} ${state.stats[k]}`).join(' · ');
  const traits = state.destiny.traits.map((t) => t.name).join(' · ');
  const items = state.destiny.items.map((it) => it.name).join(' · ');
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
    extra.codex ? `도감 ${extra.codex.pct}%${extra.codex.title ? ` · ${extra.codex.title}` : ''}` : null,
    grade ? `나는 [${grade.label} · 상위 ${grade.pct}%]! 너는 어디까지 가나 해봐` : null,
    '#시대빙의 #10턴인생',
  ].filter(Boolean).join('\n');
}

/** 친구에게 보내는 도전장 한 줄 — 같은 날짜 링크와 함께 쓴다. */
function buildChallengeText(g, grade, codex, emoji = '') {
  const bit = grade ? `${grade.label} · 상위 ${grade.pct}%` : '중도 탈락';
  const codexBit = codex?.title ? ` (도감 ${codex.pct}% · ${codex.title})` : '';
  return `오늘의 시대빙의 [${g.era_title}] — 나는 [${bit}]${codexBit}! ${emoji} 너는 어디까지 가나 해봐`;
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
    note.textContent = `특성 ${s.traits}/${s.traitsTotal} · 소지품 ${s.items}/${s.itemsTotal} · 엔딩 ${s.endingKinds}/${s.endingKindsTotal}종`
      + (s.next ? ` · 다음 「${s.next.title}」까지 ${s.next.pct - s.pct}%p` : ' · 모두 모음');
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
    btn.textContent = on ? '나레이션 켜짐' : (narration.supported ? '나레이션 꺼짐' : '나레이션 불가');
    btn.classList.toggle('is-off', !on);
  };
  paint();
  btn.addEventListener('click', () => {
    if (!narration.supported) {
      toast('이 브라우저는 나레이션을 지원하지 않습니다');
      return;
    }
    const on = narration.toggle();
    paint();
    if (on) {
      narration.speak('나레이션을 켰습니다. 오늘의 시대와 선택의 결과를 읽어 드립니다.');
      toast('나레이션 켜짐');
    } else {
      toast('나레이션 꺼짐');
    }
  });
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
    if (on) toast('야생 모드 — 손실이 커지고 희귀 운명이 두 배로 나옵니다');
    else toast('일반 모드 — 손실과 확률이 원래대로 돌아갑니다');
  };
  normal.onclick = () => { sfx.tap(); setMode(false); };
  wild.onclick = () => { sfx.tap(); setMode(true); };
}

function paintArcadeNote() {
  const el = $('#arcade-note');
  if (!el) return;
  el.hidden = !state.arcade;
  if (state.arcade) {
    el.innerHTML = `<span class="charm__badge">아케이드 승리 부적</span> 오늘의 아케이드 1판을 끝냈습니다 — 시작 운 +${ARCADE_CHARM}`;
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
  const line = info.todayMarked
    ? '오늘 한 판을 마쳤습니다.'
    : `오늘 한 판이면 ${info.count + 1}일째${next && next.days === info.count + 1 ? ` · ${next.title}` : ''}.`;
  const bonus = info.bonus ? ` 시작 운 +${info.bonus}` : '';
  el.innerHTML = `<span class="streak-note__badge">${streakLine(info)}</span> ${escapeHtml(line)}${escapeHtml(bonus)}`;
}

/** 지난 생에서 넘긴 유물. 다음 판 1턴부터 소지품으로 들고 시작한다. */
function paintHeirloomNote() {
  const el = $('#heirloom-note');
  if (!el) return;
  const item = readHeirloom(localStorage);
  el.hidden = !item;
  if (!item) { el.innerHTML = ''; return; }
  el.innerHTML = `<span class="heirloom__badge">${heirloomBadge(item)}</span>`
    + `<span class="heirloom__sub">1턴부터 ${item.kind === '인연' ? '인연' : '소지품'}으로 들고 시작합니다. 이번 생이 끝나면 소모됩니다.</span>`;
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
  const text = `도감 — 특성 ${c.traits}/${c.traitsTotal} · 소지품 ${c.items}/${c.itemsTotal} · 엔딩 ${c.endingKinds}/${c.endingKindsTotal}종`;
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
      ? `다음 칭호 「${s.next.title}」까지 ${s.next.pct - s.pct}%p · ${s.got}/${s.total}칸`
      : `모든 칸을 모았습니다 · ${s.got}/${s.total}칸`;
  }
  return s;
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

  const traitGrid = TRAITS.map((t) => {
    const got = codex.traits[t.id];
    const r = traitRarity(t);
    if (got) {
      return `<li class="codex__cell is-got" data-rarity="${t.rarity}">
        <span class="codex__badge">${r.label}</span>
        <span class="codex__name">${escapeHtml(t.name)}</span>
        <span class="codex__sub">${escapeHtml(t.desc || '')}</span>
      </li>`;
    }
    return `<li class="codex__cell is-locked" data-rarity="${t.rarity}" tabindex="0" role="button" aria-expanded="false">
      <span class="codex__badge">${r.label}</span>
      <span class="codex__name">???</span>
      <span class="codex__sub">${escapeHtml(traitHint(t, { wild: state.wild }))}</span>
      <span class="codex__hint-more" hidden>${escapeHtml(effectText(t))}</span>
    </li>`;
  }).join('');

  const itemGrid = Object.entries(itemsByEra()).map(([era, items]) => {
    const cells = items.map((it) => {
      const got = codex.items[it.id];
      if (got) {
        return `<li class="codex__cell is-got">
          <span class="codex__badge">${it.kind}</span>
          <span class="codex__name">${escapeHtml(it.name)}</span>
          <span class="codex__sub">${escapeHtml(it.desc || '')}</span>
        </li>`;
      }
      return `<li class="codex__cell is-locked" tabindex="0" role="button" aria-expanded="false">
        <span class="codex__badge">${it.kind}</span>
        <span class="codex__name">???</span>
        <span class="codex__sub">${escapeHtml(itemHint(it, era))}</span>
        <span class="codex__hint-more" hidden>${escapeHtml(`태그 ${(it.tags || []).join(' · ')} · 판정 +${it.roll || 0}%p`)}</span>
      </li>`;
    }).join('');
    return `<p class="codex__group">${ERA_LABEL[era] || era}</p><ul class="codex__grid">${cells}</ul>`;
  }).join('');

  const endingRows = ENDING_KINDS.map((kind) => {
    const found = Object.entries(codex.endings)
      .filter(([key]) => endingKindOf(key) === kind)
      .sort((a, b) => String(b[1].at).localeCompare(String(a[1].at)));
    const unlocked = kinds.has(kind);
    const titles = found.slice(0, 2).map(([, e]) => escapeHtml(e.title)).join(' · ');
    return `<li class="codex__endingRow ${unlocked ? 'is-got' : 'is-locked'}">
      <span class="codex__badge">${ENDING_KIND_LABEL[kind]}</span>
      <b>${unlocked ? titles : '???'}</b>
      <span class="codex__sub">${escapeHtml(endingHint(kind, gd))}</span>
      ${found.length > 2 ? `<span class="codex__sub">외 ${found.length - 2}개 기록</span>` : ''}
    </li>`;
  }).join('');

  const ladder = MILESTONES.map((m) => {
    const on = s.pct >= m.pct;
    return `<span class="ladder__step ${on ? 'is-on' : ''}" data-pct="${m.pct}">
      <b>${m.glyph}</b><i>${m.pct}%</i><em>${m.title}</em></span>`;
  }).join('');

  $('#codex-body').innerHTML = `
    <div class="codex__prog">
      <div class="codexprog__head">
        <span class="codexprog__title" ${s.title ? '' : 'hidden'}>${s.title ? `${s.milestone.glyph} ${escapeHtml(s.title)}` : ''}</span>
        <span class="codexprog__label">수집률</span>
        <span class="codexprog__pct">${s.pct}%</span>
      </div>
      <div class="bar ${s.pct >= 70 ? 'is-gold' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.pct}"><i style="width:${s.pct}%"></i></div>
      <p class="tiny">${s.next ? `다음 칭호 「${s.next.title}」까지 ${s.next.pct - s.pct}%p · ${s.got}/${s.total}칸` : `모든 칸을 모았습니다 · ${s.got}/${s.total}칸`}</p>
      <div class="ladder">${ladder}</div>
    </div>
    <div class="codex__totals">
      <span><b>${s.traits}</b><i>/${s.traitsTotal}</i> 특성</span>
      <span><b>${s.items}</b><i>/${s.itemsTotal}</i> 소지품·인연</span>
      <span><b>${s.endingKinds}</b><i>/${s.endingKindsTotal}</i> 엔딩 종류</span>
    </div>
    <p class="codex__title">특성</p>
    <ul class="codex__grid">${traitGrid}</ul>
    <p class="codex__title">소지품 · 인연</p>
    ${itemGrid}
    <p class="codex__title">발견한 엔딩</p>
    <ul class="codex__endings">${endingRows}</ul>
    <p class="codex__foot">잠근 칸을 누르면 힌트가 한 줄 더 열립니다. 기록은 이 브라우저에만 남습니다.</p>
  `;
}

function itemsByEra() {
  return ITEM_PACKS;
}

/* --------------------------------- 소리 --------------------------------- */
function wireSound() {
  const btn = $('#btn-sound');
  if (!btn) return;
  const paint = () => {
    btn.setAttribute('aria-pressed', String(sfx.enabled));
    btn.textContent = sfx.enabled ? '소리 켜짐' : '소리 꺼짐';
  };
  paint();
  btn.addEventListener('click', () => {
    sfx.toggle();
    paint();
    if (sfx.enabled) sfx.tap();
  });
}

/* --------------------------------- 유틸 --------------------------------- */
let toastTimer = null;
function toast(message) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 2400);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
