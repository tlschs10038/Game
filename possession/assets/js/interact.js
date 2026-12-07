/**
 * interact.js — 참여형 인터랙션 · 미니 퍼즐 (v10)
 *
 * 게임 JSON 의 `event.interactive`(또는 `event.minigame`) 하나로 화면 안의 사물을
 * 직접 만지고 조작하는 짧은 놀이를 띄운다. 규칙 값(성공 수치·아이템·flag)은 JSON 이 갖고,
 * 이 파일은 손맛(포인터 드래그·타이밍·진동·효과음)과 접근성(키보드·건너뛰기)만 담당한다.
 *
 * 타입 10종:
 *   mail_sort · drop_slot · key_turn · wipe_reveal · balance_timing
 *   cipher_dial · stamp_press · scale_balance · sequence_tap · ignite_hold
 *
 * 계약:
 *   mountActivity({ host, act, ui, lang, fast, onResolve }) → { destroy }
 *   onResolve({ tier: 'great'|'success'|'fail'|'skip', note, type })
 *   데이터가 없거나 타입을 모르면 즉시 skip 으로 끝나 게임이 멈추지 않는다.
 *
 * 외부 라이브러리 없음. Pointer Events + 키보드. DOM 만 쓴다.
 */
import { sfx } from './sfx.js';

export const ACTIVITY_TYPES = [
  'mail_sort', 'drop_slot', 'key_turn', 'wipe_reveal', 'balance_timing',
  'cipher_dial', 'stamp_press', 'scale_balance', 'sequence_tap', 'ignite_hold',
];

/** 이 턴에 참여형 인터랙션이 있는지 — 없으면 null (과거 10편은 늘 null). */
export const activityOf = (ev) => (ev && (ev.interactive || ev.minigame)) || null;
export const hasActivity = (ev) => !!activityOf(ev);

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const reduceMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const buzz = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* 무해 */ } };
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

/**
 * @param {object} opts
 * @param {HTMLElement} opts.host        무대 안의 빈 레이어(#activity)
 * @param {object} opts.act              event.interactive 데이터
 * @param {object} opts.ui               i18n 문자열 묶음
 * @param {(res:{tier:string,note?:string,type:string})=>void} opts.onResolve
 */
export function mountActivity({ host, act, ui, onResolve = () => {} }) {
  const type = act && act.type;
  const data = (act && act.data) || {};
  let done = false;
  const timers = new Set();
  let raf = 0;
  let destroyed = false;

  host.hidden = false;
  host.innerHTML = '';
  host.className = 'activity';
  host.dataset.type = type || 'none';

  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); if (!destroyed) fn(); }, ms);
    timers.add(id);
    return id;
  };
  const every = (fn, ms) => {
    const id = setInterval(() => { if (!destroyed) fn(); }, ms);
    timers.add(id);
    return id;
  };

  const card = el('div', 'act');
  card.dataset.type = type || 'none';

  const head = el('div', 'act__head');
  head.append(
    el('span', 'act__kicker', `${ui.kicker} · ${ui.kinds[type] || ui.kinds.unknown}`),
    el('span', 'act__mark', '✦'),
  );
  const prompt = el('p', 'act__prompt', act?.prompt || ui.prompts[type] || '');
  const stage = el('div', 'act__stage');
  const status = el('p', 'act__status', '');
  status.setAttribute('aria-live', 'polite');
  const hint = el('p', 'act__hint', act?.hint || ui.hints[type] || '');
  const foot = el('div', 'act__foot');
  const skip = el('button', 'act__skip', ui.skip);
  skip.type = 'button';
  foot.append(sprocket(), skip);
  card.append(head, prompt, stage, hint, status, foot);
  host.append(card);

  function sprocket() {
    const s = el('span', 'act__attempt', '');
    s.hidden = true;
    return s;
  }
  const attemptEl = foot.querySelector('.act__attempt');

  function say(msg) { status.textContent = msg || ''; }
  function attempt(n, total) {
    if (!attemptEl) return;
    attemptEl.hidden = !n;
    attemptEl.textContent = n ? ui.attempts.replace('{n}', String(n)).replace('{total}', String(total ?? '')) : '';
  }

  function stopAll() {
    for (const id of timers) { clearTimeout(id); clearInterval(id); }
    timers.clear();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function finish(tier, note = '') {
    if (done) return;
    done = true;
    stopAll();
    host.dataset.tier = tier;
    const flash = el('div', `act__flash act__flash--${tier}`);
    flash.append(el('b', '', ui.tiers[tier] || tier));
    if (note) flash.append(el('span', '', note));
    card.append(flash);
    if (tier === 'great') { sfx.gain(1.2); buzz([12, 36, 16]); }
    else if (tier === 'success') { sfx.unlockChime(); buzz(16); }
    else if (tier === 'fail') { sfx.lose(); buzz([26, 46, 26]); }
    else sfx.tap();
    later(() => { destroy(); onResolve({ tier, note, type }); }, tier === 'skip' ? 60 : reduceMotion() ? 240 : 740);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stopAll();
    if (host) { host.hidden = true; host.innerHTML = ''; host.className = 'activity'; delete host.dataset.type; delete host.dataset.tier; }
  }

  skip.addEventListener('click', () => finish('skip'));
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); finish('skip'); }
  });

  if (!type || !ACTIVITY_TYPES.includes(type)) {
    say(ui.unsupported || '');
    later(() => finish('skip'), 80);
    return { destroy };
  }

  const sayStart = (msg) => { if (!act?.hint) say(msg); };
  const ctx = { host, card, stage, data, say, sayStart, attempt, finish, later, every, reduce: reduceMotion(), ui, sfx, buzz };
  let engine = null;
  try {
    if (type === 'mail_sort' || type === 'drop_slot') engine = sortEngine(ctx);
    else if (type === 'key_turn') engine = keyEngine(ctx);
    else if (type === 'wipe_reveal') engine = wipeEngine(ctx);
    else if (type === 'balance_timing') engine = timingEngine(ctx);
    else if (type === 'cipher_dial') engine = cipherEngine(ctx);
    else if (type === 'stamp_press') engine = stampEngine(ctx);
    else if (type === 'scale_balance') engine = scaleEngine(ctx);
    else if (type === 'sequence_tap') engine = sequenceEngine(ctx);
    else if (type === 'ignite_hold') engine = igniteEngine(ctx);
  } catch (err) {
    console.warn('[interact]', err);
    say(ui.unsupported || '');
    later(() => finish('skip'), 120);
  }
  if (engine?.start) later(() => engine.start(), 60);
  return { destroy };
}

