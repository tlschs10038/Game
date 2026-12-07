/**
 * stage3d.js — v12 Three.js 디오라마 무대.
 *
 *  · 원경 → 중경 → 전경을 Z축으로 나눠 놓은 2.5D 디오라마(옥토패스 트래블러식 입체감).
 *    - 원경: 그 장면의 키 아트(안개에 잠김)
 *    - 중경: 같은 그림의 확대판 + 아래로 갈수록 짙어지는 알파(깊이 착시)
 *    - 전경: 시대별 실루엣(능선·지붕·굴뚝·빌딩·탑·폐허) + 바닥면
 *  · PerspectiveCamera + FogExp2 + AmbientLight + 장면별 PointLight(호롱불·모닥불·달빛·네온·백열등).
 *  · 3D 공간 파티클(Points): 눈·비·불티·먼지·반딧불·네온이 실제 Z 깊이를 가지고 흩날린다.
 *  · 드래그로 둘러보기(요 ±25°, 피치 ±12°), 관성 감쇠, 두 번 탭 = 정면 복귀.
 *  · 어떤 이유로든 3D 를 못 만들면(WebGL 없음·파일 없음·컨텍스트 상실·너무 느림) null 을 돌려주고
 *    부르는 쪽(stage.js)이 기존 2D Canvas 무대로 그대로 돌아간다. 콘솔에 오류를 남기지 않는다.
 *
 * three.js 는 assets/vendor/three 에 로컬 포함(외부 CDN·CSP·오프라인 무관). 동적 import 라
 * 파일이 없어도 앱 모듈 그래프가 깨지지 않는다.
 */

let THREE = null;
let threePromise = null;

/** WebGL 컨텍스트를 만들 수 있는 환경인지 (없으면 3D 를 시도조차 하지 않는다). */
export function webglSupported() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return true;
  } catch {
    return false;
  }
}

async function loadThree() {
  if (THREE) return THREE;
  if (!threePromise) {
    threePromise = import('../vendor/three/three.module.min.js')
      .then((m) => { THREE = m; return m; })
      .catch(() => { THREE = null; return null; });
  }
  return threePromise;
}

/* ------------------------------- 팔레트 -------------------------------- */

/** 시대 키 아트별 색 — 하늘·안개·광원·실루엣 모양. */
const ART_PALETTE = {
  ancient: { sky: ['#06060b', '#221a14'], fog: '#100d0a', key: '#ffb066', rim: '#e9b678', sil: 'ridge', tint: '#08080a' },
  goryeo: { sky: ['#08070d', '#1d1a24'], fog: '#100e15', key: '#ffc07a', rim: '#cfa878', sil: 'pines', tint: '#08090c' },
  joseon: { sky: ['#07080c', '#221a12'], fog: '#110f0b', key: '#ffb877', rim: '#f0b466', sil: 'pines', tint: '#08090a' },
  'modern-post': { sky: ['#06090e', '#1a222c'], fog: '#0c1218', key: '#ffcf8f', rim: '#e6c68c', sil: 'town', tint: '#080b0f' },
  'modern-print': { sky: ['#080a0d', '#1d242a'], fog: '#0e1317', key: '#ffd8a0', rim: '#d9c096', sil: 'town', tint: '#0a0c0e' },
  'modern-factory': { sky: ['#08090d', '#1b2026'], fog: '#0d1116', key: '#ffbe7a', rim: '#d5b083', sil: 'factory', tint: '#090b0d' },
  'contemp-pc': { sky: ['#05070c', '#121b28'], fog: '#0a101a', key: '#9fd8ff', rim: '#8fc6e8', sil: 'city', tint: '#070a10' },
  'contemp-studio': { sky: ['#07080d', '#161a22'], fog: '#0b0f15', key: '#ffc98f', rim: '#a8c0d8', sil: 'city', tint: '#080a0e' },
  sci: { sky: ['#04070e', '#0f1e2e'], fog: '#07111b', key: '#63e6ff', rim: '#a6f0ff', sil: 'towers', tint: '#060b12' },
  fantasy: { sky: ['#07060f', '#1a1424'], fog: '#0e0b17', key: '#bd93ff', rim: '#c9a6ff', sil: 'ruins', tint: '#08070f' },
};

/** 하루의 다섯 구간 — 안개 농도·주변광·광원 세기. */
const PHASE = {
  dawn: { fog: '#14121d', amb: '#7c88ab', ambI: 0.62, keyMul: 0.85, particle: 1.0, lift: 0.35 },
  morning: { fog: '#151b22', amb: '#a2b4c6', ambI: 0.8, keyMul: 1.0, particle: 0.85, lift: 0.2 },
  noon: { fog: '#1a222b', amb: '#c0ccd8', ambI: 0.95, keyMul: 1.1, particle: 0.7, lift: 0.1 },
  dusk: { fog: '#1e1614', amb: '#b58a74', ambI: 0.68, keyMul: 1.05, particle: 0.95, lift: 0.3 },
  night: { fog: '#0a0b12', amb: '#6d7a96', ambI: 0.5, keyMul: 1.0, particle: 1.15, lift: 0.45 },
};

/** 장소 낱말 → 빛·안개·카메라 앵글. */
const PLACES = [
  { re: /눈보라|폭설|눈이|함박눈/, key: 'storm', light: 'lamp', fog: 1.5, pitch: 0.02, zoom: 2, pan: 0, sil: 0.9 },
  { re: /숯가마|화덕|아궁이|모닥불|횃불|불티/, key: 'kiln', light: 'fire', fog: 1.3, pitch: -0.02, zoom: 3, pan: -1, sil: 1.0 },
  { re: /창고|곳간|헛간|광|창/, key: 'store', light: 'lamp', fog: 1.15, pitch: -0.03, zoom: 4, pan: 1, sil: 1.1 },
  { re: /능선|산길|고개|숲|마루/, key: 'ridge', light: 'moon', fog: 0.85, pitch: 0.05, zoom: -4, pan: -2, sil: 0.8 },
  { re: /개울|물가|다리|강|냇가/, key: 'water', light: 'moon', fog: 1.0, pitch: 0.0, zoom: -1, pan: 2, sil: 0.75 },
  { re: /장터|시장|거리|골목|마당/, key: 'market', light: 'mixed', fog: 1.05, pitch: 0.01, zoom: 0, pan: 0, sil: 0.9 },
  { re: /인쇄|사무|상회|회사|공장|관공서/, key: 'office', light: 'fluorescent', fog: 0.95, pitch: -0.01, zoom: 2, pan: 1, sil: 1.0 },
  { re: /집|방|회관|국밥|여관|처마/, key: 'home', light: 'lamp', fog: 1.0, pitch: -0.01, zoom: 3, pan: 0, sil: 0.95 },
];
const PLACE_DEFAULT = { key: 'default', light: 'lamp', fog: 1, pitch: 0, zoom: 0, pan: 0, sil: 1 };

/** 광원 프리셋 — 색·세기·위치·거리. */
const LIGHTS = {
  lamp: { color: '#ffae66', intensity: 26, pos: [-11, -7, 9], distance: 60, flicker: 0.06 },
  fire: { color: '#ff8742', intensity: 34, pos: [-6, -10, 12], distance: 55, flicker: 0.28 },
  moon: { color: '#a8c6e8', intensity: 16, pos: [16, 24, -12], distance: 120, flicker: 0 },
  neon: { color: '#6ce4ff', intensity: 24, pos: [12, 8, 6], distance: 70, flicker: 0.04 },
  fluorescent: { color: '#dfe9f2', intensity: 22, pos: [0, 14, 8], distance: 90, flicker: 0.02 },
  mixed: { color: '#ffc98a', intensity: 20, pos: [-9, 4, 10], distance: 80, flicker: 0.05 },
};

