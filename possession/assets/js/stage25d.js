/**
 * stage25d.js — v17 2.5D 시네마틱 무대.
 *
 * 예전 v12~v16 무대는 Three.js 로 360° 원통을 둘러쌌다. 그림을 원통에 감고
 * 거울 반복(MirroredRepeatWrapping)으로 이음매를 감췄지만, 화면 가운데에
 * 데칼코마니 자국이 남고 3D 점·막대 실루엣이 그림 위에 얹혀 무대가 조잡했다.
 *
 * 이 파일은 그 3D 를 통째로 걷어내고, **고해상도 키 아트 한 장 + 다층 패럴랙스**로
 * 같은 '둘러보기'를 만든다. WebGL 을 쓰지 않는다 — 브라우저가 그냥 합성하는
 * CSS transform 만 쓰므로 폰에서도 60fps 로 가볍고, 좌우로 아무리 밀어도
 * 이음매나 빈 공간이 생길 수 없다(그림이 판 한 장이고, 판이 화면보다 크다).
 *
 *  · 판(plate)은 화면보다 14% 크게 깔린다(inset -7%). 좌우 이동은 그 여백 안에서만
 *    일어나므로 가장자리가 드러나지 않는다 — 검은 띠 0px.
 *  · 깊이층: 안개(1.35배) · 먼 실루엣(1.9배) · 가까운 실루엣(2.6배) · 빛(0.8배)이
 *    서로 다른 속도로 따라와 판이 '상자'가 아니라 '공간'으로 읽힌다.
 *  · 카메라: 드래그 패닝 · 휠/핀치 줌 · 두 번 톡(정면 복귀) · 장면마다 다른 앵글 ·
 *    미세 호흡 · 충격 셰이크 · 단서 줌인.
 *  · 장면 전환 3종(필름·먹물·셔터)은 판을 갈아 끼울 때 CSS 로만 그린다.
 *  · 어떤 이유로든 실패하면 null 을 돌려주고 부르는 쪽(stage.js)이 정지 그림으로 내려간다.
 *
 * 부르는 쪽과의 계약은 v12 와 같다: window.__stage3d, setEra/setArt/setPhase/setWeather/
 * setScene/setClues/probeTo/clueScreenAll/startScan/aimTorch/scanPositions/recenter …
 * (v13 의 수첩·증거·손전등·분기 지도가 이 이름들을 그대로 쓴다)
 */

