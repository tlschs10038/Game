/**
 * sfx.js — Web Audio 로 만드는 모든 소리. 오디오 파일은 하나도 쓰지 않는다.
 *
 *  · 첫 사용자 제스처에서 AudioContext 를 만든다(모바일 자동재생 정책).
 *  · 대사 넘김 · 선택지 · 자물쇠 · 스탯 · 주사위 · 심장박동 · 엔딩 · 날씨 앰비언스까지
 *    전부 오실레이터와 노이즈로 합성한다(저작권 프리, 용량 0).
 *  · 어떤 환경(헤드리스 크로미움, 오디오 차단)에서도 throw 하지 않는다.
 */
let ctx = null;
let master = null;
let noiseBuf = null;
let enabled = true;
let ambience = null;

const KEY = 'sb.sfx';

try {
  const saved = localStorage.getItem(KEY);
  if (saved === 'off') enabled = false;
} catch { /* 저장소 차단 */ }

function context() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/* -------------------------------- 기본 재료 -------------------------------- */

function noise() {
  const ac = context();
  if (!ac) return null;
  if (!noiseBuf) {
    const len = Math.floor(ac.sampleRate * 2);
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  return src;
}

/**
 * 한 음. 주파수를 지수적으로 미끄러뜨릴 수 있고, 배음(partial)을 얹을 수 있다.
 */
function tone({
  freq = 440, to = null, dur = 0.12, type = 'sine', gain = 0.05,
  delay = 0, attack = 0.006, partials = null, pan = 0,
}) {
  if (!enabled) return;
  const ac = context();
  if (!ac || !master) return;
  const t0 = ac.currentTime + Math.max(0, delay);
  const g = ac.createGain();
  const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(master); }
  else g.connect(master);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const list = partials && partials.length ? partials : [1];
  for (const ratio of list) {
    const osc = ac.createOscillator();
    const og = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq * ratio), t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to * ratio), t0 + dur);
    og.gain.value = 1 / list.length;
    osc.connect(og).connect(g);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
  }
}

/** 노이즈 버스트 — 바람·타격·셰이크. */
function burst({
  dur = 0.2, gain = 0.04, delay = 0, type = 'bandpass', freq = 900, q = 0.9, to = null,
}) {
  if (!enabled) return;
  const ac = context();
  const src = noise();
  if (!ac || !src || !master) return;
  const t0 = ac.currentTime + Math.max(0, delay);
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (to) f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(0.02, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.03);
}

/* -------------------------------- 바깥 API -------------------------------- */

/**
 * BGM·앰비언스가 함께 쓰는 오디오 버스. 첫 제스처 전에는 null 일 수 있다.
 * 같은 AudioContext·마스터 게인을 공유하므로 '소리' 토글이 모든 소리를 함께 끈다.
 */
export function audioBus() {
  const ac = context();
  if (!ac || !master) return null;
  return { ac, master };
}