/** 날씨 → 파티클 종류. */
const WEATHER_PARTICLE = {
  snow: 'snow', rain: 'rain', ember: 'ember', dust: 'dust',
  firefly: 'firefly', neon: 'neon', mist: 'mist', spark: 'spark', petal: 'petal',
};

const PARTICLE_STYLE = {
  snow: { color: '#e6f0ff', size: 5.2, count: 240, soft: 1.6, speed: 1.0, vel: [0.35, -3.4, 0], sway: 1.5, blink: 0, streak: 0, opacity: 0.9 },
  rain: { color: '#b9cde0', size: 7.5, count: 260, soft: 1.1, speed: 1.0, vel: [1.2, -46, 0], sway: 0.1, blink: 0, streak: 1, opacity: 0.55 },
  ember: { color: '#ff9a52', size: 3.6, count: 90, soft: 1.8, speed: 1.0, vel: [0.6, 3.4, 0], sway: 1.2, blink: 0.7, streak: 0, opacity: 0.95 },
  dust: { color: '#e8d8b4', size: 3.2, count: 150, soft: 1.9, speed: 1.0, vel: [0.25, -0.35, 0], sway: 1.8, blink: 0.25, streak: 0, opacity: 0.5 },
  firefly: { color: '#d6ff96', size: 4.6, count: 70, soft: 1.7, speed: 1.0, vel: [0.2, 0.5, 0], sway: 2.4, blink: 1, streak: 0, opacity: 0.9 },
  neon: { color: '#6ce4ff', size: 4.0, count: 110, soft: 1.7, speed: 1.0, vel: [0.2, 7.5, 0], sway: 0.6, blink: 0.5, streak: 0, opacity: 0.85 },
  mist: { color: '#cfd8e2', size: 22, count: 60, soft: 1.2, speed: 1.0, vel: [0.5, 0.15, 0], sway: 1.2, blink: 0, streak: 0, opacity: 0.13 },
  spark: { color: '#c8f4ff', size: 2.8, count: 90, soft: 1.5, speed: 1.0, vel: [1.4, 6.0, 0], sway: 0.9, blink: 0.6, streak: 0, opacity: 0.9 },
  petal: { color: '#ffbacc', size: 5.0, count: 90, soft: 1.5, speed: 1.0, vel: [1.0, -2.2, 0], sway: 2.6, blink: 0, streak: 0, opacity: 0.75 },
};

/** 적응 품질 — 느린 기기에서는 해상도와 갱신률을 함께 낮춘다. */
const Q_STEPS = [1, 0.85, 0.7, 0.58, 0.48, 0.4];
const Q_FPS = [30, 26, 24, 20, 16, 10];

const MAX_YAW = (25 * Math.PI) / 180;
const MAX_PITCH = (12 * Math.PI) / 180;
const CAM_Z = 96;
/** 둘러볼 때 카메라가 도는 중심 — 디오라마 상자 안쪽. */
const PIVOT_Z = -60;
const ORBIT_R = CAM_Z - PIVOT_Z;
const FOV = 46;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** 시드 난수 — 실루엣 모양이 매번 달라지지 않게. */
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return (s >>> 0) / 4294967296;
  };
}

/* ------------------------- 실루엣(전경) 그리기 -------------------------- */

const SIL_W = 1024;
const SIL_H = 512;

function silCanvas(kind, color, tintSeed = 7) {
  const c = document.createElement('canvas');
  c.width = SIL_W; c.height = SIL_H;
  const g = c.getContext('2d');
  const rnd = seeded(31 + tintSeed * 17 + kind.length * 5);
  g.fillStyle = color;
  const base = SIL_H;

  const ridge = (amp, yBase, step) => {
    g.beginPath();
    g.moveTo(0, base);
    g.lineTo(0, yBase);
    let y = yBase;
    for (let x = 0; x <= SIL_W; x += step) {
      y = clamp(yBase + (rnd() - 0.5) * amp, yBase - amp, yBase + amp * 0.6);
      g.lineTo(x, y);
      if (rnd() > 0.55) g.lineTo(x + step * 0.5, y - rnd() * amp * 0.4);
    }
    g.lineTo(SIL_W, base);
    g.closePath();
    g.fill();
  };

  if (kind === 'ridge') {
    ridge(90, 250, 90);
    g.globalAlpha = 0.75;
    ridge(60, 330, 70);
  } else if (kind === 'pines') {
    ridge(40, 330, 110);
    for (let i = 0; i < 26; i++) {
      const x = rnd() * SIL_W;
      const h = 60 + rnd() * 150;
      const w = 14 + rnd() * 16;
      g.beginPath();
      g.moveTo(x, base - h);
      g.lineTo(x + w, base);
      g.lineTo(x - w, base);
      g.closePath();
      g.fill();
    }
  } else if (kind === 'town' || kind === 'factory') {
    let x = -40;
    while (x < SIL_W + 40) {
      const w = 60 + rnd() * 120;
      const h = 70 + rnd() * 130;
      g.fillRect(x, base - h, w, h);
      // 지붕
      g.beginPath();
      g.moveTo(x - 8, base - h);
      g.lineTo(x + w / 2, base - h - 26 - rnd() * 18);
      g.lineTo(x + w + 8, base - h);
      g.closePath();
      g.fill();
      if (kind === 'factory' && rnd() > 0.55) {
        const cx = x + w * (0.3 + rnd() * 0.4);
        g.fillRect(cx, base - h - 70 - rnd() * 60, 12 + rnd() * 10, 80 + rnd() * 60);
      }
      x += w + 10 + rnd() * 26;
    }
    // 전선 · 기둥
    g.strokeStyle = color;
    g.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const px = 40 + i * 180 + rnd() * 30;
      g.beginPath(); g.moveTo(px, base - 210 - rnd() * 40); g.lineTo(px, base); g.stroke();
    }
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(0, 260);
    g.quadraticCurveTo(SIL_W * 0.3, 300, SIL_W * 0.6, 255);
    g.quadraticCurveTo(SIL_W * 0.85, 225, SIL_W, 268);
    g.stroke();
  } else if (kind === 'city') {
    let x = -20;
    while (x < SIL_W + 20) {
      const w = 50 + rnd() * 90;
      const h = 110 + rnd() * 220;
      g.fillRect(x, base - h, w, h);
      g.save();
      g.globalAlpha = 0.5;
      for (let wy = base - h + 16; wy < base - 16; wy += 22) {
        for (let wx = x + 10; wx < x + w - 12; wx += 18) {
          if (rnd() > 0.62) g.fillRect(wx, wy, 6, 9);
        }
      }
      g.restore();
      x += w + 6 + rnd() * 18;
    }
  } else if (kind === 'towers') {
    for (let i = 0; i < 9; i++) {
      const x = 60 + i * 110 + rnd() * 30;
      const w = 26 + rnd() * 40;
      const h = 180 + rnd() * 250;
      g.fillRect(x, base - h, w, h);
      g.fillRect(x - 14, base - h - 18, w + 28, 14);
    }
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(SIL_W / 2, base - 330, 380, 90, 0, Math.PI, Math.PI * 2);
    g.stroke();
  } else if (kind === 'ruins') {
    for (let i = 0; i < 12; i++) {
      const x = rnd() * SIL_W;
      const w = 40 + rnd() * 70;
      const h = 90 + rnd() * 240;
      g.beginPath();
      g.moveTo(x, base);
      g.lineTo(x, base - h);
      g.lineTo(x + w * 0.4, base - h * (0.5 + rnd() * 0.4));
      g.lineTo(x + w, base - h * (0.3 + rnd() * 0.5));
      g.lineTo(x + w, base);
      g.closePath();
      g.fill();
    }
  } else {
    ridge(50, 320, 120);
  }

  return c;
}