/* ------------------------------- 작은 도구 ------------------------------- */

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
/** '#rrggbb' → 'r g b' (CSS rgb(var(--x) / a) 꼴로 쓰기 위해). */
function rgbTriplet(hex) {
  const h = String(hex || '').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  if (!Number.isFinite(n)) return '255 176 102';
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}
function el(cls, parent) {
  const d = document.createElement('div');
  if (cls) d.className = cls;
  if (parent) parent.appendChild(d);
  return d;
}
function seeded(seed) {
  let s = typeof seed === 'string'
    ? [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7)
    : (seed | 0) || 7;
  s = s % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** 시대별 빛·안개·실루엣 — 그림 위에 얹는 공기. */
const MOOD = {
  ancient: { light: '#ffa757', lx: 64, ly: 44, haze: '#2a1c12', sil: 'ridge', deep: '#08060a', grade: '#1a1108' },
  goryeo: { light: '#ffbe76', lx: 38, ly: 52, haze: '#221a1a', sil: 'pines', deep: '#08070c', grade: '#180f0c' },
  joseon: { light: '#ffb066', lx: 58, ly: 48, haze: '#291d11', sil: 'battlements', deep: '#08070a', grade: '#1b1208' },
  'modern-post': { light: '#ffd79a', lx: 72, ly: 46, haze: '#1a2028', sil: 'town', deep: '#070a0e', grade: '#0f1418' },
  'modern-print': { light: '#ffcf8f', lx: 30, ly: 42, haze: '#181d22', sil: 'alley', deep: '#080a0c', grade: '#0f1216' },
  'modern-factory': { light: '#ffc07a', lx: 48, ly: 58, haze: '#151a20', sil: 'factory', deep: '#080a0c', grade: '#0e1216' },
  'modern-port': { light: '#ffcf8a', lx: 62, ly: 30, haze: '#0f1a22', sil: 'factory', deep: '#05080b', grade: '#0b1218' },
  'contemp-pc': { light: '#7fd3ff', lx: 42, ly: 50, haze: '#0f1724', sil: 'office', deep: '#06080d', grade: '#0a101a' },
  'contemp-studio': { light: '#ffcf9a', lx: 66, ly: 54, haze: '#191a22', sil: 'city', deep: '#08090d', grade: '#0e1016' },
  sci: { light: '#5fe3ff', lx: 50, ly: 52, haze: '#0b1a26', sil: 'station', deep: '#05080d', grade: '#08131c' },
  fantasy: { light: '#b98dff', lx: 54, ly: 40, haze: '#171029', sil: 'ruins', deep: '#06050c', grade: '#100b1c' },
};

/** 하루의 다섯 구간 — 판 위에 덧입히는 색. */
const PHASE_TINT = {
  dawn: { mul: 'rgba(52,40,72,0.24)', lift: 'rgba(120,96,138,0.10)', lightI: 0.62 },
  morning: { mul: 'rgba(28,34,44,0.14)', lift: 'rgba(180,196,210,0.08)', lightI: 0.5 },
  noon: { mul: 'rgba(16,20,26,0.06)', lift: 'rgba(230,236,240,0.07)', lightI: 0.38 },
  dusk: { mul: 'rgba(62,34,26,0.22)', lift: 'rgba(214,142,86,0.12)', lightI: 0.66 },
  night: { mul: 'rgba(8,14,32,0.36)', lift: 'rgba(70,104,150,0.08)', lightI: 0.74 },
};

/** 날씨 — 판 위 공기 한 겹. */
const WEATHER_TINT = {
  snow: 'rgba(150,182,220,0.10)',
  rain: 'rgba(96,124,152,0.12)',
  ember: 'rgba(196,110,58,0.10)',
  dust: 'rgba(196,168,120,0.08)',
  firefly: 'rgba(160,190,120,0.06)',
  neon: 'rgba(80,180,210,0.10)',
  mist: 'rgba(150,164,180,0.12)',
  petal: 'rgba(200,150,170,0.08)',
};

/** 장면마다 다른 카메라 — x·y 는 ±1(판 여백 안), z 는 1~1.42. */
const ANGLES = [
  { x: 0, y: 0.04, z: 1.0 },
  { x: -0.34, y: -0.02, z: 1.08 },
  { x: 0.30, y: 0.06, z: 1.05 },
  { x: -0.16, y: 0.12, z: 1.14 },
  { x: 0.22, y: -0.06, z: 1.02 },
  { x: -0.48, y: 0.02, z: 1.10 },
  { x: 0.42, y: 0.10, z: 1.07 },
  { x: 0.04, y: -0.10, z: 1.18 },
  { x: -0.28, y: 0.14, z: 1.04 },
  { x: 0.16, y: 0.02, z: 1.12 },
  { x: -0.40, y: -0.08, z: 1.06 },
  { x: 0.36, y: 0.12, z: 1.09 },
  { x: -0.10, y: 0.16, z: 1.15 },
  { x: 0.26, y: -0.12, z: 1.03 },
  { x: 0, y: 0.06, z: 1.20 },
];

/* ------------------------------ 실루엣 그리기 ----------------------------- */

/** '#rrggbb' + 알파 → rgba() 문자열. */
function rgba(hex, a) {
  const h = String(hex || '#000').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  if (!Number.isFinite(n)) return `rgba(0,0,0,${a})`;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/**
 * 물결치는 어두운 띠 한 장 — 능선·지붕·바닥의 뼈대.
 *  · 위쪽은 투명하게 녹인다. 능선의 꼭대기가 곧은 선으로 보이면 '판'처럼 읽힌다.
 */
function band(g, rnd, w, h, baseY, amp, color, alpha) {
  const pts = [];
  const steps = 22;
  const ph = rnd() * 6.28;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * w;
    const y = baseY + Math.sin(ph + i * 0.62) * amp + (rnd() - 0.5) * amp * 0.7;
    pts.push([x, y]);
  }
  const top = baseY - amp * 2.2;
  const grd = g.createLinearGradient(0, top, 0, Math.min(h, baseY + amp * 6));
  grd.addColorStop(0, rgba(color, 0));
  grd.addColorStop(0.55, rgba(color, alpha * 0.55));
  grd.addColorStop(1, rgba(color, alpha));
  g.globalAlpha = 1;
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(0, h);
  for (const [x, y] of pts) g.lineTo(x, y);
  g.lineTo(w, h);
  g.closePath();
  g.fill();
  g.globalAlpha = 1;
  return pts;
}

/**
 * 시대별 실루엣 — 그림을 덮지 않고 가장자리에만 앉는 어두운 층.
 *  · 안쪽은 투명하다: 판 그림이 그대로 보이고, 위·아래·좌우만 공간으로 닫힌다.
 */
function drawSil(g, kind, color, seed, w, h) {
  const rnd = seeded(seed);
  const glow = 'rgba(255,206,140,0.5)';

  const rects = (n, y0, h0, alpha, jitter = 0.3) => {
    g.globalAlpha = alpha;
    g.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const bw = w * (0.03 + rnd() * 0.05);
      const x = rnd() * w;
      const bh = h0 * (0.5 + rnd());
      g.fillRect(x, y0 - bh, bw, bh + jitter);
    }
    g.globalAlpha = 1;
  };

  switch (kind) {
    case 'ridge': {
      band(g, rnd, w, h, h * 0.66, h * 0.09, color, 0.34);
      band(g, rnd, w, h, h * 0.80, h * 0.07, color, 0.5);
      band(g, rnd, w, h, h * 0.93, h * 0.04, color, 0.7);
      break;
    }
    case 'pines': {
      band(g, rnd, w, h, h * 0.74, h * 0.06, color, 0.42);
      g.globalAlpha = 0.62;
      g.fillStyle = color;
      for (let i = 0; i < 26; i++) {
        const x = rnd() * w;
        const hh = h * (0.06 + rnd() * 0.11);
        const wd = hh * (0.3 + rnd() * 0.16);
        const by = h * 0.9;
        g.beginPath();
        g.moveTo(x, by - hh);
        g.lineTo(x + wd, by);
        g.lineTo(x - wd, by);
        g.closePath();
        g.fill();
      }
      g.globalAlpha = 1;
      band(g, rnd, w, h, h * 0.95, h * 0.02, color, 0.8);
      break;
    }
    case 'battlements': {
      band(g, rnd, w, h, h * 0.86, h * 0.03, color, 0.55);
      g.globalAlpha = 0.6;
      g.fillStyle = color;
      for (let x = 0; x < w; x += w / 26) g.fillRect(x, h * 0.80, w / 44, h * 0.08);
      g.globalAlpha = 1;
      band(g, rnd, w, h, h * 0.97, h * 0.02, color, 0.82);
      break;
    }
    case 'town': {
      band(g, rnd, w, h, h * 0.9, h * 0.03, color, 0.6);
      rects(16, h * 0.9, h * 0.14, 0.62);
      // 창문 불빛 몇 개 — 마을이 살아 있는 느낌
      for (let i = 0; i < 14; i++) {
        g.globalAlpha = 0.35 + rnd() * 0.35;
        g.fillStyle = glow;
        g.fillRect(rnd() * w, h * (0.76 + rnd() * 0.1), 3 + rnd() * 4, 3);
      }
      g.globalAlpha = 1;
      band(g, rnd, w, h, h * 0.98, h * 0.02, color, 0.85);
      break;
    }
    case 'factory': {
      band(g, rnd, w, h, h * 0.92, h * 0.02, color, 0.66);
      g.globalAlpha = 0.68;
      g.fillStyle = color;
      for (const fx of [0.14, 0.34, 0.62, 0.84]) {
        const cw = w * 0.022;
        g.fillRect(w * fx, h * (0.52 + rnd() * 0.16), cw, h * 0.4);
      }
      g.globalAlpha = 1;
      for (let i = 0; i < 10; i++) {
        const x = w * (0.1 + rnd() * 0.8);
        const y = h * (0.32 + rnd() * 0.2);
        const r = h * (0.03 + rnd() * 0.05);
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, 'rgba(190,200,214,0.10)');
        rg.addColorStop(1, 'rgba(190,200,214,0)');
        g.fillStyle = rg;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      band(g, rnd, w, h, h * 0.99, h * 0.01, color, 0.86);
      break;
    }
    case 'city': {
      band(g, rnd, w, h, h * 0.94, h * 0.02, color, 0.6);
      g.globalAlpha = 0.6;
      g.fillStyle = color;
      for (let i = 0; i < 22; i++) {
        const bw = w * (0.03 + rnd() * 0.06);
        const bh = h * (0.1 + rnd() * 0.3);
        g.fillRect(rnd() * w, h * 0.94 - bh, bw, bh);
      }
      g.globalAlpha = 1;
      for (let i = 0; i < 90; i++) {
        g.globalAlpha = 0.2 + rnd() * 0.4;
        g.fillStyle = rnd() > 0.4 ? 'rgba(255,214,150,0.55)' : 'rgba(150,205,255,0.5)';
        g.fillRect(rnd() * w, h * (0.66 + rnd() * 0.26), 2.4, 2.4);
      }
      g.globalAlpha = 1;
      break;
    }
    case 'alley': {
      g.globalAlpha = 0.72;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(w * 0.26, h * 0.16); g.lineTo(w * 0.2, h); g.lineTo(0, h);
      g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(w, 0); g.lineTo(w * 0.74, h * 0.14); g.lineTo(w * 0.8, h); g.lineTo(w, h);
      g.closePath(); g.fill();
      g.globalAlpha = 1;
      band(g, rnd, w, h, h * 0.98, h * 0.015, color, 0.7);
      break;
    }
    case 'ruins': {
      band(g, rnd, w, h, h * 0.9, h * 0.03, color, 0.62);
      g.globalAlpha = 0.7;
      g.fillStyle = color;
      for (const fx of [0.08, 0.22, 0.78, 0.9]) {
        const cw = w * (0.018 + rnd() * 0.016);
        const ch = h * (0.14 + rnd() * 0.16);
        g.fillRect(w * fx, h * 0.9 - ch, cw, ch);
        g.beginPath();
        g.moveTo(w * fx, h * 0.9 - ch);
        g.lineTo(w * fx + cw * 0.5, h * 0.9 - ch - cw * 0.7);
        g.lineTo(w * fx + cw, h * 0.9 - ch);
        g.closePath();
        g.fill();
      }
      g.globalAlpha = 1;
      band(g, rnd, w, h, h * 0.99, h * 0.01, color, 0.85);
      break;
    }
    case 'station': {
      g.globalAlpha = 0.66;
      g.fillStyle = color;
      g.fillRect(0, 0, w, h * 0.1);
      g.fillRect(0, h * 0.9, w, h * 0.1);
      for (let x = w * 0.04; x < w; x += w * 0.13) g.fillRect(x, h * 0.9, w * 0.012, h * 0.1);
      g.globalAlpha = 1;
      break;
    }
    case 'office': {
      g.globalAlpha = 0.7;
      g.fillStyle = color;
      g.fillRect(0, 0, w, h * 0.09);
      g.fillRect(0, h * 0.88, w, h * 0.12);
      g.globalAlpha = 1;
      band(g, rnd, w, h, h * 0.9, h * 0.02, color, 0.5);
      break;
    }
    default: {
      band(g, rnd, w, h, h * 0.84, h * 0.05, color, 0.4);
      band(g, rnd, w, h, h * 0.96, h * 0.03, color, 0.7);
    }
  }

  // 위아래를 부드럽게 지운다 — 띠의 경계가 곧은 선으로 보이지 않게.
  const fade = g.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.14, 'rgba(0,0,0,0)');
  fade.addColorStop(0.88, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = fade;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
}

