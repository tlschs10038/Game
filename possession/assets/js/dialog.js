/**
 * dialog.js — 비주얼 노벨 대화창.
 *
 *  · 긴 문장을 1~2줄 단위 '비트'로 쪼개어 타이핑한다(한글 조합 중에도 안전).
 *  · 탭 한 번 = 타이핑 즉시 완성, 한 번 더 = 다음 비트. '건너뛰기'는 선택지까지.
 *  · 결과 문장은 자동으로 넘어가고, 상황 문장은 손가락을 기다린다.
 *  · 화면에는 항상 한 비트만 보여 준다 — 글 부담을 없애는 것이 목적이다.
 */
import { sfx } from './sfx.js';

const BEAT_MAX = 42;

/** 문장을 대화 비트로 자른다. 너무 길면 쉼표·접속부에서 한 번 더 나눈다. */
export function splitBeats(text, max = BEAT_MAX) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  // 문장 단위 1차 분리 (마침표·물음표·느낌표 뒤 공백)
  const sentences = clean.match(/[^.!?。]+[.!?。]?/g)?.map((s) => s.trim()).filter(Boolean) || [clean];
  const out = [];
  for (const s of sentences) {
    if (s.length <= max) { out.push(s); continue; }
    // 쉼표·연결어미 기준 2차 분리
    let rest = s;
    while (rest.length > max) {
      let cut = -1;
      const window = rest.slice(0, max + 6);
      const marks = [...window.matchAll(/[,，·—]|고 |며 |지만 |는데 |서 |야 /g)];
      if (marks.length) cut = marks[marks.length - 1].index + marks[marks.length - 1][0].length;
      if (cut < 8) cut = max;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) out.push(rest);
  }
  return out.filter(Boolean);
}

