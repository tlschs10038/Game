/**
 * app.js — 게임 상태기계와 화면 렌더링.
 * 시작 → 10턴 → (5턴 결산) → 엔딩/중도 탈락 → 결과 카드.
 */
import { SITE } from './config.js';
import { assignImages, evaluateCondition, pickEnding, applyChange, isDead } from './match-core.js';
import { sfx } from './sfx.js';
import { mountAds } from './ads.js';
import { mountFeedback } from './feedback.js';
import { drawResultCard, downloadCard, shareResult, copyText } from './share.js';

const $ = (sel) => document.querySelector(sel);
const STAT_LABEL = { health: '체력', wealth: '재산', luck: '운', reputation: '평판' };
const STAT_KEYS = ['health', 'wealth', 'luck', 'reputation'];
const ACH_KEY = 'sb.achievements';
const ENDING_LABEL = { legendary: '전설 엔딩', normal: '현실 엔딩', bad: '몰락 엔딩' };
const ENDING_COLOR = { legendary: '#a4402c', normal: '#3f6b60', bad: '#5a554b', gameover: '#5a554b' };

const state = {
  game: null,
  date: null,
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
};

/* --------------------------------- 부팅 --------------------------------- */
boot();

async function boot() {
  mountAds();
  mountFeedback($('#feedback'));
  wireSound();

  const params = new URLSearchParams(location.search);
  const wanted = params.get('date');

  try {
    const index = await fetch('data/index.json', { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    });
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

  const wrap = $('#start-stats');
  wrap.innerHTML = STAT_KEYS.map((k) => `
    <span class="mini"><b>${STAT_LABEL[k]}</b> ${g.starting_stats[k]}</span>
  `).join('');

  const unlocked = countAchievements();
  const note = $('#ach-note');
  if (note) {
    note.textContent = unlocked ? `해금한 히든 업적 ${unlocked}개` : '';
    note.hidden = !unlocked;
  }

  $('#btn-start').addEventListener('click', startGame, { once: true });
}

function startGame() {
  sfx.tap();
  const g = state.game.game_data;
  state.turn = 1;
  state.stats = { ...g.starting_stats };
  state.startStats = { ...g.starting_stats };
  state.tags = {};
  state.path = [];
  state.dead = false;
  state.ending = null;
  state.busy = false;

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

  const box = $('#choices');
  box.innerHTML = '';
  ev.choices.forEach((ch, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice';
    btn.dataset.index = String(i);
    btn.innerHTML = `<span class="choice__key">${String.fromCharCode(65 + i)}</span><span class="choice__label"></span>`;
    btn.querySelector('.choice__label').textContent = ch.label;
    btn.addEventListener('click', () => choose(i));
    box.appendChild(btn);
  });

  $('#outcome').hidden = true;
  $('#outcome').classList.remove('is-in');
  $('#deltas').innerHTML = '';
  state.busy = false;
  renderStats();
  $('#screen-play').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function choose(index) {
  if (state.busy) return;
  state.busy = true;

  const ev = state.game.game_data.events[state.turn - 1];
  const ch = ev.choices[index];
  const prev = { ...state.stats };

  state.stats = applyChange(state.stats, ch.stat_change);
  for (const t of ch.tags || []) state.tags[t] = (state.tags[t] || 0) + 1;
  state.path.push(ch.id || `${state.turn}${String.fromCharCode(65 + index)}`);
  state.dead = isDead(state.stats);

  document.querySelectorAll('.choice').forEach((b) => {
    b.disabled = true;
    b.classList.toggle('is-picked', Number(b.dataset.index) === index);
  });

  renderStats(prev);
  playDeltaSound(prev, state.stats);

  $('#outcome-text').textContent = ch.outcome_text;
  const deltas = $('#deltas');
  deltas.innerHTML = STAT_KEYS.filter((k) => state.stats[k] !== prev[k]).map((k) => {
    const d = state.stats[k] - prev[k];
    const sign = d > 0 ? '+' : '';
    return `<span class="chip ${d > 0 ? 'chip--up' : 'chip--down'}">${sign}${d} ${STAT_LABEL[k]}</span>`;
  }).join('');

  const outcome = $('#outcome');
  outcome.hidden = false;
  requestAnimationFrame(() => outcome.classList.add('is-in'));

  const next = $('#btn-next');
  next.textContent = state.dead || state.turn === 10 ? '결과 보기' : '다음';
  next.onclick = () => advance();
  next.focus({ preventScroll: true });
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
  const diff = STAT_KEYS.map((k) => state.stats[k] - state.startStats[k]);
  const changed = STAT_KEYS.filter((k, i) => diff[i] !== 0);

  $('#screen-play').hidden = true;
  const mid = $('#screen-mid');
  mid.hidden = false;

  const summary = changed.length
    ? changed.map((k) => {
      const d = state.stats[k] - state.startStats[k];
      return `<span class="chip ${d > 0 ? 'chip--up' : 'chip--down'}">${d > 0 ? '+' : ''}${d} ${STAT_LABEL[k]}</span>`;
    }).join('')
    : '<span class="chip">변화 없음</span>';

  $('#mid-body').innerHTML = `
    <p class="eyebrow">5턴 결산</p>
    <h2 class="mid__title">절반을 지났습니다</h2>
    <p class="mid__line">${g.era_title}에서 다섯 번의 선택.</p>
    <div class="deltas">${summary}</div>
    <p class="mid__hint">${state.stats.health <= 20 ? '체력이 얇습니다. 남은 다섯 턴은 몸을 먼저 보세요.' : state.stats.wealth <= 15 ? '재산이 바닥에 가깝습니다. 큰 지출은 피하는 편이 낫습니다.' : '아직 버틸 만합니다. 무엇을 남길지가 남았습니다.'}</p>
  `;

  mountAds(mid);
  $('#btn-mid-next').onclick = () => {
    sfx.tap();
    mid.hidden = true;
    $('#screen-play').hidden = false;
    renderTurn(6);
  };
  mid.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

/* ---------------------------------- 엔딩 ---------------------------------- */
function finish(kind) {
  const g = state.game.game_data;
  const survived = kind !== 'gameover';
  let endingKey = 'bad';
  let ending = g.endings.bad;

  if (survived) {
    endingKey = pickEnding(g.endings, { stats: state.stats, tags: state.tags });
    ending = g.endings[endingKey];
  }

  const achUnlocked = survived && evaluateCondition(g.secret_achievement.condition, {
    stats: state.stats, tags: state.tags,
  });
  if (achUnlocked) rememberAchievement(g.secret_achievement, state.date);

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

  const img = survived ? state.images?.endings[endingKey] : state.images?.endings.bad;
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
  };
  drawResultCard(cardCanvas, cardData);

  const shareText = buildShareText(g, label, title, achUnlocked ? ach.title : null);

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
    state.turn = 1;
    state.stats = { ...g.starting_stats };
    state.startStats = { ...g.starting_stats };
    state.tags = {};
    state.path = [];
    state.dead = false;
    $('#screen-start').hidden = true;
    $('#screen-play').hidden = false;
    buildStatRows();
    buildTicks();
    renderTurn(1);
  };

  mountAds(end);
  end.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function buildShareText(g, label, title, ach) {
  const stats = STAT_KEYS.map((k) => `${STAT_LABEL[k]} ${state.stats[k]}`).join(' · ');
  return [
    `${g.era_title}`,
    `${label} — ${title}`,
    stats,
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
