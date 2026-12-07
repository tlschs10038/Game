/**
 * bgm.js — 시대별 오리지널 배경 음악. 오디오 파일 0개, 전부 Web Audio 합성.
 *
 *  · 시대마다 다른 조성·템포·음색의 8마디 루프를 실시간으로 연주한다.
 *    (삼국·고려·조선·경성/근대·현대·2086·폐허 판타지 + 기본값)
 *  · 효과음과 같은 AudioContext·마스터 게인을 쓰므로 상단 '소리' 토글이 함께 끈다.
 *  · 볼륨은 따로 저장(localStorage['sb.bgm'])하고, 첫 사용자 제스처 뒤에만 소리가 난다.
 *  · 어떤 환경(헤드리스·오디오 차단)에서도 throw 하지 않는다.
 */
import { audioBus, sfx } from './sfx.js';

const KEY = 'sb.bgm';
const THEMES = {
  // ── 삼국: 낮은 북과 다섯 음. 먼 길의 시작.
  ancient: {
    root: 50, bpm: 72, scale: [0, 2, 5, 7, 9], type: 'triangle', pad: 'sine',
    bass: [0, 0, -5, 0, 3, 3, -2, 0],
    melody: [[0, 2], [3, 4], [5, 7], [4, 5], [2, 3], [0, 7], [3, -1], [4, 8]],
  },
  // ── 고려: 가야금을 닮은 뜯는 소리와 낮은 숨.
  goryeo: {
    root: 52, bpm: 64, scale: [0, 3, 5, 7, 10], type: 'triangle', pad: 'sine',
    bass: [0, -2, 3, -2, 0, 5, 3, -2],
    melody: [[2, 2], [4, 2], [3, 4], [2, 2], [0, 6], [2, 4], [4, 6], [3, 2]],
  },
  // ── 조선: 장시의 흥과 경쾌한 걸음.
  joseon: {
    root: 55, bpm: 88, scale: [0, 2, 4, 7, 9], type: 'triangle', pad: 'sine',
    bass: [0, 0, 4, 4, 2, 2, -3, -3],
    melody: [[0, 2], [2, 2], [4, 3], [2, 2], [4, 2], [6, 4], [4, 2], [2, 6]],
  },
  // ── 경성·근대: 오르골과 느린 스윙. 전차 소리가 멀리.
  modern: {
    root: 53, bpm: 96, scale: [0, 2, 3, 5, 7, 9, 10], type: 'sine', pad: 'triangle', swing: 0.12,
    bass: [0, 0, 5, 5, 3, 3, -2, -2],
    melody: [[4, 1], [7, 1], [6, 2], [4, 2], [3, 1], [4, 1], [5, 2], [2, 4]],
  },
  // ── 현대: 늦은 밤의 일렉트릭 피아노와 따뜻한 패드.
  contemporary: {
    root: 48, bpm: 76, scale: [0, 2, 4, 5, 7, 9, 11], type: 'sine', pad: 'triangle', seventh: true,
    bass: [0, 5, 3, 7, 0, 5, 8, 7],
    melody: [[4, 4], [6, 2], [7, 2], [4, 4], [2, 2], [4, 6], [7, 4], [6, 2]],
  },
  // ── 2086: 궤도의 맥박. 16분음표 아르페지오와 낮은 펄스.
  sci: {
    root: 57, bpm: 104, scale: [0, 3, 5, 7, 10], type: 'sawtooth', pad: 'sine', arp: true,
    bass: [0, 0, 0, 0, 3, 3, 3, 3],
    melody: [[0, 1], [3, 1], [5, 1], [7, 1], [5, 1], [3, 1], [7, 2], [10, 2], [7, 1], [5, 1], [3, 2], [0, 3]],
  },
  // ── 폐허 왕국: 잊힌 성가. 낮게 깔리는 드론과 종.
  fantasy: {
    root: 50, bpm: 60, scale: [0, 2, 3, 5, 7, 8, 10], type: 'sine', pad: 'sine', drone: true,
    bass: [0, 0, -2, -2, 3, 3, -5, -5],
    melody: [[3, 4], [5, 4], [7, 6], [5, 2], [3, 4], [2, 4], [0, 8], [0, 4]],
  },
  // ── 기본값: 조선과 같은 계열의 안전한 루프.
  default: {
    root: 55, bpm: 80, scale: [0, 2, 4, 7, 9], type: 'triangle', pad: 'sine',
    bass: [0, 0, 4, 4, 2, 2, -3, -3],
    melody: [[0, 2], [2, 2], [4, 3], [2, 2], [4, 2], [6, 4], [4, 2], [2, 6]],
  },
};

