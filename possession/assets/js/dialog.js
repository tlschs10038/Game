/**
 * dialog.js — 비주얼 노벨 대화창.
 *
 *  · 글은 '문단' 단위로 넘긴다. 한 문단은 웹소설 한 호흡(3~5문장)이라
 *    화면에 한 번에 들어오고, 탭하면 다음 문단이 이어진다.
 *  · 문단 구분(\n\n)은 그대로 살린다. 문단이 지나치게 길면 문장 경계에서 한 번 더 나눈다.
 *  · 탭 한 번 = 타이핑 즉시 완성, 한 번 더 = 다음 문단. '건너뛰기'는 장면 전문 펼침.
 *  · '건너뛰기'를 눌러도 남은 문단을 지우지 않는다. 이 장면의 문단 전부를 대화창 안에
 *    펼쳐 두고 스크롤로 읽을 수 있는 상태에서 선택지(또는 인터랙션)를 연다.
 *  · 결과 문장은 자동으로 넘어가되, 길이에 맞춰 읽을 시간을 준다.
 */
import { sfx } from './sfx.js';

const BEAT_MAX = 260;

/** 글을 문단 단위 비트로 나눈다. 문단이 길면 문장·쉼표 경계에서 한 번 더 자른다. */
export function splitBeats(text, max = BEAT_MAX) {
  const raw = String(text || '').replace(/\r/g, '').trim();
  if (!raw) return [];
  const paras = raw.split(/\n{2,}/).map((s) => s.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
  const out = [];
  for (const p of paras) {
    if ([...p].length <= max) { out.push(p); continue; }
    // 문장 단위 1차 묶음 (마침표·물음표·느낌표·말줄임 뒤)
    const sents = p.match(/[^.!?。…]+[.!?。…]?[”’"']?/g)?.map((s) => s.trim()).filter(Boolean) || [p];
    let buf = '';
    for (const s of sents) {
      if (buf && [...buf].length + [...s].length > max) { out.push(buf); buf = ''; }
      if ([...s].length > max) {
        // 한 문장이 통째로 길면 쉼표·연결어미에서 나눈다.
        let rest = s;
        while ([...rest].length > max) {
          let cut = -1;
          const window = rest.slice(0, max + 20);
          const marks = [...window.matchAll(/[,，·—]|고 |며 |지만 |는데 |서 |야 /g)];
          if (marks.length) cut = marks[marks.length - 1].index + marks[marks.length - 1][0].length;
          if (cut < 10) cut = max;
          out.push(rest.slice(0, cut).trim());
          rest = rest.slice(cut).trim();
        }
        buf = rest;
      } else {
        buf = buf ? `${buf} ${s}` : s;
      }
    }
    if (buf) out.push(buf);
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
  constructor({ box, textEl, tagEl, cueEl, skipEl, hintEl, onDone }) {
    this.box = box;
    this.textEl = textEl;
    this.tagEl = tagEl;
    this.cueEl = cueEl;
    this.skipEl = skipEl;
    this.hintEl = hintEl;
    this.full = false;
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
    this.box?.classList.remove('is-done', 'is-full');
    this.box?.removeAttribute('aria-hidden');
    this.full = false;
    if (this.hintEl) this.hintEl.hidden = true;
    document.body.classList.remove('is-dlg-full');
    if (!this.beats.length) { this.done(); return; }
    this.renderBeat();
  }

  /** 지금 비트를 처음부터 타이핑한다. */
  renderBeat() {
    const beat = this.beats[this.i];
    if (!beat) { this.done(); return; }
    this.stopTimers();
    this.full = false;
    this.box?.classList.remove('is-full');
    document.body.classList.remove('is-dlg-full');
    if (this.hintEl) this.hintEl.hidden = true;
    this.typing = true;
    this.finished = false;
    this.shown = 0;
    this.chars = [...beat.text].length;
    if (this.tagEl) {
      this.tagEl.textContent = beat.tag || '내레이션';
      this.tagEl.dataset.kind = beat.kind || 'narration';
    }
    if (this.textEl) { this.textEl.textContent = ''; this.textEl.scrollTop = 0; }
    this.box?.setAttribute('data-state', 'typing');
    this.box?.classList.remove('is-done');
    if (this.cueEl) this.cueEl.hidden = true;
    if (this.skipEl) this.skipEl.hidden = this.beats.length <= 1 && this.chars < 24;

    this._last = performance.now();
    // 동작 줄이기 설정이면 타이핑 연출 없이 문단을 바로 보여 준다.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.paint(this.chars);
      return;
    }
    this._timer = setInterval(() => this.tick(), 16);
    // 첫 글자는 즉시 — 빈 대화창이 깜빡이지 않게.
    this.paint(1);
  }

  tick() {
    const now = performance.now();
    const dt = now - this._last;
    this._last = now;
    if (this.speed >= 4) { this.paint(this.chars); return; }
    const per = 13 / this.speed; // ms per char — 문단이 길어도 3~4초 안에 흐른다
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
    // 문단이 화면보다 길면 마지막 줄이 보이게 따라 내려간다.
    if (this.textEl.scrollHeight > this.textEl.clientHeight + 4) {
      this.textEl.scrollTop = this.textEl.scrollHeight;
    }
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
      // 긴 결과 문장은 천천히, 짧은 문장은 짧게 — 읽을 시간을 준다.
      const delay = Math.min(9000, 1500 + [...beat.text].length * 42) / this.speed;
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

  /**
   * 장면 전체 문단을 대화창 안에 펼친다.
   *  · '건너뛰기'를 눌러도 아직 읽지 않은 문단(핵심 사건·복선)이 사라지지 않게,
   *    이 장면의 문단 전부를 남겨 스크롤로 읽을 수 있게 한다.
   *  · from — 지금 읽던 문단 번호. 그 문단이 대화창 맨 위에 오도록 스크롤을 맞춰,
   *    읽던 자리에서 이어 읽을 수 있게 한다.
   */
  unfold(from = 0) {
    if (!this.textEl || !this.beats.length) return;
    this.stopTimers();
    this.typing = false;
    this.finished = true;
    this.full = true;
    this.box?.classList.add('is-full');
    this.box?.setAttribute('data-state', 'full');
    document.body.classList.add('is-dlg-full');
    if (this.cueEl) this.cueEl.hidden = true;
    if (this.skipEl) this.skipEl.hidden = true;
    if (this.hintEl) this.hintEl.hidden = false;

    const frag = document.createDocumentFragment();
    const paras = this.beats.map((b, idx) => {
      const p = document.createElement('p');
      p.className = b.kind === 'echo' ? 'dialog__para dialog__para--echo' : 'dialog__para';
      p.dataset.beat = String(idx);
      p.textContent = b.text;
      frag.appendChild(p);
      return p;
    });
    this.textEl.textContent = '';
    this.textEl.appendChild(frag);
    this.textEl.scrollTop = 0;

    const target = paras[Math.max(0, Math.min(from, paras.length - 1))];
    if (target && this.textEl.scrollHeight > this.textEl.clientHeight + 2) {
      const box = this.textEl.getBoundingClientRect();
      const p = target.getBoundingClientRect();
      this.textEl.scrollTop = Math.max(0, this.textEl.scrollTop + p.top - box.top - 2);
    }
  }

  skipAll() {
    if (this.full) { this.done(); return; }
    const from = Math.max(0, this.i);
    this.stopTimers();
    this.typing = false;
    this.finished = true;
    this.i = this.beats.length - 1;
    this.unfold(from);
    this.done();
  }

  done() {
    this.stopTimers();
    this.typing = false;
    this.finished = true;
    // 문단 하나만 남기고 닫지 않는다 — 장면 전문을 펼친 채로 선택지/인터랙션을 연다.
    if (!this.full && this.beats.length > 1) this.unfold(this.i);
    this.box?.classList.add('is-done');
    this.box?.setAttribute('data-state', this.full ? 'full' : 'done');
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
    this.full = false;
    if (this.textEl) this.textEl.textContent = '';
    if (this.hintEl) this.hintEl.hidden = true;
    this.box?.classList.remove('is-on', 'is-done', 'is-full');
    document.body.classList.remove('is-dlg-full');
  }

  stopTimers() {
    if (this._timer) clearInterval(this._timer);
    if (this._autoTimer) clearTimeout(this._autoTimer);
    this._timer = 0;
    this._autoTimer = 0;
  }
}
