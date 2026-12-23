/**
 * v13.js — 3D 단서 조사 · 손전등 탐색 · 수첩/증거 제시 · 분기 지도 · 로비.
 *
 * app.js 의 상태·화면과 붙어 도는 UI 묶음. 무대(3D)는 stage.js 가 맡고,
 * 이 파일은 "무엇을 언제 보여 줄지"만 결정한다.
 */
import { t, pick, itemName, itemDesc, kindLabel, traitName, traitDesc } from './i18n.js';
import { posterFor } from './era-art.js';
import {
  cluesFor, scanFor, evidenceFor, evidenceMatches, setBonus, setProgress, completedSets,
} from './clues.js';

const $ = (sel) => document.querySelector(sel);
const STAT_LABEL = () => ({
  health: t('stat.health'), wealth: t('stat.wealth'), luck: t('stat.luck'), reputation: t('stat.reputation'),
});

/**
 * @param {object} api app.js 쪽 접점
 */
export function createExtras(api) {
  const {
    state, toast, escapeHtml, applyChange, renderStats, sfx, noteClue, addClue,
  } = api;

  const STAT = () => STAT_LABEL();

  /* ------------------------------ 손전등 탐색 ------------------------------ */
  const scan = {
    init(spots) {
      const host = $('#scan');
      const traces = $('#scan-traces');
      if (!host || !traces || !state.stage) return false;
      if (!state.stage.startScan(spots)) return false;
      traces.innerHTML = spots.map((s) => `<span class="scan__trace" data-spot="${escapeHtml(s.id)}">${escapeHtml(s.glyph || '✦')}</span>`).join('');
      host.hidden = false;
      host.classList.remove('is-done');
      this.total = spots.length;
      this.found = 0;
      this.updateCount();
      const hint = $('#scan-hint');
      if (hint) hint.textContent = t('scan.hint');
      const skip = $('#scan-skip');
      if (skip) skip.textContent = t('scan.skip');
      state.stage.onScanMove = (p, positions) => this.paint(p, positions);
      state.scanActive = true;
      return true;
    },
    paint(pointer, positions) {
      const host = $('#scan');
      if (!host) return;
      host.style.setProperty('--sx', `${pointer.x}px`);
      host.style.setProperty('--sy', `${pointer.y}px`);
      for (const p of positions) {
        const el = $(`#scan-traces .scan__trace[data-spot="${p.id}"]`);
        if (!el || p.x == null) continue;
        el.style.left = `${p.x}px`;
        el.style.top = `${p.y}px`;
        if (p.found) el.classList.add('is-found');
      }
      // 포인터가 흔적 가까이 오면 드러난다.
      for (const p of positions) {
        if (p.found || p.x == null) continue;
        const d = Math.hypot(p.x - pointer.x, p.y - pointer.y);
        if (d < 92 && state.stage.markScanFound(p.id)) {
          this.found += 1;
          this.updateCount();
          api.haptic?.(14);
          sfx?.unlockChime?.();
          const el = $(`#scan-traces .scan__trace[data-spot="${p.id}"]`);
          el?.classList.add('is-found');
          const line = t(`scan.${p.id}.line`);
          if (line && line !== `scan.${p.id}.line`) toast(line, { type: 'trophy', icon: '🔦' });
          if (this.found >= this.total) {
            const hint = $('#scan-hint');
            if (hint) hint.textContent = t('scan.done');
            setTimeout(() => this.stop(), 900);
          }
        }
      }
    },
    updateCount() {
      const el = $('#scan-count');
      if (el) el.textContent = `${this.found}/${this.total}`;
    },
    stop() {
      const host = $('#scan');
      if (host) {
        host.classList.add('is-done');
        setTimeout(() => { host.hidden = true; host.classList.remove('is-done'); }, 620);
      }
      state.stage?.stopScan?.();
      state.stage && (state.stage.onScanMove = null);
      state.scanActive = false;
    },
  };

  /* ------------------------------ 3D 단서 조사 ------------------------------ */
  const clues = {
    setup(list) {
      if (!state.stage) return;
      state.stage.setClues(list || []);
      if (list?.length && !state.clueHintShown) {
        state.clueHintShown = true;
        setTimeout(() => toast(t('clue.hint'), { icon: '✦' }), 1400);
      }
    },
    open(id) {
      const found = state.clues.find((c) => c.id === id);
      if (!found || found.done) { this.close(); return; }
      found.done = true;
      state.stage?.probeClue(id);
      state.stage?.markClueFound(id);
      api.haptic?.(22);
      sfx?.unlockChime?.();
      const stats = found.stat || {};
      const before = { ...state.stats };
      const bits = [];
      for (const [k, v] of Object.entries(stats)) {
        if (!v) continue;
        bits.push(`${STAT()[k]} ${v > 0 ? '+' : ''}${v}`);
      }
      state.stats = applyChange(state.stats, stats);
      renderStats(before);
      noteClue?.(found);
      const card = $('#clue-card');
      if (!card) return;
      $('#clue-kicker').textContent = t(found.kind === 'look' ? 'clue.kickerLook' : 'clue.kicker');
      $('#clue-title').textContent = t(`clue.${id}.title`);
      $('#clue-line').textContent = t(`clue.${id}.line`);
      $('#clue-bonus').textContent = bits.length ? t('clue.bonus', { stats: bits.join(' · ') }) : '';
      $('#clue-close').textContent = t('clue.close');
      card.hidden = false;
      state.clueOpen = id;
      document.querySelector('#screen-play')?.classList.add('is-inspecting');
      api.paintDestiny?.();
    },
    close() {
      const card = $('#clue-card');
      if (card) card.hidden = true;
      document.querySelector('#screen-play')?.classList.remove('is-inspecting');
      state.clueOpen = null;
      state.stage?.releaseProbe();
    },
  };

  /* ------------------------------ 수첩 · 증거 제시 ------------------------------ */
  const inv = {
    open(mode = 'view') {
      const host = $('#inv');
      const body = $('#inv-body');
      if (!host || !body) return;
      state.invMode = mode;
      $('#inv-kicker').textContent = t('inv.kicker');
      $('#inv-title').textContent = t('inv.title');
      $('#inv-close').textContent = t('inv.close');
      const note = $('#inv-note');
      if (note) {
        note.hidden = mode !== 'evidence';
        note.textContent = mode === 'evidence' ? t('inv.pick') : '';
      }
      host.classList.toggle('is-picking', mode === 'evidence');
      body.innerHTML = this.html(mode);
      host.hidden = false;
      document.documentElement.classList.add('is-sheet');
      body.querySelectorAll('[data-pick]').forEach((el) => {
        el.addEventListener('click', () => api.pickEvidence?.(el.dataset.pick));
      });
    },
    close() {
      const host = $('#inv');
      if (host) host.hidden = true;
      state.invMode = null;
      document.documentElement.classList.remove('is-sheet');
    },
    html(mode) {
      const rows = [];
      const items = state.destiny?.items || [];
      if (items.length) {
        rows.push(`<div class="inv__group"><h3>${escapeHtml(t('inv.items'))}</h3>${items.map((it) => `
          <button class="inv__row" type="button" data-pick="${escapeHtml(it.id)}">
            <span class="inv__glyph">${it.kind === '인연' ? '🤝' : '🎒'}</span>
            <span><b>${escapeHtml(itemName(it))}</b><i>${escapeHtml(itemDesc(it))}</i>
            <em>${escapeHtml(kindLabel(it.kind))}${it.heirloom ? ` · ${pick('계승 유물', 'heirloom')}` : ''}</em></span>
          </button>`).join('')}</div>`);
      }
      const cluesHad = state.foundClues || [];
      if (cluesHad.length) {
        rows.push(`<div class="inv__group"><h3>${escapeHtml(t('inv.clues'))}</h3>${cluesHad.map((c) => `
          <button class="inv__row" type="button" data-pick="${escapeHtml(c.flag || c.id)}">
            <span class="inv__glyph">${escapeHtml(c.glyph || '✦')}</span>
            <span><b>${escapeHtml(t(`clue.${c.id}.title`))}</b><i>${escapeHtml(t(`clue.${c.id}.line`))}</i>
            <em>${escapeHtml(t('inv.fromClue'))}</em></span>
          </button>`).join('')}</div>`);
      }
      const traits = state.destiny?.traits || [];
      if (traits.length) {
        rows.push(`<div class="inv__group"><h3>${escapeHtml(t('inv.traits'))}</h3>${traits.map((tr) => `
          <div class="inv__row"><span class="inv__glyph">✦</span>
          <span><b>${escapeHtml(traitName(tr))}</b><i>${escapeHtml(traitDesc(tr))}</i></span></div>`).join('')}</div>`);
      }
      if (!rows.length) rows.push(`<p class="inv__empty">${escapeHtml(t('inv.empty'))}</p>`);
      return rows.join('');
    },
  };

  const evidence = {
    show(cfg) {
      state.evidence = cfg;
      state.evidenceUsed = false;
      const btn = $('#btn-evidence');
      if (!btn) return;
      btn.hidden = !cfg;
      btn.textContent = t('evidence.btn');
      const note = $('#evidence-note');
      if (note) { note.hidden = true; note.textContent = ''; }
    },
    open() {
      if (!state.evidence || state.evidenceUsed) {
        if (state.evidenceUsed) toast(t('evidence.once'));
        return;
      }
      inv.open('evidence');
    },
    pick(id) {
      const cfg = state.evidence;
      if (!cfg) return;
      inv.close();
      state.evidenceUsed = true;
      const ok = evidenceMatches(cfg, id);
      const note = $('#evidence-note');
      const btn = $('#btn-evidence');
      if (btn) btn.hidden = true;
      if (ok) {
        const before = { ...state.stats };
        state.stats = applyChange(state.stats, cfg.stat || {});
        renderStats(before);
        if (cfg.flag) state.flags[cfg.flag] = true;
        sfx?.gain?.();
        if (note) {
          note.hidden = false;
          note.classList.add('is-ok');
          note.textContent = t('evidence.ok');
        }
        toast(t('evidence.ok'), { type: 'trophy', icon: '🖋', title: t('evidence.btn') });
        api.paintDestiny?.();
      } else {
        if (note) {
          note.hidden = false;
          note.classList.remove('is-ok');
          note.textContent = t('evidence.no');
        }
        toast(t('evidence.no'));
      }
    },
  };

  /* ------------------------------ 분기 지도 ------------------------------ */
  const map = {
    render(ending, survived) {
      const host = $('#end-map');
      if (!host) return;
      const turns = state.turns || [];
      if (!turns.length) { host.hidden = true; return; }
      const rows = turns.map((tn) => {
        const ev = state.game.game_data.events[tn.turn - 1] || {};
        const alts = (ev.choices || []).filter((c) => c.label !== tn.label).slice(0, 2);
        const canResume = survived && tn.turn > 1 && tn.turn < state.game.game_data.events.length;
        return `<li class="endmap__node${tn.dead ? ' is-dead' : ''}">
          <p class="endmap__turn">${escapeHtml(pick(`${tn.turn}장`, `Scene ${tn.turn}`))}${ev.scene ? ` · ${escapeHtml(ev.scene)}` : ''}</p>
          <p class="endmap__pick">${escapeHtml(tn.label || '')}</p>
          ${alts.length ? `<p class="endmap__alt">${escapeHtml(t('endmap.alt'))}: ${alts.map((a) => escapeHtml(a.label)).join(' / ')}</p>` : ''}
          ${canResume ? `<button class="endmap__resume" type="button" data-resume="${tn.turn}">${escapeHtml(t('endmap.resume'))}</button>` : ''}
        </li>`;
      });
      host.innerHTML = `<p class="endmap__label">${escapeHtml(t('endmap.label'))}</p><ol class="endmap__list">${rows.join('')}</ol>`;
      host.hidden = false;
      host.querySelectorAll('[data-resume]').forEach((el) => {
        el.addEventListener('click', () => api.resumeFrom?.(Number(el.dataset.resume)));
      });
    },
  };

  /* ------------------------------ 로비 ------------------------------ */
  const lobby = {
    render(index, current, game) {
      const meta = $('#lobby-meta');
      if (meta) {
        const gd = game?.game_data || {};
        const endings = 3 + (gd.hidden_ending ? 1 : 0);
        const scenes = gd.events?.length || 10;
        meta.innerHTML = `<span>${escapeHtml(t('lobby.today'))} <b>${escapeHtml(gd.era_title || '')}</b></span>`
          + `<span><em>${scenes} ${pick('장면', 'scenes')} · ${endings} ${pick('엔딩', 'endings')}</em></span>`;
      }
      const strip = $('#lobby-strip');
      if (strip && index?.games) {
        const others = index.games.filter((g) => g.date !== current).slice(0, 6);
        strip.innerHTML = others.map((g) => `
          <a class="lobby__ep" href="?date=${encodeURIComponent(g.date)}">
            <i>${escapeHtml(g.date.replace(/-/g, '.'))}</i>
            <b>${escapeHtml(g.era_title || '')}</b>
          </a>`).join('');
        strip.hidden = !others.length;
      }
      eps.render(index, current);
    },
  };

  /* ------------------------- 전체 이야기 고르기 ------------------------- */
  /** 끝까지 살아 본 날짜 — streak 저장소가 그대로 기록한다(그 하루를 끝내야 적힌다). */
  function playedDates() {
    try {
      const raw = localStorage.getItem('da.streak.v1');
      const days = raw ? JSON.parse(raw)?.days : null;
      return new Set(Array.isArray(days) ? days : []);
    } catch {
      return new Set();
    }
  }

  /* 아카이브 분류 — index.json 의 category 키와 1:1. 이름만 언어별로 바꾼다. */
  const EPS_CATS = [
    { key: 'all', ko: '전체', en: 'All' },
    { key: 'classic', ko: '고전·전통', en: 'Classics' },
    { key: 'modern', ko: '근현대·격동기', en: 'Modern Turmoil' },
    { key: 'everyday', ko: '오늘·직장', en: 'Work & Now' },
    { key: 'mystery', ko: '미스터리·SF', en: 'Mystery & SF' },
  ];
  const catLabel = (key) => {
    const c = EPS_CATS.find((x) => x.key === key);
    return c ? pick(c.ko, c.en) : pick('이야기', 'Story');
  };

  const eps = {
    total: 0,
    filter: 'all',
    render(index, current) {
      const games = index?.games || [];
      this.games = games;
      this.current = current; // 이번 렌더의 '오늘' — apply() 가 카드 상태를 다시 그릴 때 쓴다.
      if (!EPS_CATS.some((c) => c.key === this.filter)) this.filter = 'all';
      const list = $('#eps-list');
      const count = $('#ep-count');
      this.total = games.length;
      if (count) count.textContent = String(games.length);
      const totalEl = $('#eps-total');
      if (totalEl) totalEl.textContent = String(games.length);
      const lead = $('#eps-lead');
      if (lead) lead.textContent = t('eps.lead', { n: Math.max(0, games.length - 1) });
      const open = $('#btn-all-eps');
      if (open) {
        open.setAttribute('aria-label', t('eps.openLabel', { n: games.length }));
        const label = open.querySelector('.ep-open__label');
        if (label) {
          label.innerHTML = pick(
            `전체 이야기 <span id="ep-count">${games.length}</span>편 고르기`,
            `All stories <span id="ep-count">${games.length}</span>`,
          );
        }
        const sub = open.querySelector('.ep-open__sub');
        if (sub) sub.textContent = t('eps.openSub');
      }
      const kicker = $('#eps-modal .eps__kicker');
      if (kicker) kicker.textContent = t('eps.kicker');
      const title = $('#eps-title');
      if (title) {
        title.innerHTML = pick(
          `전체 이야기 <b id="eps-total">${games.length}</b>편`,
          `All <b id="eps-total">${games.length}</b> stories`,
        );
      }
      const note = $('#eps-modal .eps__note');
      if (note) note.textContent = t('eps.note');
      if (!list) return;
      list.setAttribute('aria-label', pick('에피소드 아카이브', 'Story archive'));
      const played = playedDates();
      // 지금 보고 있는 판(한국어 / en/)을 그대로 이어 가도록 — 상대경로는 <base> 때문에 언어를 잃는다.
      const here = location.pathname.replace(/index\.html$/, '');

      // 달·주차 묶음 — 최신 주를 맨 위에 두고 펼친 채로 시작한다.
      const groups = [];
      const byKey = new Map();
      for (const g of games) {
        const key = g.week || g.date.slice(0, 7);
        if (!byKey.has(key)) {
          const row = { key, label: g.week_label || g.date.slice(0, 7), items: [] };
          byKey.set(key, row);
          groups.push(row);
        }
        byKey.get(key).items.push(g);
      }
      const newestKey = groups[0]?.key;

      const chips = EPS_CATS.map((c) => {
        const n = c.key === 'all' ? games.length : games.filter((g) => g.category === c.key).length;
        return `<button class="eps__chip" type="button" role="tab" data-cat="${c.key}" aria-selected="${c.key === this.filter}">`
          + `<span>${escapeHtml(pick(c.ko, c.en))}</span><b>${n}</b></button>`;
      }).join('');

      const sections = groups.map((grp) => {
        const cards = grp.items.map((g) => {
          const isToday = g.date === current;
          const done = played.has(g.date);
          const state = isToday ? t('eps.badgeToday') : done ? t('eps.badgeDone') : t('eps.badgeTodo');
          const scls = isToday ? ' is-today' : done ? ' is-done' : '';
          const kw = Array.isArray(g.keywords) && g.keywords.length ? g.keywords[0] : '';
          return `<a class="epscard${isToday ? ' is-today' : ''}" href="${here}?date=${encodeURIComponent(g.date)}&from=eps" data-date="${escapeHtml(g.date)}" data-cat="${escapeHtml(g.category || 'everyday')}">`
            + '<span class="epscard__art">'
            + `<img src="${escapeHtml(posterFor(g))}?d=${encodeURIComponent(g.date)}" alt="" width="320" height="180" loading="lazy" decoding="async">`
            + `<span class="epscard__cat">${escapeHtml(catLabel(g.category))}</span>`
            + `<span class="epscard__state${scls}">${escapeHtml(state)}</span>`
            + '</span>'
            + '<span class="epscard__body">'
            + `<b class="epscard__title">${escapeHtml(g.era_title || g.page_title || g.date)}</b>`
            + `<i class="epscard__meta">${escapeHtml(g.date.replace(/-/g, '.'))}${kw ? ' · ' + escapeHtml(kw) : ''}</i>`
            + '</span></a>';
        }).join('');
        return `<details class="eps__group" data-group="${escapeHtml(grp.key)}"${grp.key === newestKey ? ' open' : ''}>`
          + `<summary class="eps__grouphead">`
          + `<span class="eps__grouptitle">${escapeHtml(grp.label)}</span>`
          + `<span class="eps__groupn" data-total="${grp.items.length}">${grp.items.length}</span>`
          + '<svg class="eps__chev" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 9l6 6 6-6"/></svg>'
          + '</summary>'
          + `<div class="eps__grid">${cards}</div>`
          + '</details>';
      }).join('');

      list.innerHTML = `<div class="eps__chips" role="tablist" aria-label="${escapeHtml(pick('이야기 분류', 'Story categories'))}">${chips}</div>`
        + `<div class="eps__groups">${sections}</div>`
        + `<p class="eps__empty" hidden>${escapeHtml(pick('이 분류에는 아직 이야기가 없습니다.', 'No stories in this shelf yet.'))}</p>`;

      list.querySelectorAll('.eps__chip').forEach((el) => {
        el.addEventListener('click', () => {
          this.filter = el.dataset.cat;
          this.apply(true);
          sfx?.tap?.();
        });
      });
      this.newestKey = newestKey;
      this.apply(true);
    },
    /**
     * 고른 분류만 남기고, 남은 카드가 없는 주차는 접어 숨긴다.
     * resetOpen=true 이면 분류를 바꾼 것이므로 펼침 상태도 다시 정한다
     *  — 전체: 최신 주만 펼침 / 분류: 걸린 주 전부 펼침.
     */
    apply(resetOpen = false) {
      const list = $('#eps-list');
      if (!list) return;
      list.querySelectorAll('.eps__chip').forEach((el) => {
        const on = el.dataset.cat === this.filter;
        el.classList.toggle('is-on', on);
        el.setAttribute('aria-selected', String(on));
      });
      let shown = 0;
      list.querySelectorAll('.epscard').forEach((card) => {
        const on = this.filter === 'all' || card.dataset.cat === this.filter;
        card.hidden = !on;
        if (on) shown++;
      });
      list.querySelectorAll('.eps__group').forEach((grp) => {
        const cards = [...grp.querySelectorAll('.epscard')];
        const visible = cards.filter((c) => !c.hidden).length;
        const n = grp.querySelector('.eps__groupn');
        if (n) n.textContent = String(visible);
        const any = visible > 0;
        grp.hidden = !any;
        if (!resetOpen || !any) return;
        // 분류를 고르면 걸린 주차는 펼쳐서 바로 보이게 한다. 전체는 최신 주만 펼침.
        grp.open = this.filter === 'all' ? grp.dataset.group === this.newestKey : true;
      });
      const empty = list.querySelector('.eps__empty');
      if (empty) empty.hidden = shown > 0;
      const lead = $('#eps-lead');
      if (lead) {
        lead.textContent = this.filter === 'all'
          ? t('eps.lead', { n: Math.max(0, this.total - 1) })
          : pick(`${catLabel(this.filter)} ${shown}편 · 달·주차별로 묶어 봅니다`,
                 `${catLabel(this.filter)} · ${shown} ${shown === 1 ? 'story' : 'stories'}, grouped by month and week`);
      }
      const totalEl = $('#eps-total');
      if (totalEl) totalEl.textContent = String(shown);
    },
    open() {
      const host = $('#eps-modal');
      if (!host) return;
      host.hidden = false;
      document.body.classList.add('is-eps');
      sfx?.tap?.();
      const first = host.querySelector('.epscard');
      setTimeout(() => (first || host.querySelector('.eps__close'))?.focus?.({ preventScroll: true }), 60);
    },
    close() {
      const host = $('#eps-modal');
      if (!host || host.hidden) return;
      host.hidden = true;
      document.body.classList.remove('is-eps');
      $('#btn-all-eps')?.focus?.({ preventScroll: true });
    },
  };

  /* ---------------------- 세트 — 도감 화면 보강 ---------------------- */
  const sets = {
    bonus() { return setBonus(api.readCodex?.() || {}); },
    html(codex) {
      const rows = setProgress(codex || {});
      const done = completedSets(codex || {});
      if (!rows.length) return '';
      return `<div class="inv__group"><h3>${escapeHtml(t('set.label'))}</h3>`
        + rows.map((r) => {
          const label = t(`set.${r.id}`);
          const line = r.done ? t('set.done', { bonus: fmtBonus(done.find((d) => d.id === r.id)?.bonus) }) : t('set.locked', { have: r.have, total: r.total });
          const lore = r.done ? `<em>${escapeHtml(t(`set.${r.id}.lore`))}</em>` : '';
          return `<div class="inv__row"><span class="inv__glyph">${r.done ? '◆' : '◇'}</span>
            <span><b>${escapeHtml(label)}</b><i>${escapeHtml(line)}</i>${lore}</span></div>`;
        }).join('') + '</div>';
    },
  };

  const fmtBonus = (bonus) => {
    if (!bonus) return '';
    const s = STAT();
    return Object.entries(bonus).map(([k, v]) => `${s[k] || k} +${v}`).join(' · ');
  };

  /* --------------------------- 자정 카운트다운 --------------------------- */
  const countdown = {
    timer: 0,
    start() {
      const els = ['#lobby-countdown', '#end-countdown'].map((sel) => $(sel)).filter(Boolean);
      if (!els.length) return;
      const tick = () => {
        const now = new Date();
        // 한국 시간 자정까지 남은 시간
        const kst = new Date(now.getTime() + 9 * 3600 * 1000);
        const next = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() + 1);
        const left = Math.max(0, next - kst.getTime());
        const h = String(Math.floor(left / 3600000)).padStart(2, '0');
        const m = String(Math.floor((left % 3600000) / 60000)).padStart(2, '0');
        const sec = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
        const text = t('countdown', { time: `${h}:${m}:${sec}` });
        for (const el of els) {
          if (!el) continue;
          el.hidden = false;
          el.textContent = text;
        }
      };
      tick();
      clearInterval(this.timer);
      this.timer = setInterval(tick, 1000);
    },
  };

  /* --------------------------- 한 번에 공유 --------------------------- */
  const share = {
    text(data) {
      const parts = [];
      parts.push(`『${pick('살아본 적 없는 오늘', 'An Unlived Today')}』 ${t('share.tease', { ending: data.ending || '' })}`);
      if (data.grade) parts.push(`${data.grade}${data.percent ? ` · ${data.percent}` : ''}`);
      if (data.clueTotal) parts.push(t('share.found', { found: data.clueFound, total: data.clueTotal }));
      if (data.emoji) parts.push(data.emoji);
      return parts.join('\n');
    },
    async run(data) {
      const text = this.text(data);
      const url = data.url || location.href;
      api.haptic?.(18);
      try {
        if (navigator.share) {
          await navigator.share({ text, url });
          return 'shared';
        }
      } catch { /* 사용자가 취소했거나 미지원 */ }
      const ok = await api.copyText?.(`${text}\n${url}`);
      toast(ok ? t('card.shareOk') : t('card.shareFail'));
      return ok ? 'copied' : 'failed';
    },
  };

  /* ------------------------------ 배선 ------------------------------ */
  function wire() {
    $('#btn-all-eps')?.addEventListener('click', () => eps.open());
    $('#eps-modal')?.querySelectorAll('[data-close-eps]').forEach((el) => {
      el.addEventListener('click', () => eps.close());
    });
    $('#inv-close')?.addEventListener('click', () => inv.close());
    $('#inv')?.addEventListener('click', (e) => { if (e.target?.id === 'inv') inv.close(); });
    $('#btn-inv')?.addEventListener('click', () => { sfx?.tap?.(); inv.open('view'); });
    $('#clue-close')?.addEventListener('click', () => clues.close());
    $('#scan-skip')?.addEventListener('click', () => scan.stop());
    $('#btn-evidence')?.addEventListener('click', () => { sfx?.tap?.(); evidence.open(); });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!$('#eps-modal')?.hidden) { eps.close(); e.stopPropagation(); }
      else if (!$('#inv')?.hidden) { inv.close(); e.stopPropagation(); }
      else if (!$('#clue-card')?.hidden) { clues.close(); e.stopPropagation(); }
    });
    api.state.stage?.onClueTap?.((id) => clues.open(id));
  }

  /** 화면이 처음 뜰 때 자정 카운트다운을 건다. */
  function boot() {
    countdown.start();
  }

  return { scan, clues, inv, evidence, map, lobby, eps, sets, countdown, share, wire, boot, fmtBonus };
}