function gradientCanvas(top, bottom, w = 8, h = 256) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, top);
  grd.addColorStop(1, bottom);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  return c;
}

/** 위는 투명, 아래로 갈수록 짙어지는 세로 알파 — 중경 레이어가 바닥에 붙어 보이게. */
function alphaRampCanvas() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.32, 'rgba(255,255,255,0)');
  grd.addColorStop(0.62, 'rgba(255,255,255,0.42)');
  grd.addColorStop(1, 'rgba(255,255,255,0.92)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 256);
  return c;
}

/** 광원 글로우 — 가운데가 밝고 가장자리가 사라지는 원. */
function glowCanvas(color) {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, `rgba(${color},0.95)`);
  grd.addColorStop(0.35, `rgba(${color},0.45)`);
  grd.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return c;
}

/* ------------------------------ 시점 조작 ------------------------------ */

const INTERACTIVE = 'button, a, input, select, textarea, label, [role="button"], [contenteditable], [data-secret-logo], .choice, .dialog, #activity, .sheet, .codex, .roll, #settings, .stage__panel';

/**
 * 드래그로 둘러보기 + 탭 세기(숨은 연출).
 *  · 무대(배경) 위에서만 동작하고, 버튼·대화창·선택지에서는 손대지 않는다.
 *  · 놓으면 관성으로 조금 더 돌다가 멈춘다. 두 번 톡 = 정면 복귀.
 *  · 같은 자리를 2.6초 안에 다섯 번 톡 → onSecret().
 */
class LookControls {
  constructor(surface, { onSecret, onTap, onReset } = {}) {
    this.surface = surface;
    this.onSecret = onSecret || null;
    this.onTap = onTap || null;
    this.onReset = onReset || null;
    this.yaw = 0;
    this.pitch = 0;
    this.ty = 0;
    this.tp = 0;
    this.vy = 0;
    this.vp = 0;
    this.dragging = false;
    this.moved = false;
    this.start = null;
    this.startYaw = 0;
    this.startPitch = 0;
    this.lastMove = 0;
    this.draggedAt = -1e9;
    this.taps = [];
    this._lastTap = 0;
    this._down = this._down.bind(this);
    this._move = this._move.bind(this);
    this._up = this._up.bind(this);
    this._cancel = this._cancel.bind(this);
    surface.addEventListener('pointerdown', this._down, { passive: true });
    surface.addEventListener('pointercancel', this._cancel, { passive: true });
  }

  _isInteractive(target) {
    return !!(target && target.closest && target.closest(INTERACTIVE));
  }

  _down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this._isInteractive(e.target)) return;
    if (this.start) return; // 이미 다른 손가락이 그리고 있다
    this.start = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    this.startYaw = this.ty;
    this.startPitch = this.tp;
    this.moved = false;
    this.dragging = false;
    this.vy = 0; this.vp = 0;
    window.addEventListener('pointermove', this._move, { passive: true });
    window.addEventListener('pointerup', this._up, { passive: true });
    window.addEventListener('pointercancel', this._cancel, { passive: true });
  }

  _move(e) {
    if (!this.start || e.pointerId !== this.start.id) return;
    const dx = e.clientX - this.start.x;
    const dy = e.clientY - this.start.y;
    if (!this.moved) {
      if (Math.abs(dx) + Math.abs(dy) < 10) return;
      this.moved = true;
      this.dragging = true;
      this.startYaw = this.ty;
      this.startPitch = this.tp;
      this.surface.classList.add('is-looking');
    }
    const k = 0.0034;
    const prev = this.ty;
    this.ty = clamp(this.startYaw + dx * k, -MAX_YAW, MAX_YAW);
    this.tp = clamp(this.startPitch - dy * k * 0.72, -MAX_PITCH, MAX_PITCH);
    const now = performance.now();
    const dt = Math.max(8, now - (this.lastMove || now - 16));
    this.vy = ((this.ty - prev) / dt) * 1000 * 0.55;
    this.lastMove = now;
  }

  _up(e) {
    if (!this.start || (e && e.pointerId !== this.start.id)) return;
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    window.removeEventListener('pointercancel', this._cancel);
    const held = performance.now() - this.start.t;
    const wasDrag = this.moved;
    this.start = null;
    this.moved = false;
    if (wasDrag) {
      this.dragging = false;
      this.draggedAt = performance.now();
      this.surface.classList.remove('is-looking');
      return;
    }
    if (held > 380) return;
    const now = performance.now();
    const gap = now - this._lastTap;
    this._lastTap = now;
    this.taps.push(now);
    this.taps = this.taps.filter((t) => now - t < 2600);
    this.onTap?.(e?.clientX || 0, e?.clientY || 0);
    if (this.taps.length >= 5) {
      // 다섯 번 연속 톡 — 숨은 연출. 이때는 정면 복귀를 하지 않는다.
      this.taps.length = 0;
      this._lastTap = 0;
      clearTimeout(this._resetTimer);
      this.onSecret?.();
      return;
    }
    // 두 번 톡 — 조금 기다렸다가 정면으로 돌린다(다섯 번 톡과 겹치지 않게).
    if (gap < 360) {
      clearTimeout(this._resetTimer);
      this._resetTimer = setTimeout(() => {
        if (!this.taps.length) return;
        this.ty = 0; this.tp = 0; this.vy = 0; this.vp = 0;
        this.taps.length = 0;
        this._lastTap = 0;
        this.onReset?.();
      }, 320);
    }
  }

  _cancel() {
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    window.removeEventListener('pointercancel', this._cancel);
    this.start = null;
    this.moved = false;
    this.dragging = false;
    this.surface.classList.remove('is-looking');
  }

  /** 방금 드래그였는가 — 드래그 끝의 click 이 대사 넘김으로 새지 않게. */
  consumedDrag() {
    return performance.now() - this.draggedAt < 420;
  }

  update(dt) {
    if (!this.dragging) {
      // 관성
      this.ty = clamp(this.ty + this.vy * dt, -MAX_YAW, MAX_YAW);
      this.tp = clamp(this.tp + this.vp * dt, -MAX_PITCH, MAX_PITCH);
      const damp = Math.pow(0.12, dt);
      this.vy *= damp;
      this.vp *= damp;
      if (Math.abs(this.vy) < 0.0008) this.vy = 0;
      if (Math.abs(this.vp) < 0.0008) this.vp = 0;
    }
    const ease = 1 - Math.exp(-9 * dt);
    this.yaw = lerp(this.yaw, this.ty, ease);
    this.pitch = lerp(this.pitch, this.tp, ease);
  }

  dispose() {
    clearTimeout(this._resetTimer);
    this.surface.removeEventListener('pointerdown', this._down);
    this.surface.removeEventListener('pointercancel', this._cancel);
    this._cancel();
  }
}