/**
 * 실루엣을 캔버스 한 장에 그린다 — 먼 층(옅고 높게)과 가까운 층(짙고 낮게)을 겹쳐
 * 한 레이어로 만든다. 그림 파일도 dataURL 도 쓰지 않는다(브라우저가 직접 그린다).
 */
function paintSil(canvas, kind, color, seed, w, h, extra = {}) {
  if (!canvas) return;
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, w, h);
  drawSil(g, kind, color, seed, w, h);
  if (extra.nearKind) {
    g.save();
    g.globalAlpha = 0.85;
    g.translate(0, h * 0.12);
    drawSil(g, extra.nearKind, extra.nearColor, extra.nearSeed, w, h * 0.9);
    g.restore();
  }
}

/* --------------------------------- 무대 --------------------------------- */

export class Cinema {
  constructor({ host, surface, mode = 'play', reduce = false, onFallback = null, onSecret = null, onLook = null, onTap = null }) {
    this.host = host;
    this.surface = surface;
    this.mode = mode;
    this.reduce = reduce;
    this.onFallback = onFallback;
    this.onSecret = onSecret;
    this.onLook = onLook;
    this.onTap = onTap;

    this.era = 'joseon';
    this.artKey = 'joseon';
    this.phase = 'night';
    this.weather = 'dust';
    this.turn = 1;
    this.sceneText = '';
    this.artUrl = '';
    this.ready = false;
    this.disabled = false;

    this.cam = { x: 0, y: 0.04, z: 1, tx: 0, ty: 0.04, tz: 1, vx: 0, vy: 0 };
    this._angleX = 0;
    this._angleY = 0.04;
    this._angleZ = 1;
    this._touched = false;
    this.breath = 0;
    this.t = 0;
    this.rect = null;
    this.pointer = null;
    this.pinch = 0;
    this.probe = null;
    this.secret = false;
    this.quiet = document.body.classList.contains('is-quiet');

    this.clues = [];
    this.scan = null;
    this._scanAim = { x: 0, y: 0 };

    this._raf = 0;
    this._last = 0;
    this._consumedAt = 0;
    this._fresh = false;     // this._fresh: 첫 그림 대기
    this._listeners = [];

    this.build();
    this.bind();
    this.resize();
    this.ready = true;
    this.apply();
    this.start();
  }