/** 무대 배경 키 → 테마. 모르는 키는 default. */
export function themeFor(key = '') {
  const k = String(key);
  if (THEMES[k]) return k;
  if (/ancient|낙랑|삼국/.test(k)) return 'ancient';
  if (/goryeo|고려|개경/.test(k)) return 'goryeo';
  if (/joseon|조선|한양|보부상/.test(k)) return 'joseon';
  if (/modern|경성|근대|인쇄|공장|우체국/.test(k)) return 'modern';
  if (/contemp|현대|자취|PC통신/.test(k)) return 'contemporary';
  if (/sci|2086|궤도/.test(k)) return 'sci';
  if (/fantasy|폐허|왕국/.test(k)) return 'fantasy';
  return 'default';
}

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const noteAt = (theme, degree) => {
  const s = theme.scale;
  const i = ((degree % s.length) + s.length) % s.length;
  const oct = Math.floor(degree / s.length);
  return theme.root + s[i] + oct * 12;
};

let vol = 0.55;
try {
  const raw = localStorage.getItem(KEY);
  const v = raw === null ? NaN : Number(raw);
  if (Number.isFinite(v) && v >= 0 && v <= 1) vol = v;
} catch { /* 저장소 차단 */ }

let themeKey = null;
let started = false;
let bus = null;
let mix = null;
let timer = 0;
let step = 0;
let nextAt = 0;
let drone = null;
let prevTheme = null;

function ensureChain() {
  const b = audioBus();
  if (!b) return null;
  if (bus && bus.ac === b.ac) return mix;
  bus = b;
  mix = bus.ac.createGain();
  mix.gain.value = 0.0001;
  const lp = bus.ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 5200;
  const comp = bus.ac.createDynamicsCompressor ? bus.ac.createDynamicsCompressor() : null;
  if (comp) mix.connect(lp).connect(comp).connect(bus.master);
  else mix.connect(lp).connect(bus.master);
  return mix;
}

/** 테마를 바꾼다(연주 중이면 다음 마디부터). */
export function start(key) {
  const k = themeFor(key);
  if (started && k === themeKey) return;
  themeKey = k;
  const m = ensureChain();
  if (!m) return;
  const ac = bus.ac;
  if (!started) {
    started = true;
    step = 0;
    nextAt = ac.currentTime + 0.08;
    timer = setInterval(tick, 180);
  }
  m.gain.cancelScheduledValues(ac.currentTime);
  m.gain.setValueAtTime(Math.max(0.0001, m.gain.value), ac.currentTime);
  m.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.5), ac.currentTime + 1.1);
  makeDrone(k);
}

export function stop() {
  if (!started) return;
  started = false;
  clearInterval(timer);
  timer = 0;
  const ac = bus?.ac;
  if (mix && ac) {
    mix.gain.cancelScheduledValues(ac.currentTime);
    mix.gain.setValueAtTime(Math.max(0.0001, mix.gain.value), ac.currentTime);
    mix.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.5);
  }
  stopDrone();
}

export function setVolume(v) {
  vol = Math.max(0, Math.min(1, Number(v) || 0));
  try { localStorage.setItem(KEY, String(vol)); } catch { /* noop */ }
  const ac = bus?.ac;
  if (mix && ac && started && sfx.enabled) {
    mix.gain.cancelScheduledValues(ac.currentTime);
    mix.gain.setValueAtTime(Math.max(0.0001, mix.gain.value), ac.currentTime);
    mix.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.5), ac.currentTime + 0.25);
  }
}

/** 효과음 토글과 맞춘다. 꺼져 있으면 연주를 멈추지 않고 음량만 0으로. */
export function sync() {
  const ac = bus?.ac;
  if (!mix || !ac || !started) return;
  const target = sfx.enabled ? vol * 0.5 : 0.0001;
  mix.gain.cancelScheduledValues(ac.currentTime);
  mix.gain.setValueAtTime(Math.max(0.0001, mix.gain.value), ac.currentTime);
  mix.gain.exponentialRampToValueAtTime(Math.max(0.0001, target), ac.currentTime + 0.2);
}

