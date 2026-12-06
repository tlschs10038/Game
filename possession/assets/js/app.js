/**
 * app.js — 게임 상태기계와 화면 렌더링.
 * 시작(운명 뽑기) → 10턴(주사위 판정) → (5턴 결산) → 엔딩/중도 탈락 → 결과 카드 → 도감.
 */
import { SITE } from './config.js';
import { assignImages, evaluateCondition, applyChange, isDead } from './match-core.js';
import {
  TRAITS, ITEM_PACKS, traitOdds, traitRarity,
  rollTraitPair, startingStats, startingItem, traitBundle,
  successChance, resolveOutcome, acquireItemFor,
  finalBonuses, pickEndingKey, scoreTable, endingGrade,
  totalItemCount, makeRng,
} from './destiny.js';
import { sfx } from './sfx.js';
import { mountAds } from './ads.js';
import { mountFeedback } from './feedback.js';
import { drawResultCard, downloadCard, shareResult, copyText } from './share.js';

const $ = (sel) => document.querySelector(sel);
const STAT_LABEL = { health: '체력', wealth: '재산', luck: '운', reputation: '평판' };
const STAT_KEYS = ['health', 'wealth', 'luck', 'reputation'];
const ACH_KEY = 'sb.achievements';
const CODEX_KEY = 'sb.codex.v1';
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
};

/* --------------------------------- 부팅 --------------------------------- */
boot();

async function boot() {
  mountAds();
  mountFeedback($('#feedback'));
  wireSound();
  wireCodex();

  const params = new URLSearchParams(location.search);
  const wanted = params.get('date');
  state.seed = params.get('seed');
  if (state.seed) state.rng = makeRng(state.seed);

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

  if (!state.destiny.traits.length) state.destiny.traits = rollTraitPair(state.rng);
  renderTraits();

  const unlocked = countAchievements();
  const note = $('#ach-note');
  if (note) {
    note.textContent = unlocked ? `해금한 히든 업적 ${unlocked}개` : '';
    note.hidden = !unlocked;
  }
  paintCodexNote();

  const reroll = $('#btn-reroll');
  if (reroll) reroll.onclick = () => {
    sfx.pick();
    state.destiny.traits = rollTraitPair(state.rng);
    state.destiny.rerolls += 1;
    renderTraits(true);
  };
  const startBtn = $('#btn-start');
  startBtn.onclick = startGame;
}

function renderTraits(animate = false) {
  const g = state.game.game_data;
  const adj = startingStats(g, state.destiny.traits);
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

  const note = $('#reroll-note');
  if (note) {
    note.textContent = state.destiny.rerolls
      ? `${state.destiny.rerolls}번 다시 뽑았습니다 · 횟수 제한 없음`
      : '마음에 들지 않으면 몇 번이든 다시 뽑으세요.';
  }
}

function formatOdds(trait) {
  const pct = traitOdds(trait) * 100;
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
  state.stats = startingStats(g, state.destiny.traits);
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

  const ally = startingItem(g, state.destiny.traits);
  if (ally) state.destiny.items.push(ally);

  $('#screen-start').hidden = true;
  $('#screen-end').hidden = true;
  $('#screen-mid').hidden = true;
  $('#screen-play').hidden = false;
  $('#era-mini').textContent = g.era_title;

  buildStatRows();
  buildTicks();
  renderTurn(1);
}

/* --------------------------------- 게임 화면 ------------------------------ */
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
    }
  }
}

function checkContext() {
  return { stats: state.stats, traits: state.destiny.traits, items: state.destiny.items };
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
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice';
    btn.dataset.index = String(i);
    btn.innerHTML = `<span class="choice__key">${String.fromCharCode(65 + i)}</span><span class="choice__label"></span>`;
    btn.querySelector('.choice__label').textContent = ch.label;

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
      btn.setAttribute('aria-label', `${ch.label} — 성공 확률 ${chance.p}%`);
    }
    btn.addEventListener('click', () => choose(i));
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
  $('#btn-next').disabled = true;
  state.busy = false;
  renderStats();
  renderDestinyBar();
  $('#screen-play').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function renderDestinyBar() {
  const bar = $('#destiny-bar');
  if (!bar) return;
  const traits = state.destiny.traits.map((t) => {
    const r = traitRarity(t);
    return `<span class="pill pill--trait" data-rarity="${t.rarity}" title="${escapeHtml(r.label)} · ${escapeHtml(effectText(t))}">${escapeHtml(t.name)}</span>`;
  });
  const items = state.destiny.items.map((it) => `<span class="pill pill--item" title="${escapeHtml(it.desc || '')}">${it.kind === '인연' ? '인연' : '소지품'} · ${escapeHtml(it.name)}</span>`);
  bar.innerHTML = [...traits, ...items].join('');
  bar.dataset.count = String(state.destiny.items.length);
}