/* ------------------------------- 디오라마 ------------------------------- */

export class Diorama {
  constructor({ canvas, surface, mode = 'play', onFallback = null, onSecret = null, onTap = null, onLook = null }) {
    this.canvas = canvas;
    this.surface = surface;
    this.mode = mode;
    this.aspect = 1;
    this.width = 1;
    this.height = 1;
    this.onFallback = onFallback;
    this.ready = false;
    this.disabled = false;
    this.frames = 0;
    this.fps = 0;
    this.frameMs = 16;
    this.slowSince = 0;
    this.degraded = 0;
    this.qIndex = 0;
    this.software = false;
    this._lastDegrade = 0;
    this.time = 0;
    this.artKey = 'joseon';
    this.visualEra = 'joseon';
    this.phase = 'night';
    this.weather = 'snow';
    this.sceneText = '';
    this.turn = 1;
    this.aura = 0;
    this.auraOn = false;
    // v13 — 3D 단서 핫스팟 · 줌인 조사 · 손전등
    this.clues = [];
    this.scan = null;
    this.torch = null;
    this.scanDim = 0;
    this.pivot = new THREE.Vector3(0, 0, -60);
    this.radius = 152;
    this.probe = null;
    this.pulseAmt = 0;
    this.focusAmt = 0;
    this.focusOn = false;
    this.mood = this.moodFor();
    this.textures = new Map();
    this.maxFps = mode === 'title' ? 30 : 30;
    this.reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this._raf = 0;
    this._last = 0;
    this._acc = 0;
    this._visible = true;
    this.build();
    this.look = new LookControls(surface, {
      onSecret: () => onSecret?.(),
      onTap: (x, y) => onTap?.(x, y),
      onReset: () => this.flashHint(),
    });
    this.onLookChange = onLook;
    this.resize();
    this.start();
  }

  /* --- 장면 → 분위기 --- */
  moodFor() {
    const pal = ART_PALETTE[this.artKey] || ART_PALETTE.joseon;
    const ph = PHASE[this.phase] || PHASE.night;
    const place = PLACES.find((p) => p.re.test(this.sceneText || '')) || PLACE_DEFAULT;
    const light = LIGHTS[place.light] || LIGHTS.lamp;
    const particle = WEATHER_PARTICLE[this.weather] || 'dust';
    return {
      pal, ph, place, light,
      fogColor: new THREE.Color(pal.fog).lerp(new THREE.Color(pal.sky[1]), 0.5).lerp(new THREE.Color(ph.fog), 0.45).getHex(),
      // 월드 단위(카메라 96 거리)에 맞춘 안개 농도 — 너무 짙으면 원경이 지워진다.
      fogDensity: 0.0026 * place.fog * (this.weather === 'mist' ? 1.45 : 1) * (this.weather === 'snow' ? 1.2 : 1),
      ambColor: new THREE.Color(ph.amb),
      ambIntensity: ph.ambI * (this.weather === 'snow' ? 1.12 : 1),
      keyColor: new THREE.Color(light.color),
      keyIntensity: light.intensity * ph.keyMul,
      keyPos: new THREE.Vector3(light.pos[0], light.pos[1], light.pos[2]),
      keyDistance: light.distance,
      flicker: light.flicker,
      particle,
      particleMul: ph.particle * (this.weather === 'snow' ? 1.25 : 1),
      pitch: place.pitch,
      zoom: place.zoom,
      panYaw: (place.pan * Math.PI) / 180,
      sil: place.sil,
      sky: [new THREE.Color(pal.sky[0]).lerp(new THREE.Color(ph.fog), 0.25), new THREE.Color(pal.sky[1]).lerp(new THREE.Color(ph.fog), 0.3)],
      rim: new THREE.Color(pal.rim),
      glow: new THREE.Color(pal.key),
    };
  }

