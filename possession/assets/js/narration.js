/**
 * narration.js — Web Speech API(ko-KR) 로 상황문·결과·엔딩을 읽어 준다.
 *
 * 원칙
 *  · speechSynthesis 가 없는 환경(헤드리스 크로미움 등)에서도 절대 throw 하지 않는다.
 *  · 모바일 자동재생 정책 때문에 speak() 는 사용자의 클릭 직후에만 부른다(app.js 가 보장).
 *  · 새 문장을 읽기 전에는 항상 cancel() 로 이전 문장을 끊는다.
 */
const KEY = 'sb.narration';
const LANG = 'ko-KR';

function synth() {
  try {
    if (typeof window === 'undefined' || !window.speechSynthesis) return null;
    return window.speechSynthesis;
  } catch {
    return null;
  }
}

const state = {
  enabled: false,
  supported: false,
  voice: null,
};

function readPref() {
  try {
    return window.localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

function writePref(on) {
  try {
    window.localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch { /* 저장소를 쓸 수 없어도 동작에는 영향 없음 */ }
}

function pickVoice() {
  const s = synth();
  if (!s || typeof s.getVoices !== 'function') return null;
  try {
    const voices = s.getVoices() || [];
    return (
      voices.find((v) => String(v.lang || '').replace('_', '-').toLowerCase() === LANG.toLowerCase())
      || voices.find((v) => String(v.lang || '').toLowerCase().startsWith('ko'))
      || null
    );
  } catch {
    return null;
  }
}

function init() {
  state.supported = !!synth() && typeof window.SpeechSynthesisUtterance === 'function';
  state.enabled = state.supported && readPref();
  state.voice = pickVoice();
  const s = synth();
  if (s && typeof s.addEventListener === 'function') {
    try {
      s.addEventListener('voiceschanged', () => { state.voice = pickVoice(); });
    } catch { /* noop */ }
  }
}

init();

/** 문장을 다듬는다. 마크업·중복 공백을 지우고 너무 길면 자른다. */
function clean(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/[“”"']/g, '')
    .trim()
    .slice(0, 240);
}

export const narration = {
  get supported() {
    return state.supported;
  },
  get enabled() {
    return state.enabled;
  },
  get lang() {
    return LANG;
  },
  /** 토글. 켜면 true. */
  setEnabled(on) {
    state.enabled = !!on && state.supported;
    writePref(state.enabled);
    if (!state.enabled) narration.cancel();
    return state.enabled;
  },
  toggle() {
    return narration.setEnabled(!state.enabled);
  },
  cancel() {
    const s = synth();
    if (!s) return;
    try { s.cancel(); } catch { /* noop */ }
  },
  /**
   * 읽기. 켜져 있지 않으면 아무 일도 하지 않는다.
   * @returns {boolean} 실제로 읽기를 시도했는지
   */
  speak(text, { force = false } = {}) {
    const s = synth();
    if (!s || (!state.enabled && !force)) return false;
    const body = clean(text);
    if (!body) return false;
    try {
      s.cancel();
      const u = new window.SpeechSynthesisUtterance(body);
      u.lang = LANG;
      u.rate = 1.02;
      u.pitch = 0.98;
      u.volume = 0.95;
      if (state.voice) u.voice = state.voice;
      s.speak(u);
      return true;
    } catch {
      return false;
    }
  },
};

export default narration;
