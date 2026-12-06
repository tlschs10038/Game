/**
 * sfx.js — Web Audio 로 만드는 짧은 효과음. 오디오 파일을 쓰지 않는다.
 * 첫 사용자 제스처에서 AudioContext 를 만든다(모바일 자동재생 정책).
 */
let ctx = null;
let enabled = true;

const KEY = 'sb.sfx';

try {
  const saved = localStorage.getItem(KEY);
  if (saved === 'off') enabled = false;
} catch { /* 저장소 차단 */ }

function context() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function blip({ freq = 440, dur = 0.09, type = 'sine', gain = 0.06, slide = 0, delay = 0 }) {
  if (!enabled) return;
  const ac = context();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(60, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  get enabled() { return enabled; },
  set(value) {
    enabled = !!value;
    try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* noop */ }
  },
  toggle() { this.set(!enabled); return enabled; },
  tap() { blip({ freq: 520, dur: 0.05, type: 'triangle', gain: 0.035 }); },
  pick() { blip({ freq: 320, dur: 0.08, type: 'sine', gain: 0.05, slide: 60 }); },
  gain() { blip({ freq: 620, dur: 0.07, type: 'triangle', gain: 0.045 }); blip({ freq: 880, dur: 0.09, gain: 0.03, delay: 0.06 }); },
  roll() {
    [0, 0.07, 0.14, 0.21].forEach((delay, i) => {
      blip({ freq: 420 + i * 90, dur: 0.03, type: 'square', gain: 0.018, delay });
    });
  },
  lose() { blip({ freq: 240, dur: 0.12, type: 'sine', gain: 0.05, slide: -60 }); },
  end(kind) {
    const notes = kind === 'legendary' ? [523, 659, 784, 1046] : kind === 'bad' || kind === 'gameover' ? [330, 262, 196] : [392, 494, 587];
    notes.forEach((f, i) => blip({ freq: f, dur: 0.16, type: 'sine', gain: 0.045, delay: i * 0.13 }));
  },
};