/** 화자 태그 — 데이터에 화자가 없으므로 '내레이션 / 당신 / 결과'만 정직하게 쓴다. */
export function tagFor(kind, text = '') {
  if (kind === 'result') return '결과';
  if (/^["“'].+["”']$/.test(text.trim())) return '누군가';
  return kind === 'npc' ? '낯선 사람' : '내레이션';
}

export class Dialog {
  constructor({ box, textEl, tagEl, cueEl, skipEl, onDone }) {
    this.box = box;
    this.textEl = textEl;
    this.tagEl = tagEl;
    this.cueEl = cueEl;
    this.skipEl = skipEl;
    this.onDone = onDone;
    this.beats = [];
    this.i = 0;
    this.chars = 0;
    this.shown = 0;
    this.typing = false;
    this.finished = true;
    this.auto = false;
    this._timer = 0;
    this._autoTimer = 0;
    this._last = 0;
    this._soundAt = 0;
    this._doneOnce = false;
    this.speed = 1;

    box?.addEventListener('click', (e) => {
      if (e.target.closest('#dlg-skip')) return;
      this.tap();
    });
    box?.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.tap(); }
    });
    skipEl?.addEventListener('click', (e) => { e.stopPropagation(); this.skipAll(); });
  }

  /**
   * @param {{tag?:string, text:string}[]} beats
   * @param {{auto?:boolean, onDone?:Function}} opts
   */
  play(beats, { auto = false, onDone = null } = {}) {
    this.stopTimers();
    this.beats = (beats || []).filter((b) => b && b.text);
    this.i = 0;
    this.auto = auto;
    this.onDone = onDone || this.onDone;
    this._doneOnce = false;
    this.box?.classList.add('is-on');
    this.box?.classList.remove('is-done');
    this.box?.removeAttribute('aria-hidden');
    if (!this.beats.length) { this.done(); return; }
    this.renderBeat();
  }

  /** 지금 비트를 처음부터 타이핑한다. */
  renderBeat() {
    const beat = this.beats[this.i];
    if (!beat) { this.done(); return; }
    this.stopTimers();
    this.typing = true;
    this.finished = false;
    this.shown = 0;
    this.chars = [...beat.text].length;
    if (this.tagEl) {
      this.tagEl.textContent = beat.tag || '내레이션';
      this.tagEl.dataset.kind = beat.kind || 'narration';
    }
    if (this.textEl) this.textEl.textContent = '';
    this.box?.setAttribute('data-state', 'typing');
    this.box?.classList.remove('is-done');
    if (this.cueEl) this.cueEl.hidden = true;
    if (this.skipEl) this.skipEl.hidden = this.beats.length <= 1 && this.chars < 24;

    this._last = performance.now();
    this._timer = setInterval(() => this.tick(), 16);
    // 첫 글자는 즉시 — 빈 대화창이 깜빡이지 않게.
    this.paint(1);
  }

  tick() {
    const now = performance.now();
    const dt = now - this._last;
    this._last = now;
    if (this.speed >= 4) { this.paint(this.chars); return; }
    const per = 26 / this.speed; // ms per char
    const add = Math.max(1, Math.round(dt / per));
    this.paint(this.shown + add);
  }

  /** 대사 속도 — 1 = 보통, 4 = 쾌속(사실상 즉시). */
  setSpeed(mult = 1) {
    this.speed = Math.max(1, Number(mult) || 1);
  }

  paint(n) {
    const beat = this.beats[this.i];
    if (!beat || !this.textEl) return;
    const chars = [...beat.text];
    const next = Math.min(chars.length, n);
    if (next === this.shown) return;
    this.shown = next;
    this.textEl.textContent = chars.slice(0, next).join('');
    if (next % 3 === 0 && window.__sfx?.enabled) {
      const t = performance.now();
      if (t - this._soundAt > 55) { this._soundAt = t; sfx.text(); }
    }
    if (next >= chars.length) this.completeBeat();
  }

  completeBeat() {
    const beat = this.beats[this.i];
    if (!beat) return;
    this.stopTimers();
    this.typing = false;
    this.finished = true;
    if (this.textEl) this.textEl.textContent = beat.text;
    this.box?.setAttribute('data-state', 'waiting');
    if (this.cueEl) this.cueEl.hidden = false;
    if (this.skipEl) this.skipEl.hidden = this.i >= this.beats.length - 1;
    if (this.auto) {
      const delay = Math.min(2600, 900 + [...beat.text].length * 34) / this.speed;
      this._autoTimer = setTimeout(() => this.next(), delay);
    }
  }

  tap() {
    if (this.finished) { this.next(); return true; }
    // 타이핑 중이면 즉시 완성
    this.completeBeat();
    return true;
  }

  next() {
    if (this.i >= this.beats.length - 1) { this.done(); return; }
    this.i += 1;
    sfx.tap();
    this.renderBeat();
  }

  skipAll() {
    if (this.finished && this.i >= this.beats.length - 1) { this.done(); return; }
    this.stopTimers();
    this.typing = false;
    this.finished = true;
    this.i = this.beats.length - 1;
    this.done();
  }

  done() {
    this.stopTimers();
    this.typing = false;
    this.finished = true;
    this.box?.classList.add('is-done');
    this.box?.setAttribute('data-state', 'done');
    if (this.cueEl) this.cueEl.hidden = true;
    if (this._doneOnce) return;
    this._doneOnce = true;
    const fn = this.onDone;
    this.onDone = null;
    if (fn) fn();
  }

  /** 대화창을 접고 대기 상태로 되돌린다. */
  reset() {
    this.stopTimers();
    this.beats = [];
    this.i = 0;
    this.typing = false;
    this.finished = true;
    this._doneOnce = true;
    if (this.textEl) this.textEl.textContent = '';
    this.box?.classList.remove('is-on', 'is-done');
  }

  stopTimers() {
    if (this._timer) clearInterval(this._timer);
    if (this._autoTimer) clearTimeout(this._autoTimer);
    this._timer = 0;
    this._autoTimer = 0;
  }
}