  /* ------------------------------- DOM ------------------------------- */

  build() {
    const host = this.host;
    host.innerHTML = '';
    host.classList.add('p25');
    this.root = host;

    this.plateA = el('p25__plate is-a', host);
    this.plateB = el('p25__plate is-b', host);
    this.plateEls = [this.plateA, this.plateB];
    this.active = this.plateA;
    this.idle = this.plateB;

    this.atmo = el('p25__atmo', host);
    // 실루엣은 캔버스 한 장에 먼 층·가까운 층을 함께 그린다(레이어 수를 줄인다).
    this.sil = document.createElement('canvas');
    this.sil.className = 'p25__sil';
    this.sil.setAttribute('aria-hidden', 'true');
    host.appendChild(this.sil);
    this.light = el('p25__light', host);
    this.pins = el('p25__pins', host);
    host.dataset.phase = this.phase;
    this.paintMood();
  }

  /* ------------------------------ 이벤트 ------------------------------ */

  _on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this._listeners.push([target, type, fn, opts]);
  }

  _isInteractive(target) {
    return !!target?.closest?.(
      'button, a, input, textarea, select, summary, [role="button"], .choice, .dialog, .stage__panel, .stage__hud, .scan, .cluecard, .inv, .codex, .eps, .sheet, .title__dock, .fade',
    );
  }

  bind() {
    const surface = this.surface;

    this._on(surface, 'pointerdown', (e) => this._down(e), { passive: true });
    this._on(window, 'pointermove', (e) => this._move(e), { passive: true });
    this._on(window, 'pointerup', (e) => this._up(e), { passive: true });
    this._on(window, 'pointercancel', (e) => this._up(e), { passive: true });
    this._on(surface, 'wheel', (e) => this._wheel(e), { passive: false });

    this._on(surface, 'dblclick', (e) => {
      if (this._isInteractive(e.target)) return;
      this.recenter();
    });

    this._on(window, 'keydown', (e) => this._key(e));
    this._on(window, 'resize', () => this.resize());
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(surface);
    }
  }

  /** 무대 밖으로 나간 포인터·키가 남지 않게. */
  dispose() {
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    for (const [t, ty, fn, opts] of this._listeners) t.removeEventListener(ty, fn, opts);
    this._listeners = [];
    try { this._ro?.disconnect(); } catch { /* noop */ }
    this.host.innerHTML = '';
  }

  /* ------------------------------ 포인터 ------------------------------ */

  _down(e) {
    if (this._isInteractive(e.target)) return;
    if (e.pointerType === 'mouse' && e.button > 0) return;
    if (this.pointers?.size >= 1) {
      // 두 번째 손가락 — 핀치 시작
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.pinch = this._pinchDist();
      return;
    }
    this.pointers = new Map([[e.pointerId, { x: e.clientX, y: e.clientY }]]);
    this.pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0, t: performance.now() };
    this.cam.vx = 0;
    this.cam.vy = 0;
    this.wake();
    this.surface.classList.add('is-looking');
    this.onLook?.();
  }

  _pinchDist() {
    const p = [...(this.pointers?.values?.() || [])];
    if (p.length < 2) return 0;
    return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  }

  _move(e) {
    if (this.pointers?.has?.(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers?.size >= 2) {
      const d = this._pinchDist();
      if (this.pinch > 0 && d > 0) {
        this.zoomTo(this.cam.tz * (d / this.pinch));
        this.pinch = d;
      }
      return;
    }
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    p.moved += Math.abs(dx) + Math.abs(dy);
    const w = this.rect?.width || 390;
    const h = this.rect?.height || 800;
    // 손가락 이동 → 판 이동(판 여백 안에서만). 줌이 클수록 같은 손짓에 덜 움직인다.
    this.cam.tx = clamp(this.cam.tx - (dx / (w * 0.42)) / this.cam.z, -1, 1);
    this.cam.ty = clamp(this.cam.ty - (dy / (h * 0.5)) / this.cam.z, -1, 1);
    this.cam.vx = -dx / (w * 0.42) / this.cam.z;
    this.cam.vy = -dy / (h * 0.5) / this.cam.z;
    this._touched = true;
    this.wake();
    if (p.moved > 8) this._consumedAt = performance.now();
  }

  _up(e) {
    if (this.pointers?.has?.(e.pointerId)) this.pointers.delete(e.pointerId);
    if (this.pointers && this.pointers.size < 2) this.pinch = 0;
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    this.surface.classList.remove('is-looking');
    if (p.moved > 8) this._consumedAt = performance.now();
    else if (p.moved < 8) {
      // 한 번 톡 — 단서·숨은 연출로 넘긴다(끌지 않았을 때만).
      const now = performance.now();
      const dbl = this._lastTap && now - this._lastTap < 320
        && Math.hypot(e.clientX - this._lastTapX, e.clientY - this._lastTapY) < 24;
      this._lastTap = now;
      this._lastTapX = e.clientX;
      this._lastTapY = e.clientY;
      // 두 번 톡 = 정면 복귀. 단, 돌아가 있을 때만 — 제자리에서 두 번 톡은 그냥 손가락 장난이다.
      if (dbl && this.root.classList.contains('is-off')) { this._lastTap = 0; this.recenter(); }
      else {
        const id = this.hitClue(e.clientX, e.clientY);
        if (id) this.onTap?.(e.clientX, e.clientY);
        else {
          // 숨은 연출 — 2.6초 안에 다섯 번 톡(단서가 없는 자리에서만).
          const t = performance.now();
          if (t - (this._tapAt || 0) > 2600) this._taps = 0;
          this._tapAt = t;
          this._taps = (this._taps || 0) + 1;
          if (this._taps >= 5) {
            this._taps = 0;
            this.onSecret?.();
          }
        }
      }
    }
    this.pointer = null;
    if (this.pointers && this.pointers.size === 0) this.pointers.clear();
  }

  _wheel(e) {
    if (this._isInteractive(e.target)) return;
    e.preventDefault();
    this.zoomTo(this.cam.tz * (e.deltaY < 0 ? 1.09 : 0.918));
  }

  _key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return;
    if (this.surface?.hidden) return;
    const step = 0.16;
    let used = true;
    switch (e.key) {
      case 'ArrowLeft': case 'a': case 'A': this.cam.tx = clamp(this.cam.tx + step, -1, 1); break;
      case 'ArrowRight': case 'd': case 'D': this.cam.tx = clamp(this.cam.tx - step, -1, 1); break;
      case 'ArrowUp': case 'w': case 'W': this.cam.ty = clamp(this.cam.ty + step, -1, 1); break;
      case 'ArrowDown': case 's': case 'S': this.cam.ty = clamp(this.cam.ty - step, -1, 1); break;
      case '+': case '=': this.zoomTo(this.cam.tz + 0.08); break;
      case '-': case '_': this.zoomTo(this.cam.tz - 0.08); break;
      case '0': case 'Home': this.recenter(); break;
      default: used = false;
    }
    if (used) {
      this.wake();
      this.onLook?.();
      this._consumedAt = 0;
    }
  }

  consumedDrag() {
    return performance.now() - this._consumedAt < 360;
  }

  /* ------------------------------ 크기 ------------------------------ */

  surfaceRect() {
    const r = this.surface?.getBoundingClientRect?.();
    if (!r || r.width < 2) return null;
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  }

  resize() {
    this.rect = this.surfaceRect();
    if (!this.rect) return;
    this.apply();
    this.wake();
  }

  /* ------------------------------ 그림 ------------------------------ */

  setEra(visualEra, artKey) {
    this.era = visualEra || this.era;
    const key = MOOD[artKey] ? artKey : (MOOD[this.era] ? this.era : 'joseon');
    if (key !== this.artKey) {
      this.artKey = key;
      this.paintMood(true);
    } else {
      this.artKey = key;
    }
  }

  /** 판 그림 — 같은 그림이면 아무 것도 하지 않는다(장면마다 깜빡이지 않게). */
  setArt(url) {
    if (!url || url === this.artUrl) return;
    const prev = this.artUrl;
    this.artUrl = url;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (this.artUrl !== url) return;
      const next = this.idle;
      next.style.backgroundImage = `url("${url}")`;
      next.dataset.src = url;
      this._swap(next, prev ? (this.turn % 3) : 0);
    };
    img.onerror = () => { /* 그림이 없으면 판은 이전 것을 그대로 둔다 */ };
    img.src = url;
  }

  /**
   * 판 갈아 끼우기 — 전환 3종(필름·먹물·셔터).
   * 0 무전환(첫 그림) · 1 필름(세로 김) · 2 먹물(원형 번짐) · 3 셔터(가로 닫힘)
   */
  _swap(next, kind) {
    if (next === this.active) return;
    const prevEl = this.active;
    this.active = next;
    this.idle = prevEl;
    const dur = this.reduce ? 0 : kind === 0 ? 340 : kind === 3 ? 720 : 660;
    this.root.dataset.trans = ['none', 'film', 'ink', 'shutter'][kind] || 'film';
    if (!this.reduce) {
      const cls = kind === 2 ? 'is-ink' : kind === 3 ? 'is-shutter' : 'is-film';
      next.classList.remove('is-film', 'is-ink', 'is-shutter', 'is-on');
      void next.offsetWidth;
      next.classList.add(cls, 'is-on');
      prevEl.classList.add('is-fading');
      clearTimeout(this._swapT);
      this._swapT = setTimeout(() => {
        prevEl.classList.remove('is-fading', 'is-on');
        prevEl.classList.remove('is-film', 'is-ink', 'is-shutter');
        next.classList.remove('is-film', 'is-ink', 'is-shutter');
        // 지난 판의 그림은 메모리에서 놓아 준다(폰에서 그림 두 장이 동시에 남지 않게).
        if (prevEl !== this.active) prevEl.style.backgroundImage = 'none';
      }, dur);
      if (window.__sfx?.whoosh && kind !== 0) window.__sfx.whoosh();
    } else {
      prevEl.classList.remove('is-on');
      next.classList.add('is-on');
    }
    next.dataset.side = this.artUrl.includes('-b.webp') ? 'b' : 'a';
    this.apply();
  }

  setPhase(phase) {
    if (!phase || phase === this.phase) return;
    this.phase = phase;
    this.root.dataset.phase = phase;
    this.paintTint();
  }

  setWeather(kind) {
    this.weather = kind || 'dust';
    this.root.dataset.weather = this.weather;
    this.paintTint();
  }

  setScene({ text = '', turn = 1 } = {}) {
    this.sceneText = text;
    this.turn = Math.max(1, Number(turn) || 1);
    const a = ANGLES[(this.turn - 1) % ANGLES.length];
    this._angleX = a.x;
    this._angleY = a.y;
    this._angleZ = a.z;
    this._touched = false;
    this.cam.tx = a.x;
    this.cam.ty = a.y;
    this.cam.tz = a.z;
    if (this.reduce) {
      this.cam.x = a.x; this.cam.y = a.y; this.cam.z = a.z;
    }
    this.wake();
  }

  /* ------------------------------ 공기 ------------------------------ */

  paintMood(force = false) {
    const m = MOOD[this.artKey] || MOOD.joseon;
    this.mood = m;
    if (this._moodKey === this.artKey && !force) { this.paintTint(); return; }
    this._moodKey = this.artKey;
    this.root.style.setProperty('--light-color', m.light);
    this.root.style.setProperty('--light-rgb', rgbTriplet(m.light));
    this.root.style.setProperty('--light-x', `${m.lx}%`);
    this.root.style.setProperty('--light-y', `${m.ly}%`);
    this.root.style.setProperty('--haze-color', m.haze);
    this.root.style.setProperty('--haze-rgb', rgbTriplet(m.haze));
    this.root.style.setProperty('--deep', m.deep);
    // 실루엣 — 시대마다 다른 능선·지붕·복도
    paintSil(this.sil, m.sil, m.deep, `far-${this.artKey}`, 1100, 480, {
      nearKind: m.sil === 'ridge' || m.sil === 'pines' ? 'ridge' : m.sil,
      nearColor: '#04050a',
      nearSeed: `near-${this.artKey}`,
    });
    this.paintTint();
  }

  paintTint() {
    const ph = PHASE_TINT[this.phase] || PHASE_TINT.night;
    const wt = WEATHER_TINT[this.weather];
    // 색은 요소의 인라인 스타일로 넣는다 — CSS transition 이 실제로 따라온다.
    this.atmo.style.backgroundColor = wt ? `${ph.mul}` : ph.mul;
    this.atmo.style.backgroundImage =
      `radial-gradient(74% 52% at 50% 108%, rgba(var(--haze-rgb, 34 26 18) / .74), transparent 70%),`
      + `radial-gradient(120% 44% at 50% -6%, rgba(var(--haze-rgb, 34 26 18) / .42), transparent 74%)`
      + (wt ? `,linear-gradient(0deg, ${wt}, ${wt})` : '');
    this.root.style.setProperty('--light-i', String(ph.lightI));
    this.light.style.opacity = String(ph.lightI);
  }

  /* ------------------------------ 카메라 ------------------------------ */

  zoomTo(z) {
    this.cam.tz = clamp(z, 1, 1.42);
    this._touched = true;
    this.wake();
    this.onLook?.();
  }

  recenter() {
    this.probe = null;
    this._touched = false;
    this.cam.tx = 0;
    this.cam.ty = 0.04;
    this.cam.tz = 1;
    this.cam.vx = 0;
    this.cam.vy = 0;
    this.wake();
    this.onLook?.();
  }

  pose() {
    return { x: this.cam.x, y: this.cam.y, z: this.cam.z, turn: this.turn };
  }

  /* --------------------------- 장면 연출 --------------------------- */

  /** 획득·충격 — 빛이 크게 숨쉰다. */
  pulse(kind = 'gain') {
    this.root.dataset.pulse = kind;
    clearTimeout(this._pulseT);
    this._pulseT = setTimeout(() => { this.root.dataset.pulse = ''; }, 900);
  }

  /** 실패·위험 — 판이 짧게 흔들린다. */
  shake(strength = 1) {
    if (this.reduce) return;
    this.root.style.setProperty('--shake', String(clamp(strength, 0.4, 2)));
    this.root.classList.remove('is-shake');
    void this.root.offsetWidth;
    this.root.classList.add('is-shake');
    clearTimeout(this._shakeT);
    this._shakeT = setTimeout(() => this.root.classList.remove('is-shake'), 520);
  }

  /** 선택지가 열릴 때 — 아주 조금 다가가 시선을 모은다. */
  focus(on) {
    this.cam.tz = on ? 1.06 : (ANGLES[(this.turn - 1) % ANGLES.length].z || 1);
    this.root.classList.toggle('is-focus', !!on);
    this.wake();
  }

  secretAura(on = true) {
    this.secret = !!on;
    this.root.classList.toggle('is-aura', !!on);
  }

  /* ------------------------------ 루프 ------------------------------ */

  /**
   * 카메라 루프 — 움직일 때만 돈다.
   *  · 손을 떼면 목표로 미끄러져 멈추고, 멈추면 rAF 를 끈다(폰 배터리·발열).
   *  · 숨쉬는 느낌은 CSS 애니메이션(.p25 의 breath)이 맡는다 — JS 는 관여하지 않는다.
   */
  start() {
    this.paused = false;
    this.wake();
  }

  /** 목표가 움직였을 때만 부른다. */
  wake() {
    if (this._raf || this.disabled || this.paused || this.reduce) return;
    this._last = performance.now();
    const tick = (now) => {
      this._raf = 0;
      if (this.disabled || this.paused) return;
      const dt = Math.min(0.05, (now - this._last) / 1000 || 0.016);
      this._last = now;
      const moving = this.step(dt);
      if (moving) this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  setPaused(on) {
    if (on) { this.paused = true; this.stop(); }
    else { this.paused = false; this.wake(); }
  }

  /** 한 프레임 진행. 아직 움직이는 중이면 true. */
  step(dt) {
    if (!this.rect) this.rect = this.surfaceRect();
    this.t += dt;
    const k = 1 - Math.exp(-dt * 9);
    const c = this.cam;

    if (this.probe) {
      c.tx = clamp(this.probe.x, -1, 1);
      c.ty = clamp(this.probe.y, -1, 1);
      c.tz = 1.24;
    }

    // 손을 뗀 뒤의 관성
    if (!this.pointer && (Math.abs(c.vx) > 0.0008 || Math.abs(c.vy) > 0.0008)) {
      c.tx = clamp(c.tx + c.vx * 6, -1, 1);
      c.ty = clamp(c.ty + c.vy * 6, -1, 1);
      c.vx *= 0.84;
      c.vy *= 0.84;
    }

    const dx = c.tx - c.x;
    const dy = c.ty - c.y;
    const dz = c.tz - c.z;
    c.x += dx * k;
    c.y += dy * k;
    c.z += dz * k;

    this.apply();

    const settled = Math.abs(dx) < 0.0015 && Math.abs(dy) < 0.0015 && Math.abs(dz) < 0.0015
      && Math.abs(c.vx) < 0.001 && Math.abs(c.vy) < 0.001 && !this.pointer;
    return !settled;
  }

  apply() {
    if (!this.rect) return;
    const W = this.rect.width;
    const H = this.rect.height;
    const c = this.cam;
    const sx = c.x * Math.min(30, W * 0.038);
    const sy = c.y * Math.min(22, H * 0.03);
    const z = c.z;

    const t = (dx, dy, dz) => `translate3d(${(sx * dx).toFixed(2)}px,${(sy * dy).toFixed(2)}px,0) scale(${(1 + (z - 1) * dz).toFixed(4)})`;
    const plate = t(1, 1, 1);
    for (const p of this.plateEls) p.style.transform = plate;
    this.pins.style.transform = plate;
    this.pins.style.setProperty('--pinv', String(1 / z));
    this.atmo.style.transform = t(1.35, 1.3, 1.5);
    this.sil.style.transform = t(2.2, 1.9, 2.1);
    this.light.style.transform = t(0.8, 0.8, 0.7);

    // 정면 복귀 버튼 — 손으로 돌아간 뒤에만 보인다(장면 앵글 때문에 늘 떠 있지 않게).
    const off = this._touched
      && (Math.abs(c.x - this._angleX) > 0.06 || Math.abs(c.y - this._angleY) > 0.08 || c.z > this._angleZ + 0.02);
    this.root.classList.toggle('is-off', off);
  }

  renderOnce() { this.apply(); }

  /** stage.js 가 프레임 수를 알려 준다 — 예전 3D 모듈과 같은 이름(품질 조절용). */
  noteFps(fps) { this.fps = fps; }

  /* ------------------------------ 이동 ------------------------------ */

  steer(dir) {
    const s = 0.12;
    if (dir === 'left') this.cam.tx = clamp(this.cam.tx + s, -1, 1);
    else if (dir === 'right') this.cam.tx = clamp(this.cam.tx - s, -1, 1);
    else if (dir === 'fwd') this.cam.tz = clamp(this.cam.tz + 0.05, 1, 1.42);
    else if (dir === 'back') this.cam.tz = clamp(this.cam.tz - 0.05, 1, 1.42);
    else if (dir === 'in') this.cam.tz = clamp(this.cam.tz + 0.08, 1, 1.42);
    else if (dir === 'out') this.cam.tz = clamp(this.cam.tz - 0.08, 1, 1.42);
    else if (dir === 'home') this.recenter();
    else if (dir === 'up') this.cam.ty = clamp(this.cam.ty + s, -1, 1);
    else if (dir === 'down') this.cam.ty = clamp(this.cam.ty - s, -1, 1);
  }

  holdBy() { /* 버튼 이동은 v17 에서 없다 — 손가락으로만 */ }

  /* ------------------------------ 단서 ------------------------------ */

  /** 단서를 판 위에 핀으로 꽂는다. 좌표는 판 기준 비율(0~1). */
  setClues(list = []) {
    this.pins.innerHTML = '';
    this.clues = [];
    for (const c of list || []) {
      const [x, y] = this.clueXY(c.at);
      const pin = el(`p25__pin p25__pin--${c.kind === 'look' ? 'look' : 'core'}`, this.pins);
      pin.style.left = `${(x * 100).toFixed(2)}%`;
      pin.style.top = `${(y * 100).toFixed(2)}%`;
      pin.dataset.id = c.id;
      pin.innerHTML = '<i></i>';
      this.clues.push({ id: c.id, kind: c.kind || 'core', nx: x, ny: y, found: false, el: pin });
    }
    this.apply();
  }

  /** 월드 좌표(v12 규약: x ±18, y ±12, z -30~-44) → 판 위 비율. */
  clueXY(at = [0, 0, -36]) {
    const [wx, wy, wz] = at;
    // 깊이가 가까울수록(z 가 작을수록) 조금 더 바깥으로 퍼진다 — 원근 흉내.
    const depth = clamp((Math.abs(wz) - 22) / 24, 0, 1);
    const spread = 0.5 + (1 - depth) * 0.22;
    const x = clamp(0.5 + (wx / 40) * spread, 0.06, 0.94);
    const y = clamp(0.46 - (wy / 34) * spread, 0.08, 0.9);
    return [x, y];
  }

  probeTo(id) {
    const c = this.clues.find((x) => x.id === id);
    if (!c) return false;
    this.probe = { id, x: (c.nx - 0.5) * 2 * 0.72, y: (c.ny - 0.5) * 2 * 0.6 };
    this.wake();
    return true;
  }

  releaseProbe() { this.probe = null; this.wake(); }

  markClueFound(id) {
    const c = this.clues.find((x) => x.id === id);
    if (!c) return;
    c.found = true;
    c.el.classList.add('is-found');
  }

  clueScreen(id) {
    const c = this.clues.find((x) => x.id === id);
    if (!c) return null;
    const r = c.el.getBoundingClientRect();
    const s = this.surfaceRect();
    if (!s) return null;
    return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2, w: s.width, h: s.height };
  }

  clueScreenAll() {
    return this.clues
      .map((c) => ({ id: c.id, ...(this.clueScreen(c.id) || {}) }))
      .filter((x) => x.x != null);
  }

  hitClue(clientX, clientY) {
    const s = this.surfaceRect();
    if (!s) return null;
    let best = null;
    let bestD = 46;
    for (const c of this.clues) {
      if (c.found) continue;
      const p = this.clueScreen(c.id);
      if (!p) continue;
      const d = Math.hypot(p.x - (clientX - s.left), p.y - (clientY - s.top));
      if (d < bestD) { bestD = d; best = c.id; }
    }
    return best;
  }

  /* ----------------------------- 손전등 ----------------------------- */

  startScan(spots = []) {
    this.stopScan();
    const list = (spots || []).map((sp, i) => {
      const [x, y] = this.clueXY(sp.at);
      const node = el('p25__pin p25__pin--trail', this.pins);
      node.style.left = `${(x * 100).toFixed(2)}%`;
      node.style.top = `${(y * 100).toFixed(2)}%`;
      node.dataset.id = sp.id;
      node.innerHTML = '<i></i>';
      return { id: sp.id, nx: x, ny: y, at: sp.at, glyph: sp.glyph || '', el: node, found: false, phase: i * 1.7 };
    });
    this.scan = { spots: list };
    this.root.classList.add('is-scan');
  }

  /** 손전등 빛을 포인터 쪽으로 — CSS 변수만 옮긴다(그리기는 루프가). */
  aimTorch(ndcX, ndcY) {
    this._scanAim.x = clamp(ndcX, -1, 1);
    this._scanAim.y = clamp(ndcY, -1, 1);
    const s = this.surfaceRect();
    if (!s) return;
    const px = (this._scanAim.x * 0.5 + 0.5) * s.width;
    const py = (-this._scanAim.y * 0.5 + 0.5) * s.height;
    this.root.style.setProperty('--torch-x', `${px.toFixed(1)}px`);
    this.root.style.setProperty('--torch-y', `${py.toFixed(1)}px`);
  }

  scanPositions() {
    if (!this.scan) return [];
    return this.scan.spots.map((s) => ({ id: s.id, found: s.found, ...(this.screenOf(s.el) || {}) }));
  }

  screenOf(node) {
    const s = this.surfaceRect();
    if (!s || !node) return null;
    const r = node.getBoundingClientRect();
    return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2 };
  }

  markScanFound(id) {
    const s = this.scan?.spots?.find((x) => x.id === id);
    if (!s || s.found) return false;
    s.found = true;
    s.el.classList.add('is-found');
    return true;
  }

  scanFoundCount() {
    return this.scan ? this.scan.spots.filter((s) => s.found).length : 0;
  }

  stopScan() {
    if (!this.scan) return;
    for (const s of this.scan.spots) s.el.remove();
    this.scan = null;
    this.root.classList.remove('is-scan');
  }

  fail() {
    if (this.disabled) return;
    this.disabled = true;
    this.ready = false;
    this.stop();
    this.onFallback?.();
  }
}

/** 무대를 세운다. 실패해도 콘솔을 더럽히지 않고 null 을 돌려준다. */
export async function createStage25D(opts) {
  try {
    if (!opts?.host || !opts?.surface) return null;
    if (opts.host.nodeType !== 1) return null;
    return new Cinema(opts);
  } catch {
    return null;
  }
}

/** v12 이름 유지 — stage.js/app.js 가 같은 이름으로 부른다. */
export { createStage25D as createStage3D };