/* ============================ 1. 우편 분류 / 슬롯 ============================ */
function sortEngine(ctx) {
  const { stage, data, say, attempt, finish, ui, sfx, buzz, reduce } = ctx;
  const bins = Array.isArray(data.bins) ? data.bins : [];
  const cards = (Array.isArray(data.cards) ? data.cards : []).map((c, i) => ({ ...c, key: c.id || `c${i}` }));
  if (!bins.length || cards.length < 1) { finish('skip'); return null; }

  let selected = null;
  let mistakes = 0;
  let left = cards.length;

  const wrap = el('div', `act__sort act__sort--${data.variant || (ctx.card.dataset.type === 'drop_slot' ? 'slot' : 'bin')}`);
  const binRow = el('div', 'act__bins');
  const rack = el('div', 'act__rack');

  const binEls = new Map();
  for (const b of bins) {
    const node = el('button', 'abin');
    node.type = 'button';
    node.dataset.bin = b.id;
    node.setAttribute('aria-label', `${b.label}`);
    node.append(el('span', 'abin__icon', b.icon || '✉'), el('span', 'abin__label', b.label || b.id), el('span', 'abin__count', '0'));
    binEls.set(b.id, node);
    binRow.append(node);
  }

  const cardEls = new Map();
  for (const c of cards) {
    const node = el('button', 'acard');
    node.type = 'button';
    node.dataset.card = c.key;
    node.dataset.bin = c.bin;
    node.append(el('span', 'acard__label', c.label || ''), el('span', 'acard__note', c.note || ''));
    cardEls.set(c.key, node);
    rack.append(node);
  }
  wrap.append(binRow, rack);
  stage.append(wrap);

  function select(cardNode) {
    if (!cardNode || cardNode.classList.contains('is-gone')) return;
    selected = cardNode;
    for (const n of cardEls.values()) n.classList.toggle('is-sel', n === cardNode);
    say(ui.actSelected.replace('{label}', cardNode.querySelector('.acard__label')?.textContent || ''));
    sfx.pick();
    buzz(8);
  }

  function place(binId, cardNode = selected) {
    if (!cardNode || cardNode.classList.contains('is-gone') || !binEls.has(binId)) return;
    const ok = cardNode.dataset.bin === binId;
    const bin = binEls.get(binId);
    if (ok) {
      cardNode.classList.add('is-gone');
      cardNode.classList.remove('is-sel');
      if (selected === cardNode) selected = null;
      const n = Number(bin.querySelector('.abin__count').textContent || '0') + 1;
      bin.querySelector('.abin__count').textContent = String(n);
      bin.classList.add('is-fed');
      setTimeout(() => bin.classList.remove('is-fed'), 320);
      left -= 1;
      sfx.pick();
      buzz(10);
      say(ui.actRight || '');
      if (left <= 0) finish(mistakes === 0 ? 'great' : 'success');
    } else {
      mistakes += 1;
      cardNode.classList.remove('is-shake');
      void cardNode.offsetWidth;
      cardNode.classList.add('is-shake');
      bin.classList.add('is-wrong');
      setTimeout(() => bin.classList.remove('is-wrong'), 340);
      sfx.lose();
      buzz([16, 30, 16]);
      say(ui.actWrong || '');
      if (mistakes >= 3) finish('fail');
    }
    if (selected === cardNode && !ok) { /* keep selected for retry */ }
  }

  /* 포인터 드래그 (모바일 터치 · PC 마우스) — 짧게 누르면 선택, 끌면 놓는 곳에 */
  let drag = null;
  for (const node of cardEls.values()) {
    node.addEventListener('pointerdown', (e) => {
      if (node.classList.contains('is-gone')) return;
      if (e.button != null && e.button !== 0) return;
      node.setPointerCapture?.(e.pointerId);
      drag = { node, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, ghost: null };
    });
    node.addEventListener('pointermove', (e) => {
      if (!drag || drag.node !== node || e.pointerId !== drag.id) return;
      if (!drag.moved && dist(e.clientX, e.clientY, drag.x, drag.y) > 7) {
        drag.moved = true;
        drag.ghost = node.cloneNode(true);
        drag.ghost.classList.add('acard--ghost');
        drag.ghost.style.width = `${node.offsetWidth}px`;
        document.body.append(drag.ghost);
        node.classList.add('is-dragging');
      }
      if (drag.moved && drag.ghost) {
        drag.ghost.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%) rotate(-2deg)`;
        const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-bin]');
        for (const b of binEls.values()) b.classList.toggle('is-hot', b === hit);
      }
    });
    node.addEventListener('pointerup', (e) => {
      if (!drag || drag.node !== node || e.pointerId !== drag.id) return;
      const moved = drag.moved;
      const gx = e.clientX;
      const gy = e.clientY;
      drag.ghost?.remove();
      node.classList.remove('is-dragging');
      for (const b of binEls.values()) b.classList.remove('is-hot');
      drag = null;
      if (moved) {
        const hit = document.elementFromPoint(gx, gy)?.closest('[data-bin]');
        if (hit) { selected = node; place(hit.dataset.bin, node); }
      } else {
        select(node);
      }
    });
    node.addEventListener('pointercancel', () => {
      drag?.ghost?.remove();
      node.classList.remove('is-dragging');
      drag = null;
    });
  }

  for (const node of binEls.values()) {
    node.addEventListener('click', () => place(node.dataset.bin));
  }
  card.addEventListener('keydown', (e) => {
    if (!['Enter', ' '].includes(e.key)) return;
    const a = document.activeElement;
    if (a?.classList?.contains('acard')) { e.preventDefault(); select(a); }
    else if (a?.dataset?.bin) { e.preventDefault(); place(a.dataset.bin); }
  });

  return {
    start() {
      ctx.sayStart(ui.actSortHint || '');
      attempt(cards.length, cards.length);
      const t = setInterval(() => {
        if (ctx.host.hidden) return;
        attempt(left, cards.length);
      }, 300);
      ctx.later(() => clearInterval(t), 60000);
      if (!reduce) card.classList.add('is-live');
    },
  };
}

/* ================================ 2. 열쇠 돌리기 ================================ */
function keyEngine(ctx) {
  const { stage, data, say, finish, ui, sfx, buzz } = ctx;
  const started = performance.now();
  const wrap = el('div', 'act__lock');
  const plate = el('div', 'lock');
  plate.innerHTML = `
    <span class="lock__ring"></span>
    <span class="lock__hole" data-hole="1"></span>
    <span class="lock__key" data-key="1" role="button" tabindex="0" aria-label="${escapeAttr(data.keyLabel || ui.keyLabel || 'key')}">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="9" r="3.4"/><path d="M10 11.4l9 9M15.4 17.6l2-2"/></svg>
    </span>`;
  wrap.append(plate, el('p', 'act__cue', data.cue || ui.keyCue || ''));
  stage.append(wrap);

  const keyEl = plate.querySelector('[data-key]');
  const hole = plate.querySelector('[data-hole]');
  let inserted = false;
  let angle = 0;
  let holding = false;

  function insert() {
    if (inserted) return;
    inserted = true;
    keyEl.classList.add('is-in');
    plate.classList.add('is-keyed');
    say(ui.keyIn || '');
    sfx.pick();
    buzz(12);
    startTurn();
  }
  keyEl.addEventListener('click', insert);
  keyEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); insert(); } });

  let keyDrag = null;
  keyEl.addEventListener('pointerdown', (e) => {
    if (inserted) return;
    try { keyEl.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ }
    keyDrag = { x: e.clientX, y: e.clientY };
    ctx.host.dataset.kd = '1';
  });
  keyEl.addEventListener('pointermove', (e) => {
    if (!keyDrag || inserted) return;
    const r = hole.getBoundingClientRect();
    const d = dist(e.clientX, e.clientY, r.left + r.width / 2, r.top + r.height / 2);
    ctx.host.dataset.kdist = d.toFixed(0);
    ctx.host.dataset.kmv = String((Number(ctx.host.dataset.kmv) || 0) + 1);
    if (d < 64) insert();
  });
  keyEl.addEventListener('pointerup', () => { keyDrag = null; });

  function startTurn() {
    const knob = el('button', 'lock__knob');
    knob.type = 'button';
    knob.setAttribute('aria-label', ui.keyTurn || 'turn');
    knob.innerHTML = '<span></span>';
    plate.append(knob);
    let dragStart = null;
    let last = null;
    const rotate = (deg) => {
      angle = clamp(angle + deg, 0, 92);
      keyEl.style.setProperty('--deg', `${angle}deg`);
      knob.style.setProperty('--turn', `${angle}deg`);
      if (deg) { sfx.text(); buzz(3); }
      if (angle >= 90) open();
    };
    knob.addEventListener('pointerdown', (e) => {
      knob.setPointerCapture?.(e.pointerId);
      const r = plate.getBoundingClientRect();
      last = { x: e.clientX, y: e.clientY, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      dragStart = last;
    });
    knob.addEventListener('pointermove', (e) => {
      if (!last) return;
      const a1 = Math.atan2(last.y - last.cy, last.x - last.cx);
      const a2 = Math.atan2(e.clientY - last.cy, e.clientX - last.cx);
      let d = (a2 - a1) * (180 / Math.PI);
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      if (Math.abs(d) < 120) rotate(d);
      last = { ...last, x: e.clientX, y: e.clientY };
    });
    knob.addEventListener('pointerup', () => { last = null; });
    knob.addEventListener('pointercancel', () => { last = null; });
    // 키보드: Enter/Space 를 누르고 있으면 조금씩 돌아간다.
    const hold = (on) => {
      holding = on;
      if (on) tick();
    };
    let raf = 0;
    const tick = () => {
      if (!holding || ctx.host.hidden || angle >= 90) return;
      rotate(4);
      raf = requestAnimationFrame(tick);
    };
    knob.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hold(true); } });
    knob.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') hold(false); });
    knob.addEventListener('blur', () => hold(false));
    // 손가락·마우스만으로도: 손잡이를 누를 때마다 30°씩 (세 번이면 열린다)
    knob.addEventListener('click', () => { if (angle < 90) rotate(30); });
    ctx.host.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (angle < 90) rotate(6); }
    });
    knob.focus({ preventScroll: true });
  }

  function open() {
    if (ctx.card.classList.contains('is-open')) return;
    ctx.card.classList.add('is-open');
    plate.classList.add('is-open');
    const secs = (performance.now() - started) / 1000;
    const tier = secs < 8 ? 'great' : secs < 16 ? 'success' : 'fail';
    setTimeout(() => finish(tier, tier === 'fail' ? ui.keySlow : ''), 380);
  }

  return { start() { ctx.sayStart(ui.keyHint || ''); } };
}

/* ================================ 3. 문질러 확인 ================================ */
function wipeEngine(ctx) {
  const { stage, data, say, finish, ui, sfx, buzz, reduce, every } = ctx;
  const text = data.text || '';
  const cover = data.cover || 'ink';
  const wrap = el('div', `act__wipe act__wipe--${cover}`);
  const sheet = el('div', 'act__sheet');
  const secret = el('p', 'act__secret', text);
  const canvas = el('canvas', 'act__cover');
  canvas.setAttribute('aria-label', data.coverLabel || ui.wipeLabel || 'wipe');
  canvas.tabIndex = 0;
  wrap.append(sheet);
  sheet.append(secret, canvas);
  stage.append(wrap);

  const c2d = canvas.getContext('2d');
  let w = 0; let h = 0; let cleared = 0; let done = false;
  let brush = { x: 0.5, y: 0.5 };

  function paint() {
    const rect = sheet.getBoundingClientRect();
    w = Math.max(120, Math.round(rect.width));
    h = Math.max(90, Math.round(rect.height));
    const dpr = 1; // 덮개는 저해상도로 충분 — 소프트웨어 렌더에서 큰 캔버스는 부담만 크다
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    c2d.globalCompositeOperation = 'source-over';
    const base = cover === 'snow' ? '#e8e4da' : cover === 'mud' ? '#6d5b46' : '#2c3238';
    c2d.fillStyle = base;
    c2d.fillRect(0, 0, w, h);
    // 얼룩 — 같은 데이터는 같은 얼룩(시드 고정)
    let seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < 90; i++) {
      const r = 3 + rnd() * 16;
      c2d.beginPath();
      c2d.fillStyle = cover === 'snow'
        ? `rgba(255,255,255,${0.06 + rnd() * 0.14})`
        : `rgba(0,0,0,${0.05 + rnd() * 0.16})`;
      c2d.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2);
      c2d.fill();
    }
  }

  function erase(x, y, radius = 26) {
    if (done) return;
    c2d.globalCompositeOperation = 'destination-out';
    c2d.globalAlpha = 1;
    c2d.fillStyle = '#000';
    c2d.beginPath();
    c2d.arc(x * w, y * h, radius, 0, Math.PI * 2);
    c2d.fill();
    c2d.globalCompositeOperation = 'source-over';
    if (reduce) check();
  }

  function check() {
    if (done || !w) return;
    try {
      const dataImg = c2d.getImageData(0, 0, canvas.width, canvas.height).data;
      let clear = 0;
      let total = 0;
      for (let i = 3; i < dataImg.length; i += 4 * 40) { total++; if (dataImg[i] < 24) clear++; }
      cleared = total ? clear / total : 0;
    } catch { cleared = Math.max(cleared, 0.5); }
    ctx.host.dataset.cleared = cleared.toFixed(2);
    if (cleared > 0.3) secret.classList.add('is-on');
    if (cleared >= 0.62) reveal();
  }

  function reveal() {
    if (done) return;
    done = true;
    canvas.style.transition = 'opacity .5s ease';
    canvas.style.opacity = '0';
    secret.classList.add('is-on');
    sfx.unlockChime();
    buzz([10, 30, 14]);
    const tier = cleared >= 0.88 ? 'great' : 'success';
    setTimeout(() => finish(tier), 420);
  }

  let dragging = false;
  const toLocal = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) };
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    dragging = true;
    const p = toLocal(e);
    erase(p.x, p.y, 30);
    sfx.text();
    buzz(4);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const p = toLocal(e);
    erase(p.x, p.y, 30);
    check();
  });
  canvas.addEventListener('pointerup', () => { dragging = false; check(); });
  canvas.addEventListener('pointercancel', () => { dragging = false; });
  canvas.addEventListener('keydown', (e) => {
    const step = 0.06;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); erase(brush.x, brush.y, 34); check(); buzz(4); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); brush.x = clamp(brush.x - step, 0, 1); moveBrush(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); brush.x = clamp(brush.x + step, 0, 1); moveBrush(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); brush.y = clamp(brush.y - step, 0, 1); moveBrush(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); brush.y = clamp(brush.y + step, 0, 1); moveBrush(); }
  });
  function moveBrush() {
    const dot = wrap.querySelector('.act__brush');
    if (!dot) return;
    dot.style.left = `${brush.x * 100}%`;
    dot.style.top = `${brush.y * 100}%`;
  }

  return {
    start() {
      paint();
      const dot = el('span', 'act__brush');
      wrap.append(dot);
      moveBrush();
      ctx.sayStart(ui.wipeHint || '');
      canvas.focus?.({ preventScroll: true });
      const t = every(check, 420);
      ctx.later(() => clearInterval(t), 60000);
    },
  };
}

/* ================================ 4. 타이밍 게이지 ================================ */
function timingEngine(ctx) {
  const { stage, data, say, attempt, finish, ui, sfx, buzz, reduce } = ctx;
  const target = clamp(Number.isFinite(data.target) ? data.target : 0.55, 0.15, 0.85);
  const span = clamp(Number.isFinite(data.span) ? data.span : 0.13, 0.05, 0.3);
  const gold = Math.max(0.035, span * 0.34);
  const period = Number.isFinite(data.period) ? data.period : 2200;

  const wrap = el('div', 'act__timing');
  const track = el('div', 'act__track');
  const zone = el('span', 'act__zone');
  const goldEl = el('span', 'act__zoneGold');
  const marker = el('span', 'act__marker');
  const foot = el('div', 'act__timingFoot');
  const tap = el('button', 'act__tap', data.tapLabel || ui.tapStop || '');
  tap.type = 'button';
  zone.style.left = `${(target - span) * 100}%`;
  zone.style.width = `${span * 200}%`;
  goldEl.style.left = `${(target - gold) * 100}%`;
  goldEl.style.width = `${gold * 200}%`;
  track.append(zone, goldEl, marker);
  wrap.append(track, foot);
  foot.append(tap);
  stage.append(wrap);

  let pos = 0;
  let tries = 2;
  let running = true;
  const t0 = performance.now();
  const speed = reduce ? 0.55 : 1;

  const loop = () => {
    if (!running || ctx.host.hidden) return;
    const t = (performance.now() - t0) / (period / speed);
    const tri = t % 2;
    pos = tri <= 1 ? tri * 0.92 + 0.04 : (2 - tri) * 0.92 + 0.04;
    marker.style.left = `${pos * 100}%`;
    rafId = requestAnimationFrame(loop);
  };
  let rafId = requestAnimationFrame(loop);

  function stop() {
    if (!running) return;
    const d = Math.abs(pos - target);
    if (d <= gold) { running = false; cancelAnimationFrame(rafId); hit('great'); return; }
    if (d <= span) { running = false; cancelAnimationFrame(rafId); hit('success'); return; }
    tries -= 1;
    sfx.lose();
    buzz([16, 26, 16]);
    marker.classList.add('is-miss');
    setTimeout(() => marker.classList.remove('is-miss'), 300);
    if (tries <= 0) { running = false; cancelAnimationFrame(rafId); finish('fail'); return; }
    say(ui.tapAgain || '');
    attempt(tries, 2);
  }
  function hit(tier) {
    marker.classList.add(tier === 'great' ? 'is-gold' : 'is-good');
    sfx.diceLand(tier);
    buzz(tier === 'great' ? [12, 30, 12] : 14);
    setTimeout(() => finish(tier), 300);
  }

  tap.addEventListener('click', stop);
  card_key(track, stop);
  function card_key(node, fn) {
    node.tabIndex = 0;
    node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } });
  }

  return {
    start() {
      ctx.sayStart(ui.tapStop || '');
      attempt(tries, 2);
      tap.focus({ preventScroll: true });
    },
  };
}

/* ================================ 5. 자물쇠 다이얼 ================================ */
function cipherEngine(ctx) {
  const { stage, data, say, attempt, finish, ui, sfx, buzz } = ctx;
  const answer = String(data.answer ?? '000').replace(/\D/g, '').slice(0, 3).padStart(3, '0');
  const digits = [0, 0, 0];
  let tries = 3;

  const wrap = el('div', 'act__cipher');
  const clue = el('p', 'act__clue', data.clue ? `${ui.clueLabel} ${data.clue}` : '');
  if (data.clue) clue.classList.add('is-on');
  const wheels = el('div', 'act__wheels');
  const digitEls = [];
  for (let i = 0; i < 3; i++) {
    const w = el('div', 'wheel');
    const up = el('button', 'wheel__btn wheel__btn--up', '▲');
    up.type = 'button';
    up.setAttribute('aria-label', ui.digitUp || 'up');
    const val = el('span', 'wheel__val', '0');
    const down = el('button', 'wheel__btn wheel__btn--down', '▼');
    down.type = 'button';
    down.setAttribute('aria-label', ui.digitDown || 'down');
    w.append(up, val, down);
    wheels.append(w);
    digitEls.push(val);
    const bump = (d) => { digits[i] = (digits[i] + d + 10) % 10; val.textContent = String(digits[i]); sfx.text(); };
    up.addEventListener('click', () => bump(1));
    down.addEventListener('click', () => bump(-1));
    w.tabIndex = 0;
    w.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); }
    });
  }
  const dial = el('button', 'act__dial', ui.tryOpen || '');
  dial.type = 'button';
  wrap.append(clue, wheels, dial);
  stage.append(wrap);

  function tryOpen() {
    const got = digits.join('');
    if (got === answer) {
      wheels.classList.add('is-open');
      sfx.unlockChime();
      buzz([12, 30, 12]);
      finish(tries >= 3 ? 'great' : 'success');
      return;
    }
    tries -= 1;
    wrap.classList.remove('is-wrong');
    void wrap.offsetWidth;
    wrap.classList.add('is-wrong');
    sfx.lose();
    buzz([18, 30, 18]);
    say(ui.cipherWrong || '');
    if (tries <= 0) { say(ui.cipherJammed || ''); finish('fail'); return; }
    attempt(tries, 3);
  }
  dial.addEventListener('click', tryOpen);
  dial.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tryOpen(); } });

  return {
    start() {
      ctx.sayStart(ui.cipherHint || '');
      attempt(tries, 3);
      dial.focus({ preventScroll: true });
    },
  };
}

/* ================================ 6. 관인 찍기 ================================ */
function stampEngine(ctx) {
  const { stage, data, say, finish, ui, sfx, buzz } = ctx;
  const wrap = el('div', 'act__stamp');
  const doc = el('div', 'act__doc');
  const target = el('span', 'act__target', data.targetLabel || '◎');
  const stamp = el('div', 'act__stamper', data.stampLabel || ui.stampLabel || '');
  stamp.tabIndex = 0;
  stamp.setAttribute('role', 'button');
  const power = el('div', 'act__power');
  const meter = el('div', 'act__powerMeter');
  const bar = el('div', 'act__powerBar');
  const pressBtn = el('button', 'act__press', data.pressLabel || ui.pressHold || '');
  pressBtn.type = 'button';
  meter.append(bar);
  power.append(meter, pressBtn);
  const targetX = Number.isFinite(data.x) ? data.x : 0.62;
  const targetY = Number.isFinite(data.y) ? data.y : 0.46;
  target.style.left = `${targetX * 100}%`;
  target.style.top = `${targetY * 100}%`;
  doc.append(target, stamp);
  wrap.append(doc, power);
  stage.append(wrap);

  let pos = { x: 0.3, y: 0.72 };
  let pressing = false;
  let t0 = 0;
  let level = 0;
  let done = false;

  function place() {
    stamp.style.left = `${pos.x * 100}%`;
    stamp.style.top = `${pos.y * 100}%`;
  }
  place();

  let drag = null;
  // 도장은 끌어서 옮긴다(마우스·터치). 문서 아무 곳을 눌러도 그 자리로 간다.
  stamp.addEventListener('pointerdown', (e) => {
    if (e.button != null && e.button !== 0) return;
    stamp.setPointerCapture?.(e.pointerId);
    drag = { id: e.pointerId };
  });
  doc.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = doc.getBoundingClientRect();
    pos = { x: clamp((e.clientX - r.left) / r.width, 0.06, 0.94), y: clamp((e.clientY - r.top) / r.height, 0.08, 0.92) };
    place();
  });
  doc.addEventListener('pointerup', () => { drag = null; });
  doc.addEventListener('pointercancel', () => { drag = null; });
  stamp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!pressing) startPress(); return; }
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const step = 0.05;
      if (e.key === 'ArrowLeft') pos.x = clamp(pos.x - step, 0.06, 0.94);
      if (e.key === 'ArrowRight') pos.x = clamp(pos.x + step, 0.06, 0.94);
      if (e.key === 'ArrowUp') pos.y = clamp(pos.y - step, 0.08, 0.92);
      if (e.key === 'ArrowDown') pos.y = clamp(pos.y + step, 0.08, 0.92);
      place();
    }
  });
  stamp.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') endPress(); });
  pressBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); pressBtn.setPointerCapture?.(e.pointerId); startPress(); });
  pressBtn.addEventListener('pointerup', endPress);
  pressBtn.addEventListener('pointercancel', endPress);
  pressBtn.addEventListener('pointerleave', () => { if (pressing) endPress(); });
  pressBtn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!pressing) startPress(); } });
  pressBtn.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') endPress(); });

  function startPress() {
    if (done || pressing) return;
    pressing = true;
    t0 = performance.now();
    level = 0;
    stamp.classList.add('is-pressing');
    const tick = () => {
      if (!pressing || done) return;
      const t = (performance.now() - t0) / 1200;
      level = t % 2 <= 1 ? t * 100 : (2 - t) * 100; // 0→100→0 반복
      bar.style.width = `${level}%`;
      bar.dataset.zone = level >= 58 && level <= 88 ? 'on' : 'off';
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function endPress() {
    if (!pressing || done) return;
    pressing = false;
    stamp.classList.remove('is-pressing');
    const r = doc.getBoundingClientRect();
    const d = dist(pos.x * r.width, pos.y * r.height, targetX * r.width, targetY * r.height) / r.width;
    const inBand = level >= 55 && level <= 90;
    stamp.classList.add('is-hit');
    bar.dataset.zone = 'off';
    if (d < 0.045 && level >= 60 && level <= 85) { done = true; sfx.diceLand('great'); buzz([12, 30, 12]); setTimeout(() => finish('great'), 260); }
    else if (d < 0.09 && inBand) { done = true; sfx.diceLand('success'); buzz(14); setTimeout(() => finish('success'), 260); }
    else {
      doc.classList.add('is-smear');
      sfx.lose(); buzz([20, 30, 20]);
      setTimeout(() => finish('fail'), 320);
    }
  }

  return {
    start() {
      ctx.sayStart(ui.stampHint || '');
      stamp.focus({ preventScroll: true });
    },
  };
}

/* ================================ 7. 저울 맞추기 ================================ */
function scaleEngine(ctx) {
  const { stage, data, say, attempt, finish, ui, sfx, buzz } = ctx;
  const left = Number.isFinite(data.left) ? data.left : 7;
  const weights = (Array.isArray(data.weights) && data.weights.length ? data.weights : [5, 3, 2, 1]).map(Number);
  const tolerance = Number.isFinite(data.tolerance) ? data.tolerance : 0.5;
  let moves = Number.isFinite(data.moves) ? data.moves : 6;
  let right = 0;

  const wrap = el('div', 'act__scale');
  const beam = el('div', 'act__beam');
  const panL = el('div', 'act__pan act__pan--l');
  const panR = el('div', 'act__pan act__pan--r');
  const beamBar = el('div', 'act__beamBar');
  panL.append(el('b', '', String(left)), el('span', '', data.leftLabel || ui.leftLabel || ''));
  panR.append(el('b', 'act__panVal', '0'), el('span', '', data.rightLabel || ui.rightLabel || ''));
  beam.append(panL, beamBar, panR);
  const rack = el('div', 'act__weights');
  wrap.append(beam, rack);
  stage.append(wrap);

  const chips = [];
  weights.forEach((w, i) => {
    const b = el('button', 'wchip', String(w));
    b.type = 'button';
    b.dataset.w = String(w);
    b.addEventListener('click', () => toggle(b, w));
    chips.push(b);
    rack.append(b);
  });
  const confirm = el('button', 'act__dial act__confirm', ui.confirm || '');
  confirm.type = 'button';
  wrap.append(confirm);

  function toggle(b, w) {
    if (moves <= 0 || b.disabled) return;
    const on = !b.classList.contains('is-on');
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
    right += on ? w : -w;
    moves -= 1;
    sfx.pick();
    buzz(6);
    panR.querySelector('.act__panVal').textContent = String(right);
    tilt();
    attempt(moves, moves + 1);
    if (moves <= 0 && Math.abs(right - left) > tolerance) {
      say(ui.scaleOut || '');
      setTimeout(() => finish('fail'), 300);
    }
  }
  function tilt() {
    const diff = clamp((right - left) * 2.4, -13, 13);
    beamBar.style.transform = `rotate(${diff}deg)`;
    wrap.dataset.balance = Math.abs(right - left) < 0.001 ? 'exact' : Math.abs(right - left) <= tolerance ? 'near' : 'off';
  }
  function check() {
    const d = Math.abs(right - left);
    if (d < 0.001) { finish('great'); return; }
    if (d <= tolerance) { finish('success'); return; }
    say(ui.scaleWrong || '');
    sfx.lose();
    buzz([16, 26, 16]);
    if (moves <= 0) finish('fail');
  }
  confirm.addEventListener('click', check);
  confirm.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); check(); } });

  return {
    start() {
      ctx.sayStart(ui.scaleHint || '');
      tilt();
      attempt(moves, moves + 1);
      confirm.focus({ preventScroll: true });
    },
  };
}

/* ================================ 8. 신호 순서 ================================ */
function sequenceEngine(ctx) {
  const { stage, data, say, attempt, finish, ui, sfx, buzz } = ctx;
  const rounds = (Array.isArray(data.rounds) && data.rounds.length ? data.rounds : [[0, 2], [1, 3, 0]])
    .map((r) => r.map((n) => clamp(Number(n) || 0, 0, 3)));
  const pads = el('div', 'act__pads');
  const padEls = [];
  for (let i = 0; i < 4; i++) {
    const p = el('button', 'pad');
    p.type = 'button';
    p.dataset.pad = String(i);
    p.setAttribute('aria-label', `${i + 1}`);
    p.append(el('span', '', String(i + 1)));
    padEls.push(p);
    pads.append(p);
  }
  const row = el('div', 'act__padsRow');
  row.append(pads);
  stage.append(row);

  let round = 0;
  let seq = rounds[0];
  let step = 0;
  let mistakes = 0;
  let phase = 'show';
  const timers = [];

  function flash(i, ms = 320) {
    const p = padEls[i];
    if (!p) return;
    p.classList.add('is-on');
    sfx.text();
    timers.push(setTimeout(() => p.classList.remove('is-on'), ms));
  }
  function show() {
    phase = 'show';
    ctx.host.dataset.phase = 'show';
    step = 0;
    seq = rounds[round];
    if (round === 0) ctx.sayStart(ui.seqWatch || ''); else say(ui.seqWatch || '');
    attempt(rounds.length - round, rounds.length);
    seq.forEach((n, i) => timers.push(setTimeout(() => flash(n, 340), 380 + i * 520)));
    timers.push(setTimeout(() => { phase = 'input'; ctx.host.dataset.phase = 'input'; say(ui.seqNow || ''); }, 380 + seq.length * 520 + 120));
  }
  function tap(i) {
    if (phase !== 'input') return;
    flash(i, 180);
    buzz(6);
    if (seq[step] !== i) {
      mistakes += 1;
      sfx.lose();
      buzz([18, 30, 18]);
      row.classList.remove('is-wrong');
      void row.offsetWidth;
      row.classList.add('is-wrong');
      if (mistakes >= 2) { phase = 'end'; finish('fail'); return; }
      say(ui.seqWrong || '');
      setTimeout(show, 620);
      return;
    }
    step += 1;
    if (step >= seq.length) {
      phase = 'wait';
      if (round + 1 >= rounds.length) {
        sfx.unlockChime();
        finish(mistakes === 0 ? 'great' : 'success');
      } else {
        round += 1;
        say(ui.seqLonger || '');
        setTimeout(show, 520);
      }
    }
  }
  padEls.forEach((p, i) => p.addEventListener('click', () => tap(i)));
  ctx.host.addEventListener('keydown', (e) => {
    if (phase !== 'input') return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4) { e.preventDefault(); tap(n - 1); }
  });

  return {
    start() {
      show();
      padEls[0].focus({ preventScroll: true });
    },
  };
}

/* ================================ 9. 불 붙이기 ================================ */
function igniteEngine(ctx) {
  const { stage, data, say, finish, ui, sfx, buzz } = ctx;
  const total = Number.isFinite(data.seconds) ? data.seconds : 12;
  const gusts = clamp(Number.isFinite(data.gusts) ? data.gusts : 3, 1, 6);
  const wrap = el('div', 'act__fire');
  const lamp = el('div', 'act__lamp');
  const flame = el('span', 'act__flame');
  const match = el('div', 'act__match', data.matchLabel || ui.matchLabel || '');
  match.tabIndex = 0;
  match.setAttribute('role', 'button');
  lamp.append(flame);
  const meter = el('div', 'act__meter');
  const fill = el('div', 'act__meterFill');
  meter.append(fill);
  wrap.append(lamp, meter, match);
  stage.append(wrap);

  let heat = 0;
  let holding = false;
  let t = 0;
  let lit = false;
  let gustLeft = gusts;
  let gustAt = 0;

  const start = performance.now();
  let last = start;
  const loop = () => {
    if (lit || ctx.host.hidden) return;
    const now = performance.now();
    t = (now - start) / 1000;
    const dt = Math.min(0.06, (now - last) / 1000);
    last = now;
    heat += (holding ? 62 : -48) * dt; // 프레임이 아니라 시간에 비례 — 기기 성능과 무관
    // 돌풍: 일정 간격마다 열을 크게 깎는다(화면에 표시).
    if (now > gustAt && gustLeft > 0) {
      gustAt = now + 1500 + Math.random() * 800;
      gustLeft -= 1;
      const gust = el('span', 'act__gust', '');
      const sx = 15 + Math.random() * 70;
      gust.style.left = `${sx}%`;
      wrap.append(gust);
      setTimeout(() => gust.remove(), 900);
      heat -= holding ? 14 : 6;
      sfx.whoosh?.();
      buzz(10);
    }
    heat = clamp(heat, 0, 100);
    fill.style.width = `${heat}%`;
    wrap.dataset.heat = heat > 72 ? 'hot' : heat > 34 ? 'warm' : 'cold';
    ctx.host.dataset.heat = heat.toFixed(0);
    if (t > total) { lit = true; finish('fail', ui.fireOut || ''); return; }
    if (heat >= 100) { lit = true; light(); return; }
    requestAnimationFrame(loop);
  };
  function light() {
    flame.classList.add('is-on');
    lamp.classList.add('is-lit');
    sfx.gain(1.4);
    buzz([12, 30, 12]);
    const tier = t <= total * 0.55 ? 'great' : 'success';
    setTimeout(() => finish(tier), 420);
  }
  function hold(on) {
    holding = on;
    match.classList.toggle('is-hold', on);
  }
  match.addEventListener('pointerdown', (e) => { e.preventDefault(); match.setPointerCapture?.(e.pointerId); hold(true); });
  match.addEventListener('pointerup', () => hold(false));
  match.addEventListener('pointercancel', () => hold(false));
  match.addEventListener('pointerleave', () => { if (holding) hold(false); });
  match.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hold(true); } });
  match.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') hold(false); });
  match.addEventListener('blur', () => hold(false));

  return {
    start() {
      ctx.sayStart(ui.fireHint || '');
      match.focus({ preventScroll: true });
      requestAnimationFrame(loop);
    },
  };
}

function escapeAttr(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