export const sfx = {
  get enabled() { return enabled; },
  get ready() { return !!ctx; },
  set(value) {
    enabled = !!value;
    try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* noop */ }
    if (!enabled) sfx.stopAmbience();
  },
  toggle() { this.set(!enabled); return enabled; },

  /** 첫 제스처에서 호출 — iOS/크롬의 자동재생 잠금을 푼다. */
  unlock() {
    const ac = context();
    if (!ac) return false;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return true;
  },

  /* --- 대사 · 선택지 --- */
  tap() {
    tone({ freq: 1180, dur: 0.035, type: 'triangle', gain: 0.022 });
    burst({ dur: 0.03, gain: 0.012, freq: 2600, q: 1.4 });
  },
  text() {
    tone({ freq: 2000 + Math.random() * 400, dur: 0.018, type: 'sine', gain: 0.006 });
  },
  hover() {
    tone({ freq: 1320, dur: 0.04, type: 'sine', gain: 0.009 });
  },
  pick() {
    tone({ freq: 480, to: 720, dur: 0.11, type: 'triangle', gain: 0.05 });
    tone({ freq: 960, dur: 0.06, type: 'sine', gain: 0.018, delay: 0.05 });
  },
  unlockChime() {
    [1046.5, 1318.5, 1568].forEach((f, i) => tone({ freq: f, dur: 0.22, type: 'sine', gain: 0.03, delay: i * 0.045 }));
    burst({ dur: 0.16, gain: 0.02, type: 'highpass', freq: 3200 });
  },

  /** 숨은 연출 — 어긋난 배음이 겹치는 신비로운 화음(파일 없음). */
  secretChime() {
    const notes = [392, 523.25, 622.25, 783.99, 932.33];
    notes.forEach((f, i) => tone({
      freq: f, dur: 1.7 - i * 0.14, type: 'sine', gain: 0.03 - i * 0.002,
      delay: i * 0.105, partials: [1, 2.01, 3.02], pan: (i - 2) * 0.22,
    }));
    tone({ freq: 196, dur: 2.3, type: 'triangle', gain: 0.018, partials: [1, 1.5] });
    burst({ dur: 1.1, gain: 0.012, type: 'highpass', freq: 5200 });
  },

  /* --- 수치 --- */
  gain(power = 1) {
    const base = [523.25, 659.25, 783.99];
    base.forEach((f, i) => tone({
      freq: f, dur: 0.3 + 0.06 * power, type: 'triangle',
      gain: 0.028 + 0.008 * Math.min(3, power), delay: i * 0.055, partials: [1, 2],
    }));
  },
  lose() {
    tone({ freq: 190, to: 78, dur: 0.34, type: 'sine', gain: 0.06, partials: [1, 1.5] });
    burst({ dur: 0.22, gain: 0.03, type: 'lowpass', freq: 340 });
  },
  /** 스탯 변화 한 묶음 — 상승은 화음, 하락은 저음. */
  stats(up = 0, down = 0) {
    if (up > 0) sfx.gain(Math.min(3, up / 5));
    if (down > 0) sfx.lose();
  },

  /* --- 주사위 --- */
  diceStart() {
    burst({ dur: 0.5, gain: 0.028, type: 'bandpass', freq: 300, to: 2400, q: 1.2 });
    [0, 0.08, 0.16].forEach((d, i) => tone({ freq: 300 + i * 60, dur: 0.05, type: 'square', gain: 0.012, delay: d }));
  },
  diceTick() {
    tone({ freq: 900 + Math.random() * 700, dur: 0.02, type: 'square', gain: 0.01 });
  },
  diceLand(tier = 'success') {
    if (tier === 'great') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ freq: f, dur: 0.45, type: 'triangle', gain: 0.045, delay: i * 0.05, partials: [1, 2, 3] }));
      burst({ dur: 0.3, gain: 0.03, type: 'highpass', freq: 4000 });
    } else if (tier === 'fail') {
      tone({ freq: 110, to: 55, dur: 0.5, type: 'sawtooth', gain: 0.06 });
      tone({ freq: 116.5, to: 58, dur: 0.5, type: 'sawtooth', gain: 0.04 });
      burst({ dur: 0.3, gain: 0.045, type: 'lowpass', freq: 260 });
    } else {
      tone({ freq: 392, dur: 0.28, type: 'triangle', gain: 0.045, partials: [1, 2] });
      tone({ freq: 587.3, dur: 0.3, type: 'sine', gain: 0.025, delay: 0.06 });
    }
  },
  roll() { sfx.diceStart(); },

  /* --- 연출 --- */
  whoosh() {
    burst({ dur: 0.5, gain: 0.035, type: 'bandpass', freq: 220, to: 1800, q: 0.8 });
  },
  heartbeat(strength = 1) {
    tone({ freq: 62, to: 44, dur: 0.13, type: 'sine', gain: 0.05 * strength });
    tone({ freq: 58, to: 40, dur: 0.11, type: 'sine', gain: 0.035 * strength, delay: 0.19 });
  },
  page() {
    burst({ dur: 0.22, gain: 0.018, type: 'bandpass', freq: 1600, q: 0.6, to: 600 });
  },

  end(kind) {
    const sets = {
      legendary: [523.25, 659.25, 783.99, 1046.5, 1318.5],
      hidden: [440, 554.37, 659.25, 880, 1108.7],
      normal: [392, 493.88, 587.33, 783.99],
      bad: [349.23, 293.66, 233.08, 174.61],
      gameover: [196, 174.61, 146.83, 110],
    };
    const notes = sets[kind] || sets.normal;
    notes.forEach((f, i) => tone({
      freq: f, dur: 0.5, type: i === notes.length - 1 ? 'sine' : 'triangle',
      gain: 0.042, delay: i * 0.14, partials: [1, 2],
    }));
    if (kind === 'legendary' || kind === 'hidden') {
      burst({ dur: 0.6, gain: 0.026, type: 'highpass', freq: 3600 });
    }
  },

  /* --- 날씨 앰비언스(비·눈·바람) --- */
  ambient(kind) {
    if (!enabled) return;
    const ac = context();
    if (!ac || !master) return;
    if (ambience && ambience.kind === kind) return;
    sfx.stopAmbience();
    if (!kind || kind === 'none') return;
    const src = noise();
    if (!src) return;
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    let vol = 0.012;
    if (kind === 'rain') { f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.5; vol = 0.02; }
    else if (kind === 'snow') { f.type = 'lowpass'; f.frequency.value = 620; vol = 0.012; }
    else if (kind === 'wind') { f.type = 'bandpass'; f.frequency.value = 480; f.Q.value = 0.7; vol = 0.014; }
    else { f.type = 'lowpass'; f.frequency.value = 900; vol = 0.008; }
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(vol, ac.currentTime + 1.4);
    src.connect(f).connect(g).connect(master);
    src.start();
    // 아주 느린 숨결 — 같은 노이즈의 음량을 LFO 로 흔든다.
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.frequency.value = 0.07 + Math.random() * 0.05;
    lfoGain.gain.value = vol * 0.45;
    lfo.connect(lfoGain).connect(g.gain);
    lfo.start();
    ambience = { kind, src, g, lfo, vol };
  },
  stopAmbience() {
    if (!ambience) return;
    const { src, g, lfo } = ambience;
    ambience = null;
    try {
      const now = ctx ? ctx.currentTime : 0;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value || 0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      setTimeout(() => { try { src.stop(); lfo.stop(); } catch { /* noop */ } }, 700);
    } catch { /* noop */ }
  },
};

export default sfx;