async function choose(index) {
  if (state.busy) return;
  state.busy = true;

  const ev = state.game.game_data.events[state.turn - 1];
  const ch = ev.choices[index];
  const ctx = checkContext();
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

  renderStats(prev);
  if (!got) playDeltaSound(prev, state.stats);

  $('#outcome-text').textContent = resolved.text;
  const deltas = $('#deltas');
  deltas.innerHTML = STAT_KEYS.filter((k) => state.stats[k] !== prev[k]).map((k) => {
    const d = state.stats[k] - prev[k];
    return `<span class="chip ${d > 0 ? 'chip--up' : 'chip--down'}">${signed(d)} ${STAT_LABEL[k]}</span>`;
  }).join('');

  renderDestinyBar();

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
  renderTurn(state.turn + 1);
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
    ...state.destiny.items.map((it) => `<span class="pill pill--item">${it.kind === '인연' ? '인연' : '소지품'} · ${escapeHtml(it.name)}</span>`),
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

  // 희귀도: 오늘 시대의 가능한 인생들 사이에서의 위치
  const score = STAT_KEYS.reduce((n, k) => n + state.stats[k], 0);
  if (!state.table) state.table = scoreTable(g, state.destiny.traits);
  const grade = survived ? endingGrade({ table: state.table, score, key: endingKey }) : null;

  const codex = rememberCodex({
    traits: state.destiny.traits,
    items: state.destiny.items,
    ending: survived ? { key: endingKey, title: ending.title, grade, date: state.date, eraTitle: g.era_title } : null,
  });

  sfx.end(survived ? endingKey : 'gameover');

  $('#screen-play').hidden = true;
  $('#screen-mid').hidden = true;
  const end = $('#screen-end');
  end.hidden = false;

  const label = survived ? ENDING_LABEL[endingKey] : '중도 탈락';
  const title = survived ? ending.title : '여기서 끝났습니다';
  const desc = survived ? ending.description : g.game_over_reason;
  const tone = survived ? endingKey : 'gameover';

  $('#end-kind').textContent = label;
  $('#end-kind').className = `eyebrow eyebrow--${tone}`;
  $('#end-title').textContent = title;
  $('#end-desc').textContent = desc;
  $('#end-desc').classList.toggle('is-go', !survived);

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
    ? `<p class="destiny__label">쥔 것</p><div class="destiny-bar">${state.destiny.traits.map((t) => `<span class="pill pill--trait" data-rarity="${t.rarity}">${escapeHtml(t.name)}</span>`).join('')}${state.destiny.items.map((it) => `<span class="pill pill--item">${it.kind === '인연' ? '인연' : '소지품'} · ${escapeHtml(it.name)}</span>`).join('')}</div>`
    : `<div class="destiny-bar">${state.destiny.traits.map((t) => `<span class="pill pill--trait" data-rarity="${t.rarity}">${escapeHtml(t.name)}</span>`).join('')}</div>`;
  $('#end-destiny').innerHTML = heldItems;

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
    codex: codexCounts(codex),
  };
  drawResultCard(cardCanvas, cardData);

  const shareText = buildShareText(g, label, title, achUnlocked ? ach.title : null, grade);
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

  $('#btn-retry').onclick = () => {
    sfx.tap();
    end.hidden = true;
    replay({ rerollTraits: false });
  };

  const rerollEnd = $('#btn-reroll-end');
  if (rerollEnd) rerollEnd.onclick = () => {
    sfx.pick();
    end.hidden = true;
    replay({ rerollTraits: true });
  };

  mountAds(end);
  end.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function replay({ rerollTraits }) {
  const g = state.game.game_data;
  if (rerollTraits) state.destiny.traits = rollTraitPair(state.rng);
  state.turn = 1;
  state.stats = startingStats(g, state.destiny.traits);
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
  const ally = startingItem(g, state.destiny.traits);
  if (ally) state.destiny.items.push(ally);
  $('#screen-start').hidden = true;
  $('#screen-play').hidden = false;
  $('#screen-mid').hidden = true;
  buildStatRows();
  buildTicks();
  renderTurn(1);
}