  /* --- 씬 구성 --- */
  build() {
    const canvas = this.canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, alpha: false, powerPreference: 'low-power', stencil: false, depth: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x07080a, 1);
    this.renderer.autoClear = true;
    // 소프트웨어 렌더(헤드리스·저사양)면 처음부터 낮은 품질로 시작한다.
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      this.software = /swiftshader|software|llvmpipe|basic render|mesa offscreen/i.test(name);
    } catch { this.software = false; }
    if (this.software) { this.qIndex = Q_STEPS.length - 1; this.maxFps = Q_FPS[Q_FPS.length - 1]; }
    if (this.renderer.outputColorSpace !== undefined && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0a0b12, 0.012);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 600);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0, 0, CAM_Z);

    this.ambient = new THREE.AmbientLight(0x8090a8, Number(this.mood?.ambIntensity ?? 0.6));
    this.scene.add(this.ambient);

    this.keyLight = new THREE.PointLight(0xffb066, 20, 80, 2);
    this.keyLight.position.set(-10, -6, 10);
    this.scene.add(this.keyLight);

    this.auraLightA = new THREE.PointLight(0xffd27a, 0, 120, 2);
    this.auraLightA.position.set(-18, 16, -6);
    this.auraLightB = new THREE.PointLight(0x8be3ff, 0, 120, 2);
    this.auraLightB.position.set(20, 10, -10);
    this.scene.add(this.auraLightA, this.auraLightB);


    this.root = new THREE.Group();
    this.scene.add(this.root);

    // 하늘
    this.skyMat = new THREE.MeshBasicMaterial({ color: 0x0a0b12, fog: false, depthWrite: false });
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.skyMat);
    this.sky.position.z = -150;
    this.sky.renderOrder = 0;
    this.root.add(this.sky);

    // 원경 · 중경 — 같은 그림, 다른 Z
    const artMat = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 1 });
    this.farMat = artMat();
    this.farMat.color.setRGB(1.22, 1.2, 1.18);
    this.far = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.farMat);
    this.far.position.z = -82;
    this.far.renderOrder = 1;
    this.root.add(this.far);

    const ramp = new THREE.CanvasTexture(alphaRampCanvas());
    this.rampTex = ramp;
    this.midMat = artMat();
    this.midMat.alphaMap = ramp;
    this.midMat.opacity = 0.5;
    this.mid = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.midMat);
    this.mid.position.z = -26;
    this.mid.renderOrder = 2;
    this.root.add(this.mid);

    // 전경 실루엣 두 겹 (MeshStandardMaterial — 광원을 실제로 받는다)
    const silMat = (color, opacity) => new THREE.MeshStandardMaterial({
      color, roughness: 1, metalness: 0, transparent: true, opacity,
      emissive: 0x000000, depthWrite: false,
    });
    this.silFarMat = silMat(0x05060a, 0.95);
    this.silFar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.silFarMat);
    this.silFar.position.z = -52;
    this.silFar.renderOrder = 3;
    this.root.add(this.silFar);

    this.silNearMat = silMat(0x030407, 0.86);
    this.silNear = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.silNearMat);
    this.silNear.position.z = -6;
    this.silNear.renderOrder = 4;
    this.root.add(this.silNear);

    // 바닥 — 디오라마의 받침
    this.floorMat = new THREE.MeshStandardMaterial({ color: 0x090a0d, roughness: 0.94, metalness: 0 });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.set(0, -10, -14);
    this.root.add(this.floor);

    // 광원 글로우
    this.glowTex = new THREE.CanvasTexture(glowCanvas('255,200,140'));
    this.glowTex.colorSpace = THREE.SRGBColorSpace;
    this.glowMat = new THREE.SpriteMaterial({
      map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85, fog: false,
    });
    this.glow = new THREE.Sprite(this.glowMat);
    this.glow.scale.set(46, 46, 1);
    this.glow.position.set(-10, -5, 12);
    this.root.add(this.glow);
    // 손전등 — 어두운 장면에서 화면을 비추는 불빛(3D 스포트라이트).
    this.torch = new THREE.PointLight(0xfff0cf, 0, 130, 1.6);
    this.torch.position.set(0, 0, 20);
    this.scene.add(this.torch);
    this.torchGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      opacity: 0, fog: false, color: 0xfff2d8,
    }));
    this.torchGlow.scale.setScalar(34);
    this.root.add(this.torchGlow);

    this.particles = null;
    this.buildParticles();
    this.layout();
  }

  /* --- 파티클 --- */
  buildParticles() {
    const kind = this.mood?.particle || 'dust';
    const style = PARTICLE_STYLE[kind] || PARTICLE_STYLE.dust;
    const soft = this.software ? 0.62 : 1;
    const count = Math.round(clamp(style.count * (this.mood?.particleMul || 1) * soft, 26, 420));
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
   	const vel = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const sway = new Float32Array(count);
    const blink = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 260;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 140;
      pos[i * 3 + 2] = -70 + Math.random() * 82;
      const jitter = 0.55 + Math.random() * 0.9;
      vel[i * 3] = style.vel[0] * jitter;
      vel[i * 3 + 1] = style.vel[1] * jitter;
      vel[i * 3 + 2] = style.vel[2] * jitter;
      size[i] = style.size * (0.5 + Math.random() * 1.1);
      phase[i] = Math.random() * Math.PI * 2;
      sway[i] = style.sway * (0.4 + Math.random());
      blink[i] = style.blink;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
    geo.setAttribute('aBlink', new THREE.BufferAttribute(blink, 1));

    this.pMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(style.color) },
        uOpacity: { value: style.opacity * (this.reduce ? 0.7 : 1) },
        uSoft: { value: style.soft },
        uStreak: { value: style.streak },
        uAura: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        attribute vec3 aVel;
        attribute float aSize;
        attribute float aPhase;
        attribute float aSway;
        attribute float aBlink;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float t = uTime;
          p += aVel * t;
          p.x += sin(t * 0.7 + aPhase) * aSway * 6.0;
          p.z += cos(t * 0.45 + aPhase) * aSway * 2.0;
          p.y = mod(p.y + 70.0, 150.0) - 70.0;
          p.x = mod(p.x + 130.0, 260.0) - 130.0;
          p.z = mod(p.z + 70.0, 86.0) - 70.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * (300.0 / max(1.0, -mv.z));
          float blink = mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * sin(t * 1.7 + aPhase)), aBlink);
          vAlpha = blink;
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uSoft;
        uniform float uStreak;
        uniform float uAura;
        varying float vAlpha;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d) * 2.0;
          float a = pow(smoothstep(1.0, 0.0, r), uSoft);
          if (uStreak > 0.5) {
            a = smoothstep(1.0, 0.0, abs(d.x) * 7.0) * smoothstep(1.0, 0.15, abs(d.y) * 1.9);
          }
          vec3 col = mix(uColor, vec3(1.0, 0.85, 0.55), uAura * 0.75);
          gl_FragColor = vec4(col, a * uOpacity * vAlpha);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, this.pMat);
    this.points.frustumCulled = false;
    this.root.add(this.points);
  }

  /* --- 배치 --- */
  viewAt(z) {
    const dist = this.camera.position.z - z;
    const h = 2 * Math.tan((FOV * Math.PI) / 360) * dist;
    return { h, w: h * this.aspect };
  }

  coverAt(z, texAspect, over = 1.06) {
    const v = this.viewAt(z);
    const viewAspect = v.w / v.h;
    let w;
    let h;
    // cover — 그림이 화면을 빈틈없이 덮도록 큰 쪽을 기준으로 맞춘다.
    if (texAspect > viewAspect) { h = v.h; w = v.h * texAspect; } else { w = v.w; h = v.w / texAspect; }
    return { w: w * over, h: h * over };
  }

  layout() {
    if (!this.renderer) return;
    const v = this.viewAt(-150);
    this.sky.scale.set(v.w * 1.18, v.h * 1.2, 1);
    const farA = this.farTex ? this.farTex.image.width / this.farTex.image.height : 16 / 9;
    // 둘러보기(±25°)로 시야가 옆으로 밀리는 만큼 원경·중경을 넉넉히 깐다.
    const fs = this.coverAt(-82, farA, 1.45);
    this.far.scale.set(fs.w, fs.h, 1);
    const ms = this.coverAt(-22, farA, 2.1);
    this.mid.scale.set(ms.w, ms.h, 1);
    this.mid.position.y = -ms.h * 0.16;
    const vf = this.viewAt(-52);
    const farH = vf.h * 0.4;
    this.silFar.scale.set(vf.w * 1.9, farH, 1);
    this.silFar.position.y = -vf.h * 0.5 + vf.h * 0.14 + farH / 2;
    const vn = this.viewAt(-6);
    const nearH = vn.h * 0.26;
    this.silNear.scale.set(vn.w * 2.7, nearH, 1);
    this.silNear.position.y = -vn.h * 0.5 + vn.h * 0.1 + nearH / 2;
    const vfl = this.viewAt(-14);
    this.floor.scale.set(vfl.w * 2.4, vfl.h * 1.6, 1);
    this.floor.position.y = -vfl.h * 0.5 + 2;
  }

  resize() {
    if (!this.renderer) return;
    const rect = this.surface.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.width = w; this.height = h;
    this.aspect = w / h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * Q_STEPS[this.qIndex]);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.layout();
    this.renderOnce();
  }

  /* --- 상태 반영 --- */
  setEra(visualEra, artKey) {
    const key = ART_PALETTE[artKey] ? artKey : this.artKey;
    const changed = key !== this.artKey || visualEra !== this.visualEra;
    this.visualEra = visualEra || this.visualEra;
    this.artKey = key;
    if (changed) {
      this.mood = this.moodFor();
      this.paintSky();
      this.buildSilhouette(true);
    }
    this.applyMood();
  }

  setPhase(phase) {
    if (!PHASE[phase] || phase === this.phase) return;
    this.phase = phase;
    this.mood = this.moodFor();
    this.applyMood();
    this.paintSky();
  }

  setWeather(kind) {
    const next = WEATHER_PARTICLE[kind] ? kind : 'dust';
    if (next === this.weather && this.points) return;
    this.weather = next;
    this.mood = this.moodFor();
    this.rebuildParticles();
    this.applyMood();
  }

  setScene({ text, turn } = {}) {
    const nextText = text || '';
    const placeChanged = (PLACES.find((p) => p.re.test(nextText)) || PLACE_DEFAULT).key
      !== (PLACES.find((p) => p.re.test(this.sceneText || '')) || PLACE_DEFAULT).key;
    this.sceneText = nextText;
    this.turn = turn || 1;
    this.mood = this.moodFor();
    this.applyMood();
    if (placeChanged) this.buildSilhouette(false);
  }

  setArt(url) {
    if (!url || url === this.artUrl) return;
    this.artUrl = url;
    const hit = this.textures.get(url);
    if (hit) { this.useTexture(hit); return; }
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        this.textures.set(url, tex);
        if (this.artUrl === url) this.useTexture(tex);
      },
      undefined,
      () => { /* 그림이 없어도 하늘·실루엣만으로 무대는 선다 */ },
    );
  }

  useTexture(tex) {
    this.farTex = tex;
    this.farMat.map = tex;
    this.farMat.needsUpdate = true;
    // 중경은 같은 그림을 흐리게 — 초점이 나간 앞쪽 판처럼 보여야 복제처럼 보이지 않는다.
    const blur = this.blurFrom(tex.image);
    if (blur) {
      this._midTex?.dispose?.();
      this._midTex = blur;
      this.midMat.map = blur;
      this.midMat.needsUpdate = true;
    }
    this.layout();
    this.renderOnce();
  }

  /** 그림을 작게 줄여 흐리게 구운 텍스처 — 중경(보케)용. */
  blurFrom(img) {
    if (!img || !img.width) return null;
    try {
      const w = 200;
      const h = Math.max(2, Math.round((w * img.height) / img.width));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      if (!g) return null;
      g.filter = 'blur(9px)';
      g.drawImage(img, -12, -12, w + 24, h + 24);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      return t;
    } catch {
      return null;
    }
  }

  paintSky() {
    const m = this.mood || this.moodFor();
    const key = `${m.sky[0].getHexString()}-${m.sky[1].getHexString()}`;
    if (this._skyKey === key) return;
    this._skyKey = key;
    const canvas = gradientCanvas(`#${m.sky[0].getHexString()}`, `#${m.sky[1].getHexString()}`);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._skyTex?.dispose?.();
    this._skyTex = tex;
    this.skyMat.map = tex;
    this.skyMat.needsUpdate = true;
  }

  buildSilhouette(force) {
    const pal = ART_PALETTE[this.artKey] || ART_PALETTE.joseon;
    const kind = pal.sil;
    const seed = this.artKey.length + (this.mood?.place?.key?.length || 3);
    if (!force && this._silKind === `${kind}${seed}`) return;
    this._silKind = `${kind}${seed}`;
    const far = new THREE.CanvasTexture(silCanvas(kind, `#${(pal.tint || '#07080a').replace('#', '')}`, seed));
    far.colorSpace = THREE.SRGBColorSpace;
    const near = new THREE.CanvasTexture(silCanvas(kind, '#04050a', seed + 5));
    near.colorSpace = THREE.SRGBColorSpace;
    for (const t of [far, near]) {
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.wrapS = THREE.MirroredRepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
    }
    far.repeat.set(1, 1);
    near.repeat.set(2, 1);
    for (const mesh of [this.silFar, this.silNear]) {
      if (mesh.material.map) mesh.material.map.dispose();
    }
    this.silFarMat.map = far;
    this.silFarMat.needsUpdate = true;
    this.silNearMat.map = near;
    this.silNearMat.needsUpdate = true;
    this.silFarMat.color = new THREE.Color(pal.tint || '#07080a').multiplyScalar(0.85);
    this.silNearMat.color = new THREE.Color(0x03040a);
  }

  rebuildParticles() {
    if (!this.points) return;
    this.root.remove(this.points);
    this.points.geometry.dispose();
    this.pMat.dispose();
    this.buildParticles();
    this.renderOnce();
  }

  applyMood() {
    if (!this.renderer) return;
    const m = this.mood;
    if (!m) return;
    this.scene.fog.color.setHex(m.fogColor);
    this.scene.fog.density = m.fogDensity;
    this.ambient.color.copy(m.ambColor);
    this.ambient.intensity = m.ambIntensity;
    this.keyLight.color.copy(m.keyColor);
    this.keyLight.intensity = m.keyIntensity;
    this.keyLight.position.copy(m.keyPos);
    this.keyLight.distance = m.keyDistance;
    this.glowMat.color.copy(m.glow);
    this.glow.position.copy(m.keyPos);
    this.glow.scale.setScalar(clamp(m.keyDistance * 0.7, 24, 70));
    this.silFarMat.emissive = m.rim.clone().multiplyScalar(0.05);
    this.silNearMat.emissive = m.rim.clone().multiplyScalar(0.03);
    if (this.pMat) this.pMat.uniforms.uTime.value = Math.min(600, this.time);
    this.renderOnce();
  }

  /* --- 연출 --- */

  /** 단서·소지품 획득, 인터랙션 성공 — 빛이 크게 한 번 숨쉰다. */
  pulse(kind = 'gain') {
    if (this.disabled) return;
    this.pulseAmt = kind === 'fail' ? -1 : 1;
    this.pulseTone = kind === 'fail' ? new THREE.Color(0xff5a3c) : new THREE.Color(0xffd08a);
    this.renderOnce();
  }

  /** 선택지 고를 때 — 카메라가 살짝 다가간다. */
  focus(on) {
    this.focusOn = !!on;
  }

  /** 숨은 연출 — 하늘과 등불이 금빛·오로라로 물든다. */
  secretAura(on) {
    this.auraOn = !!on;
    if (on) {
      this.auraLightsOn = true;
      this.renderOnce();
    }
  }

  /** 두 번 탭 복귀 — 안내를 잠깐 보여 준다. */
  flashHint() {
    if (!this.surface) return;
    this.surface.classList.add('is-recentred');
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => this.surface.classList.remove('is-recentred'), 900);
  }

  /* --- 루프 --- */
  renderOnce() {
    if (!this.renderer || this.disabled) return;
    try {
      this.updateCamera(0);
      this.renderer.render(this.scene, this.camera);
    } catch (e) {
      this.fail(e);
    }
  }

  updateCamera(dt) {
    const m = this.mood || this.moodFor();
    const t = this.time;
    const idleYaw = this.reduce ? 0 : Math.sin(t * 0.11) * 0.012 + Math.sin(t * 0.043) * 0.007;
    const idlePitch = this.reduce ? 0 : Math.cos(t * 0.09) * 0.006;
    const turnPan = ((this.turn % 5) - 2) * 0.006;
    const yaw = clamp(this.look.yaw + m.panYaw + idleYaw + turnPan, -MAX_YAW, MAX_YAW);
    const pitchBase = m.pitch + this.focusAmt * -0.02;
    const pitch = clamp(this.look.pitch + pitchBase + idlePitch, -MAX_PITCH, MAX_PITCH);
    // 디오라마 가운데를 중심으로 카메라가 돈다 — 원경은 거의 제자리, 근경은 크게 흔들린다.
    const zoom = m.zoom + this.focusAmt * -10 + Math.max(0, this.pulseAmt) * -1.6;
    // 단서 조사 중에는 그 좌표를 중심으로 — 부드럽게 이동하고, 닫으면 제자리로.
    const wantPivot = this.probe ? this.probe.pos : new THREE.Vector3(0, 0, PIVOT_Z);
    const wantR = this.probe ? 62 : ORBIT_R - zoom;
    // 조사 중에는 카메라 앞을 가로막는 바닥·근경 판을 걷어 낸다.
    const probing = !!this.probe;
    if (this.floor) this.floor.visible = !probing;
    if (this.silNear) this.silNear.visible = !probing;
    if (this.mid) this.mid.visible = !probing;
    const k = 1 - Math.exp(-(dt || 0.016) * 4.2);
    this.pivot.lerp(wantPivot, k);
    this.radius = lerp(this.radius, wantR, k);
    const r = this.radius;
    const cp = Math.cos(pitch);
    const drift = this.reduce ? 0 : Math.sin(t * 0.23) * 0.5;
    this.camera.position.set(
      this.pivot.x + Math.sin(yaw) * r * cp + drift,
      this.pivot.y - Math.sin(pitch) * r + (this.reduce ? 0 : Math.cos(t * 0.19) * 0.35),
      this.pivot.z + Math.cos(yaw) * r * cp,
    );
    this.camera.lookAt(this.pivot);
    this.camera.rotation.z = this.reduce ? 0 : Math.sin(t * 0.07) * 0.004;
    // 시점이 실제로 움직였을 때만 알린다(매 프레임 호출하면 힌트가 계속 지워진다).
    const moved = Math.abs(this.look.yaw - (this._emitYaw || 0)) > 0.004
      || Math.abs(this.look.pitch - (this._emitPitch || 0)) > 0.004;
    if (moved) {
      this._emitYaw = this.look.yaw;
      this._emitPitch = this.look.pitch;
      this.onLookChange?.(this.look.yaw, this.look.pitch);
    }
  }

  step(dt) {
    const m = this.mood || this.moodFor();
    this.time += dt;
    // 매 프레임 기준값으로 되돌린 뒤 연출을 얹는다(오로라·펄스 잔상이 남지 않게).
    this.scene.fog.color.setHex(m.fogColor);
    this.scene.fog.density = m.fogDensity;
    this.ambient.color.copy(m.ambColor);
    this.ambient.intensity = m.ambIntensity;
    this.keyLight.color.copy(m.keyColor);
    this.look.update(dt);
    this.focusAmt = lerp(this.focusAmt, this.focusOn ? 1 : 0, 1 - Math.exp(-3.2 * dt));
    this.pulseAmt = this.pulseAmt * Math.pow(0.02, dt);

    // 광원 숨결
    const flick = m.flicker ? (1 + Math.sin(this.time * 9.3) * m.flicker * 0.4 + (Math.random() - 0.5) * m.flicker) : 1;
    this.keyLight.intensity = m.keyIntensity * flick * (1 + Math.max(0, this.pulseAmt) * 2.4);
    if (this.pulseAmt < -0.02) this.keyLight.color.copy(this.pulseTone || m.keyColor);
    this.glowMat.opacity = clamp(0.55 * flick + Math.max(0, this.pulseAmt) * 0.8, 0, 1.6);

    // 숨은 연출 — 오로라
    this.aura = lerp(this.aura, this.auraOn ? 1 : 0, 1 - Math.exp(-2.4 * dt));
    this.auraLightA.intensity = this.aura * 90;
    this.auraLightB.intensity = this.aura * 70;
    if (this.aura > 0.01) {
      this.scene.fog.color.lerp(new THREE.Color(0x2a2038), this.aura * 0.5);
      this.scene.fog.density = m.fogDensity * (1 - this.aura * 0.35);
      this.ambient.color.lerp(new THREE.Color(0xffe6b0), this.aura * 0.6);
    }
    this.pMat.uniforms.uAura.value = this.aura;
    if (this.pMat) this.pMat.uniforms.uTime.value = Math.min(600, this.time);

    // 손전등 — 켜져 있으면 주변광과 안개를 눌러 어둡게 만들고, 불빛 자리만 밝힌다.
    this.scanDim = lerp(this.scanDim, this.scan ? 1 : 0, 1 - Math.exp(-3.4 * dt));
    if (this.scanDim > 0.01) {
      this.ambient.intensity *= 1 - 0.72 * this.scanDim;
      this.keyLight.intensity *= 1 - 0.6 * this.scanDim;
      this.scene.fog.color.multiplyScalar(1 - 0.35 * this.scanDim);
      this.torch.intensity = 70 * this.scanDim * (0.92 + Math.sin(this.time * 11) * 0.08);
      this.torchGlow.material.opacity = 0.42 * this.scanDim;
    } else if (this.torch) {
      this.torch.intensity = 0;
      this.torchGlow.material.opacity = 0;
    }

    // 단서 핫스팟 — 은은하게 숨 쉰다.
    for (const c of this.clues) {
      if (!c.sprite) continue;
      const pulse = 0.62 + 0.38 * Math.sin(this.time * 2.1 + (c.phase || 0));
      c.sprite.material.opacity = c.found ? 0 : 0.55 * pulse;
      c.sprite.scale.setScalar(5.4 + pulse * 1.8);
    }

    this.updateCamera(dt);
  }

  loop(now) {
    if (this.disabled) return;
    this._raf = requestAnimationFrame(this.loopBound);
    if (!this._last) this._last = now;
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    this._acc = Math.min(this._acc + dt, 1);
    const stepMs = 1000 / this.maxFps;
    if (this._acc * 1000 < stepMs) return;
    const step = this._acc;
    this._acc = 0;
    const t0 = performance.now();
    try {
      this.step(step);
      this.renderer.render(this.scene, this.camera);
    } catch (e) {
      this.fail(e);
      return;
    }
    const cost = performance.now() - t0;
    this.frameMs = this.frameMs * 0.85 + Math.min(60, cost) * 0.15;
    this.frames++;
    this._rendered = (this._rendered || 0) + 1;
    if (now - (this._fpsAt || 0) > 1000) {
      this.fps = Math.round((this.frames * 1000) / Math.max(1, now - (this._fpsAt || now)));
      this.frames = 0;
      this._fpsAt = now;
      // 실제 프레임 간격이 목표보다 크게 벌어지면(소프트웨어 렌더·저사양) 스스로 품질을 낮춘다.
      const gap = now - (this._prevFrameAt || now);
      this._prevFrameAt = now;
      if (gap > (1000 / this.maxFps) * 1.9 && this._rendered > 20) this.degrade();
    }
  }

  /**
   * 바깥(2D 무대)이 잰 실제 fps 를 알려 준다 — 낮은 상태가 이어질 때만 품질을 낮춘다.
   */
  noteFps(fps) {
    if (this.disabled) return;
    if (!Number.isFinite(fps) || fps <= 0) return;
    // 최저 품질에서는 조금 느린 것으로 3D 를 접지 않는다 — 정말 느릴 때만.
    const floor = this.qIndex >= Q_STEPS.length - 1 ? 20 : 34;
    if (fps >= floor) { this.slowStreak = 0; return; }
    this.slowStreak = (this.slowStreak || 0) + 1;
    if (this.slowStreak < 2) return;
    this.degrade();
  }

  /** 한 단계 품질을 낮춘다. 바닥까지 내려가도 오래 느리면 3D 를 접는다. */
  degrade() {
    if (this.disabled) return;
    const now = performance.now();
    if (now - this._lastDegrade < 900) return;
    this._lastDegrade = now;
    if (this.qIndex >= Q_STEPS.length - 1) {
      // 바닥 품질에서도 계속 느릴 때만 2D 로 돌아간다(잠깐 튄 fps 로는 접지 않는다).
      if ((this.slowStreak || 0) >= 6) this.fail();
      return;
    }
    this.slowStreak = 0;
    this.qIndex += 1;
    this.maxFps = Q_FPS[this.qIndex];
    try {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * Q_STEPS[this.qIndex]);
      this.renderer.setSize(this.width, this.height, false);
    } catch { /* noop */ }
  }

  /** 화면 캡처·시험용 — 품질을 직접 지정한다(0 = 최고). */
  setQuality(index = 0) {
    const i = clamp(Number(index) || 0, 0, Q_STEPS.length - 1);
    this.qIndex = i;
    this.maxFps = Q_FPS[i];
    try {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * Q_STEPS[i]);
      this.renderer.setSize(this.width, this.height, false);
    } catch { /* noop */ }
    this.renderOnce();
  }

  /* --------------------- v13: 단서 핫스팟 · 줌인 조사 · 손전등 --------------------- */

  glowSprite(color, size = 6) {
    const mat = new THREE.SpriteMaterial({
      map: this.glowTex, color, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0.5, fog: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.setScalar(size);
    return sp;
  }

  /** 이 장면의 단서 핫스팟을 3D 공간에 세운다. */
  setClues(list = []) {
    for (const c of this.clues) {
      this.root.remove(c.sprite);
      c.sprite.material?.dispose?.();
    }
    this.clues = [];
    if (!this.renderer) return;
    (list || []).forEach((c, i) => {
      const sp = this.glowSprite(0xffd98a, 6);
      sp.position.set(c.at[0], c.at[1], c.at[2]);
      sp.renderOrder = 6;
      this.root.add(sp);
      this.clues.push({ id: c.id, at: c.at, sprite: sp, phase: i * 2.1, found: false });
    });
    this.renderOnce();
  }

  /** 단서 하나를 조사 — 카메라가 그 좌표로 다가간다. */
  probeTo(id) {
    const c = this.clues.find((x) => x.id === id);
    if (!c) return false;
    this.probe = { id, pos: c.sprite.position.clone() };
    return true;
  }

  releaseProbe() {
    this.probe = null;
  }

  markClueFound(id) {
    const c = this.clues.find((x) => x.id === id);
    if (c) { c.found = true; c.sprite.material.opacity = 0; c.sprite.visible = false; }
  }

  /** 월드 좌표 → 무대 안 CSS 픽셀. */
  projectPoint(v3) {
    if (!this.camera || !this.surface) return null;
    const p = v3.clone().project(this.camera);
    if (p.z > 1) return null;
    const rect = this.surface.getBoundingClientRect();
    return { x: (p.x * 0.5 + 0.5) * rect.width, y: (-p.y * 0.5 + 0.5) * rect.height, w: rect.width, h: rect.height };
  }

  clueScreen(id) {
    const c = this.clues.find((x) => x.id === id);
    if (!c) return null;
    return this.projectPoint(c.sprite.position);
  }

  clueScreenAll() {
    return this.clues.map((c) => ({ id: c.id, ...(this.clueScreen(c.id) || {}) })).filter((x) => x.x != null);
  }

  /** 탭 지점 근처의 단서 — 화면 44px 이내. */
  hitClue(clientX, clientY) {
    if (!this.surface || !this.clues.length) return null;
    const rect = this.surface.getBoundingClientRect();
    let best = null;
    let bestD = 46;
    for (const c of this.clues) {
      if (c.found) continue;
      const p = this.projectPoint(c.sprite.position);
      if (!p) continue;
      const d = Math.hypot(p.x - (clientX - rect.left), p.y - (clientY - rect.top));
      if (d < bestD) { bestD = d; best = c.id; }
    }
    return best;
  }

  /** 손전등 탐색 시작 — 불빛은 화면 포인터를 따라간다. */
  startScan(spots = []) {
    this.scan = {
      spots: spots.map((sp, i) => {
        const sprite = this.glowSprite(0xbfe9ff, 4);
        sprite.position.set(sp.at[0], sp.at[1], sp.at[2]);
        sprite.material.opacity = 0;
        sprite.visible = false;
        this.root.add(sprite);
        return { id: sp.id, at: sp.at, sprite, phase: i * 1.7, found: false };
      }),
    };
    this.renderOnce();
  }

  aimTorch(ndcX, ndcY) {
    if (!this.torch || !this.camera) return;
    const v = new THREE.Vector3(clamp(ndcX, -1, 1), clamp(ndcY, -1, 1), 0.5).unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const dz = Math.min(-0.08, dir.z);
    const dist = clamp((-26 - this.camera.position.z) / dz, 18, 140);
    this.torch.position.copy(this.camera.position).add(dir.multiplyScalar(dist));
    if (this.torchGlow) this.torchGlow.position.copy(this.torch.position);
    this.renderOnce();
  }

  scanPositions() {
    if (!this.scan) return [];
    return this.scan.spots.map((s) => ({ id: s.id, found: s.found, ...(this.projectPoint(s.sprite.position) || {}) }));
  }

  markScanFound(id) {
    if (!this.scan) return false;
    const s = this.scan.spots.find((x) => x.id === id);
    if (!s || s.found) return false;
    s.found = true;
    s.sprite.visible = true;
    s.sprite.material.opacity = 0.9;
    return true;
  }

  scanFoundCount() {
    return this.scan ? this.scan.spots.filter((s) => s.found).length : 0;
  }

  stopScan() {
    if (!this.scan) return;
    for (const s of this.scan.spots) { this.root.remove(s.sprite); s.sprite.material?.dispose?.(); }
    this.scan = null;
    this.renderOnce();
  }

  /** 3D 를 접고 2D 무대로 — 콘솔 오류 없이 조용히. */
  fail() {
    if (this.disabled) return;
    this.disabled = true;
    this.ready = false;
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    try { this.look?.dispose(); } catch { /* noop */ }
    try {
      this.scene?.traverse?.((o) => {
        o.geometry?.dispose?.();
        if (o.material && !Array.isArray(o.material)) o.material.dispose?.();
      });
      // GL 컨텍스트를 실제로 반납한다 — 여러 페이지가 동시에 뜨는 환경에서 렌더러가 죽지 않게.
      this.renderer?.forceContextLoss?.();
      this.renderer?.dispose?.();
    } catch { /* noop */ }
    this.onFallback?.();
  }

  start() {
    if (this.disabled) return;
    if (!this.loopBound) this.loopBound = this.loop.bind(this);
    if (this._raf) return;
    this.ready = true;
    this._last = 0;
    this._raf = requestAnimationFrame(this.loopBound);
  }

  stop() {
    cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  setPaused(on) {
    if (on) this.stop();
    else this.start();
  }

  dispose() {
    this.fail();
  }
}

/**
 * 3D 무대를 만든다. 하나라도 걸리면 null — 부르는 쪽이 2D 로 계속 간다.
 * @returns {Promise<Diorama|null>}
 */
export async function createStage3D(opts) {
  try {
    if (opts?.reduce === true) return null;
    if (!webglSupported()) return null;
    const th = await loadThree();
    if (!th) return null;
    if (!opts?.canvas || !opts?.surface) return null;
    // 컨텍스트 상실(모바일 백그라운드·GPU 리셋) — 조용히 2D 로 넘긴다.
    const dio = new Diorama(opts);
    opts.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      dio.fail();
    }, { once: true });
    return dio;
  } catch {
    return null;
  }
}

/** 시험·디버그용 — 지금 THREE 가 준비됐는지. */
export function threeReady() {
  return !!THREE;
}