export const bgm = {
  get volume() { return vol; },
  get playing() { return started; },
  get theme() { return themeKey; },
  start,
  stop,
  setVolume,
  sync,
};

/* ------------------------------- 연주 ---------------------------------- */

function tone(freq, t0, dur, { type = 'sine', gain = 0.02, glide = null, pan = 0 } = {}) {
  const ac = bus?.ac;
  if (!ac || !mix) return;
  const g = ac.createGain();
  const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
  if (p) { p.pan.value = pan; g.connect(p).connect(mix); } else g.connect(mix);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0004, gain), t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), t0);
  if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, glide), t0 + dur * 0.9);
  osc.connect(g);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** 한 걸음(8분음표). */
function play(t0, k) {
  const th = THEMES[k] || THEMES.default;
  const beat = 60 / th.bpm / 2;
  const bar = Math.floor(step / 8) % th.bass.length;
  const pos = step % 8;

  // 낮은 발. 마디 첫 박과 다섯째 박.
  if (pos === 0 || pos === 4) {
    const d = th.bass[bar];
    tone(midi(noteAt(th, d) - 12), t0, beat * 3.6, { type: 'sine', gain: 0.028 });
  }
  // 화음 패드 — 두 박마다.
  if (pos === 0 || pos === 3 || pos === 5) {
    const d = th.bass[bar];
    const chord = th.seventh ? [0, 2, 4, 6] : [0, 2, 4];
    chord.forEach((iv, i) => {
      tone(midi(noteAt(th, d + iv)), t0 + i * 0.012, beat * 3.2, {
        type: th.pad || 'sine', gain: 0.006, pan: (i - 1) * 0.25,
      });
    });
  }
  // 멜로디 — 테마의 8개 구절을 마디마다 하나씩.
  const phrase = th.melody[bar % th.melody.length];
  if (phrase && pos === phrase[0]) {
    const [deg, len] = phrase;
    const swing = th.swing ? beat * th.swing : 0;
    tone(midi(noteAt(th, deg) + 12), t0 + swing, beat * Math.min(6, len), {
      type: th.type, gain: 0.016, pan: 0.12,
    });
  }
  // 2086 — 16분음표 아르페지오.
  if (th.arp) {
    const deg = [0, 2, 4, 2][pos % 4];
    tone(midi(noteAt(th, deg + (bar % 2 ? 2 : 0)) + 12), t0, beat * 0.42, { type: 'square', gain: 0.0045, pan: -0.25 });
  }
  // 먼 종 — 4마디마다.
  if (pos === 0 && bar === 0) {
    tone(midi(noteAt(th, 4) + 24), t0, 2.6, { type: 'sine', gain: 0.009 });
  }
}

function tick() {
  const ac = bus?.ac;
  if (!ac || !started) return;
  if (!sfx.enabled) { nextAt = ac.currentTime + 0.2; return; }
  if (prevTheme !== themeKey) { prevTheme = themeKey; }
  const th = THEMES[themeKey] || THEMES.default;
  const beat = 60 / th.bpm / 2;
  while (nextAt < ac.currentTime + 0.9) {
    play(nextAt, themeKey);
    step = (step + 1) % 64;
    nextAt += beat;
  }
  if (step === 0) makeDrone(themeKey);
}

/** 아주 낮은 지속음 — 시대의 공기를 만든다. */
function makeDrone(k) {
  const ac = bus?.ac;
  if (!ac || !mix) return;
  const th = THEMES[k] || THEMES.default;
  if (!th.drone) { stopDrone(); return; }
  if (drone && drone.key === k) return;
  stopDrone();
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = 'sine';
  o.frequency.value = midi(noteAt(th, 0) - 24);
  g.gain.setValueAtTime(0.0001, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.02, ac.currentTime + 2);
  o.connect(g).connect(mix);
  o.start();
  drone = { key: k, o, g };
}

function stopDrone() {
  if (!drone) return;
  const { o, g } = drone;
  drone = null;
  try {
    const ac = bus?.ac;
    if (ac) {
      g.gain.cancelScheduledValues(ac.currentTime);
      g.gain.setValueAtTime(g.gain.value || 0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.6);
      setTimeout(() => { try { o.stop(); } catch { /* noop */ } }, 700);
    } else o.stop();
  } catch { /* noop */ }
}

export default bgm;