function buildShareText(g, label, title, ach, grade) {
  const stats = STAT_KEYS.map((k) => `${STAT_LABEL[k]} ${state.stats[k]}`).join(' · ');
  const traits = state.destiny.traits.map((t) => t.name).join(' · ');
  const items = state.destiny.items.map((it) => it.name).join(' · ');
  return [
    `${g.era_title}`,
    `${label} — ${title}${grade ? ` (${grade.label} · 상위 ${grade.pct}%)` : ''}`,
    stats,
    `운명: ${traits}`,
    items ? `쥔 것: ${items}` : null,
    ach ? `히든 업적: ${ach}` : null,
    '#시대빙의 #10턴인생',
  ].filter(Boolean).join('\n');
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

/* -------------------------------- 도감 저장 ------------------------------- */
function readCodex() {
  try {
    const raw = JSON.parse(localStorage.getItem(CODEX_KEY) || 'null');
    if (raw && raw.version === 1 && raw.traits && raw.items && raw.endings) return raw;
  } catch { /* noop */ }
  return { version: 1, traits: {}, items: {}, endings: {} };
}

function writeCodex(codex) {
  try { localStorage.setItem(CODEX_KEY, JSON.stringify(codex)); } catch { /* noop */ }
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
      at,
    };
  }
  writeCodex(codex);
  return codex;
}

function codexCounts(codex = readCodex()) {
  return {
    traits: Object.keys(codex.traits).length,
    traitsTotal: TRAITS.length,
    items: Object.keys(codex.items).length,
    itemsTotal: totalItemCount(),
    endings: Object.keys(codex.endings).length,
  };
}

function paintCodexNote(codex = readCodex()) {
  const c = codexCounts(codex);
  const text = `도감 — 특성 ${c.traits}/${c.traitsTotal} · 소지품 ${c.items}/${c.itemsTotal} · 엔딩 ${c.endings}`;
  const a = $('#codex-note');
  if (a) a.textContent = text;
  const b = $('#end-codex');
  if (b) b.textContent = text;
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
}

function renderCodex() {
  const codex = readCodex();
  const c = codexCounts(codex);
  const traitGrid = TRAITS.map((t) => {
    const got = codex.traits[t.id];
    const r = traitRarity(t);
    return `<li class="codex__cell ${got ? 'is-got' : 'is-locked'}" data-rarity="${t.rarity}">
      <span class="codex__badge">${r.label}</span>
      <span class="codex__name">${got ? escapeHtml(t.name) : '???'}</span>
      ${got ? `<span class="codex__sub">${escapeHtml(t.desc || '')}</span>` : `<span class="codex__sub">${formatOdds(t)}</span>`}
    </li>`;
  }).join('');

  const itemGrid = Object.entries(itemsByEra()).map(([era, items]) => {
    const cells = items.map((it) => {
      const got = codex.items[it.id];
      return `<li class="codex__cell ${got ? 'is-got' : 'is-locked'}">
        <span class="codex__badge">${it.kind}</span>
        <span class="codex__name">${got ? escapeHtml(it.name) : '???'}</span>
        <span class="codex__sub">${got ? escapeHtml(it.desc || '') : '미발견'}</span>
      </li>`;
    }).join('');
    return `<p class="codex__group">${ERA_LABEL[era] || era}</p><ul class="codex__grid">${cells}</ul>`;
  }).join('');

  const endings = Object.entries(codex.endings).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at)));
  const endingList = endings.length
    ? `<ul class="codex__endings">${endings.slice(0, 12).map(([, e]) => `
        <li><span class="codex__badge">${escapeHtml(e.grade || '')}</span>
        <b>${escapeHtml(e.title)}</b>
        <span class="codex__sub">${escapeHtml(e.eraTitle || '')} · ${escapeHtml(e.date)}${e.pct != null ? ` · 상위 ${e.pct}%` : ''}</span></li>`).join('')}</ul>`
    : '<p class="codex__sub">아직 발견한 엔딩이 없습니다. 한 판을 끝까지 넘겨 보세요.</p>';

  $('#codex-body').innerHTML = `
    <div class="codex__totals">
      <span><b>${c.traits}</b><i>/${c.traitsTotal}</i> 특성</span>
      <span><b>${c.items}</b><i>/${c.itemsTotal}</i> 소지품·인연</span>
      <span><b>${c.endings}</b> 엔딩</span>
    </div>
    <p class="codex__title">특성</p>
    <ul class="codex__grid">${traitGrid}</ul>
    <p class="codex__title">소지품 · 인연</p>
    ${itemGrid}
    <p class="codex__title">발견한 엔딩</p>
    ${endingList}
    <p class="codex__foot">기록은 이 브라우저에만 남습니다.</p>
  `;
}

const ERA_LABEL = {
  joseon: '조선',
  modern_korea: '근대·개화기',
  contemporary: '현대',
  sci_future: '미래',
  fantasy: '판타지',
  default: '기타',
};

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
