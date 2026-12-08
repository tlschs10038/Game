/**
 * stage.js — 2.5D 무대 엔진.
 *
 *  · 배경 이미지 위에 Canvas 파티클(눈·비·먼지·불티·반딧불·네온)을 60fps 로 뿌린다.
 *  · 포인터·터치·기울기에 반응하는 다층 패럴랙스(배경 < 실루엣 < 전경).
 *  · 장면 전환 와이프, 성공 섬광, 실패 셰이크, 위험(체력 25 이하) 심장박동 비네팅.
 *  · prefers-reduced-motion 이면 모든 움직임을 끄고 정지 화면으로 둔다.
 *  · 오디오 파일 없음. 파티클 스프라이트는 오프스크린 캔버스에 한 번만 그린다.
 */

import { artKeyFor } from './era-art.js';
import { createStage3D } from './stage3d.js';

const PRESET = {
  ancient: { tint: '#1a1410', glow: '#e8b26a', accents: ['dust', 'ember', 'firefly'], weather: 'wind' },
  goryeo: { tint: '#141118', glow: '#c9a06a', accents: ['dust', 'firefly', 'mist'], weather: 'wind' },
  joseon: { tint: '#15110c', glow: '#f0b466', accents: ['ember', 'dust', 'firefly'], weather: 'wind' },
  modern_korea: { tint: '#101418', glow: '#e6c07a', accents: ['dust', 'rain', 'steam'], weather: 'rain' },
  contemporary: { tint: '#0d1218', glow: '#9ec8e0', accents: ['dust', 'bokeh', 'mote'], weather: 'none' },
  sci_future: { tint: '#0a1018', glow: '#63e6ff', accents: ['neon', 'mote', 'spark'], weather: 'none' },
  fantasy: { tint: '#120f1a', glow: '#c9a6ff', accents: ['firefly', 'ember', 'petal'], weather: 'wind' },
};

const WEATHER_TINT = {
  snow: 'rgba(210,228,255,.9)',
  rain: 'rgba(170,196,220,.55)',
  ember: 'rgba(255,150,70,.9)',
  dust: 'rgba(226,208,176,.55)',
  firefly: 'rgba(220,255,150,.95)',
  neon: 'rgba(110,230,255,.95)',
  petal: 'rgba(255,180,200,.85)',
};

/**
 * 데스크톱 와이드 배경은 미리 구운 정적 WebP 를 쓴다(SVG 애니메이션이 60fps 를 잡아먹는다).
 *  · 시대 무대 배경(images/stage/*.webp, 9:16) → 16:9 전용 와이드 아트(stage-wide, 1600x900)
 *  · 삽화(images/pool/*.svg) → 같은 그림의 16:9 래스터
 */
function wideWebp(p) {
  if (!p) return p;
  const stage = String(p).match(/^images\/stage\/([a-z-]+)\.webp$/);
  if (stage) return `images/stage/wide/stage-${stage[1]}.webp`;
  return p.includes('images/pool/')
    ? p.replace('images/pool/', 'images/stage/wide/').replace(/\.svg$/, '.webp')
    : p;
}

function rand(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

/** 시대·시나리오별 세로 무대 배경(직접 생성한 자체 이미지, WebP). */
export const STAGE_BG = {
  ancient: 'images/stage/ancient.webp',
  goryeo: 'images/stage/goryeo.webp',
  joseon: 'images/stage/joseon.webp',
  'modern-post': 'images/stage/modern-post.webp',
  'modern-print': 'images/stage/modern-print.webp',
  'modern-factory': 'images/stage/modern-factory.webp',
  'contemp-pc': 'images/stage/contemp-pc.webp',
  'contemp-studio': 'images/stage/contemp-studio.webp',
  sci: 'images/stage/sci.webp',
  fantasy: 'images/stage/fantasy.webp',
};

/** 시나리오 제목의 낱말로 가장 맞는 배경을 고른다. 없으면 시대 기본값. */
export function stageBgFor(game) {
  return artKeyFor(game);
}

/**
 * 하루의 빛을 장면 수에 맞춰 다섯 구간으로 나눈다 — 새벽 · 아침 · 한낮 · 저녁 · 밤.
 * 10장면이든 15장면이든 같은 비율로 흐른다.
 */
export function phaseFor(turn = 1, total = 10) {
  const n = Math.max(1, Number(turn) || 1);
  const t = Math.max(2, Number(total) || 10);
  const r = (Math.min(n, t) - 1) / (t - 1);
  if (r < 0.2) return 'dawn';
  if (r < 0.4) return 'morning';
  if (r < 0.6) return 'noon';
  if (r < 0.8) return 'dusk';
  return 'night';
}

/** 장면마다 조금씩 다른 카메라(줌·이동) — 같은 배경도 매 턴 새로 보인다. */
const CAM = [
  [1.05, 0, 0], [1.1, -2.2, -1], [1.07, 2, 1.2], [1.12, -1.4, 2], [1.06, 1.6, -1],
  [1.11, -3, 0.5], [1.08, 2.4, -2], [1.13, 0, 1.6], [1.07, -2, 2], [1.1, 1, 0],
];

/** 날씨 결정 — 시대 + 그 턴의 문장 + 계절. */
export function weatherFor(era, text = '', month = new Date().getMonth() + 1) {
  const t = String(text);
  if (/폭우|장대비|빗속|비가|비를|소나기|빗줄기|천둥/.test(t)) return 'rain';
  if (/눈이|눈보라|함박눈|서리|눈발/.test(t)) return 'snow';
  if (/불길|화재|횃불|불티|모닥불|잉걸/.test(t)) return 'ember';
  if (/안개|물안개|자욱/.test(t)) return 'mist';
  const winter = month === 12 || month === 1 || month === 2;
  if (era === 'sci_future') return 'neon';
  if (era === 'contemporary') return 'dust';
  if (era === 'fantasy') return month >= 6 && month <= 9 ? 'firefly' : 'snow';
  if (winter && era === 'modern_korea') return 'snow';
  if (era === 'modern_korea') return 'rain';
  if (winter) return 'snow';
  return era === 'ancient' || era === 'goryeo' ? 'dust' : 'firefly';
}

export class Stage {
  constructor(root) {
    this.root = root;
    this.sceneEl = root.querySelector('#stage-scene');
    this.canvas = root.querySelector('#stage-canvas');
    this.ctx = this.canvas?.getContext('2d') || null;
    this.fgEl = root.querySelector('#stage-fg');
    this.charEl = root.querySelector('#stage-char');
    this.flashEl = root.querySelector('#stage-flash');
    this.wipeEl = root.querySelector('#stage-wipe');
    this.canvasEl = root;
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.w = 0;
    this.h = 0;
    this.era = 'joseon';
    this.weather = 'dust';
    this.wide = window.matchMedia?.('(min-width: 768px)').matches || false;
    this.portraitSrc = '';
    this.wideSrc = '';
    this.particles = [];
    this.sprites = new Map();
    this.running = false;
    this.raf = 0;
    this.last = 0;
    this.fps = 0;
    this.frames = 0;
    this.fpsAt = 0;
    this.reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this.pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    this.critical = false;
    this.phase = '';
    this.climate = '';
    this._hb = 0;
    this._listeners = [];
    this._sceneToken = 0;
    // v12 — Three.js 디오라마(전경/중경/원경 Z축). 못 만들면 기존 2D 무대 그대로.
    this.stage3d = null;
    this.canvas3dEl = root.querySelector('#stage-3d');
    this.lookEl = root.querySelector('#stage-look');
    this.artKey = 'joseon';
    this.sceneText = '';
    this.turn = 1;
    this.onSecret = null;
    this.quiet = document.body.classList.contains('is-quiet');

    this.mountCharacter(this.charEl);
    this._bind();
    this.resize();
    this.running = true;
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    if (!this.quiet) {
      this.raf = requestAnimationFrame(this.loop);
      this.init3d();
    }
  }

  /* --------------------------- 3D 디오라마 (v12) --------------------------- */

  /** 3D 무대를 붙인다. 실패하면 null 이 오고 2D 그대로 — 빈 화면이 되지 않는다. */
  async init3d() {
    if (this.stage3d || !this.canvas3dEl || this.reduce) return;
    const dio = await createStage3D({
      canvas: this.canvas3dEl,
      surface: this.sceneEl,
      mode: 'play',
      reduce: this.reduce,
      onFallback: () => this.drop3d(),
      onSecret: () => this.onSecret?.(),
      onLook: () => this.hideLookHint(),
      onTap: (x, y) => {
        const id = this.stage3d?.hitClue?.(x, y);
        if (id) this.onClue?.(id);
      },
    });
    if (!dio) return;
    this.stage3d = dio;
    window.__stage3d = dio;
    this.root.classList.add('is-3d');
    this.sync3d();
    this.bindMoveUI();
    this.showLookHint();
  }

  /** 3D 를 접었을 때 — 정지 그림(2D)으로 조용히 되돌아간다. */
  drop3d() {
    this.stage3d = null;
    this.root.classList.remove('is-3d');
    const move = this.root.querySelector('#stage-move');
    if (move) move.hidden = true;
    if (this.canvas3dEl) this.canvas3dEl.style.opacity = '0';
    this.hideLookHint();
    window.__stage3d = null;
  }

  /** 지금까지 쌓인 장면 상태를 3D 에 한 번에 민다. */
  sync3d() {
    const s3 = this.stage3d;
    if (!s3) return;
    s3.setEra(this.era, this.artKey);
    s3.setPhase(this.phase || 'night');
    s3.setWeather(this.weather);
    s3.setScene({ text: this.sceneText, turn: this.turn });
    const img = this.root.querySelector('#scene-img');
    s3.setArt(img?.getAttribute('src') || this.portraitSrc || '');
  }

  setArtKey(key) {
    if (key) this.artKey = key;
    this.stage3d?.setEra(this.era, this.artKey);
  }

  showLookHint() {
    if (!this.lookEl) return;
    this.hideLookHint();
    this._hintShow = setTimeout(() => this.lookEl?.classList.add('is-on'), 1200);
    this._lookTimer = setTimeout(() => this.hideLookHint(), 13000);
  }

  /* ------------------------- v14: 이동 · 줌 버튼 ------------------------- */

  /** 무대 위 이동·줌 컨트롤을 3D 에 연결한다(폴백이면 숨김). */
  bindMoveUI() {
    const host = this.root.querySelector('#stage-move');
    if (!host) return;
    host.hidden = false;
    if (host.dataset.bound === '1') return;
    host.dataset.bound = '1';
    const stopHold = () => {
      clearTimeout(this._holdTimer);
      if (this._holding) {
        this.stage3d?.holdBy(this._holding, false);
        this._holding = null;
      }
    };
    host.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-move]');
      if (!btn) return;
      this.stage3d?.steer(btn.dataset.move);
      window.__sfx?.tap?.();
    });
    // 누르고 있으면 계속 걷는다 — 한 번 톡은 한 걸음.
    host.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('[data-move]');
      if (!btn) return;
      const dir = btn.dataset.move;
      if (dir === 'in' || dir === 'out' || dir === 'home') return;
      clearTimeout(this._holdTimer);
      this._holdTimer = setTimeout(() => {
        this._holding = dir;
        this.stage3d?.holdBy(dir, true);
      }, 240);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) {
      host.addEventListener(ev, stopHold);
    }
    this._moveStop = stopHold;
  }

  hideLookHint() {
    clearTimeout(this._hintShow);
    clearTimeout(this._lookTimer);
    this.lookEl?.classList.remove('is-on');
  }

  /** 숨은 연출 — 하늘과 등불이 금빛·오로라로 물든다. */
  secretAura(on = true) {
    this.stage3d?.secretAura(on);
    if (on) this.root.classList.add('is-mystic');
    else this.root.classList.remove('is-mystic');
    this.root.dataset.aura = on ? 'on' : '';
  }

  /** 숨은 연출 손가락(5번 톡)을 앱에 알린다. */
  onSecretTap(fn) {
    this.onSecret = fn;
  }

  /* ------------------- v13: 단서 핫스팟 · 줌인 조사 · 손전등 ------------------- */

  /** 이 장면의 3D 단서를 무대에 세운다. */
  setClues(list = []) {
    this.stage3d?.setClues(list);
  }

  onClueTap(fn) {
    this.onClue = fn;
  }

  /** 단서 하나로 카메라를 다가가게 한다. */
  probeClue(id) {
    return this.stage3d?.probeTo(id) || false;
  }

  releaseProbe() {
    this.stage3d?.releaseProbe();
  }

  markClueFound(id) {
    this.stage3d?.markClueFound(id);
  }

  clueScreenAll() {
    return this.stage3d?.clueScreenAll?.() || [];
  }

  /** 손전등 — 불빛은 포인터를 따라오고, 가까이 비치면 흔적이 드러난다. */
  startScan(spots) {
    const s3 = this.stage3d;
    if (!s3) return false;
    s3.startScan(spots);
    this._scanOn = true;
    if (!this._scanMove) {
      this._scanMove = (e) => this.updateScan(e.clientX ?? 0, e.clientY ?? 0);
      this._on(this.root, 'pointermove', this._scanMove, { passive: true });
      this._on(this.root, 'touchmove', (e) => {
        const t = e.touches[0];
        if (t) this.updateScan(t.clientX, t.clientY);
      }, { passive: true });
    }
    const r = this.sceneEl.getBoundingClientRect();
    this.updateScan(r.left + r.width / 2, r.top + r.height * 0.42);
    return true;
  }

  updateScan(cx, cy) {
    // 포인터 이벤트마다 투영·DOM 위치 쓰기를 하면 손전등을 끌 때 프레임이 끊긴다 —
    //  받은 자리만 적어 두고 화면에는 프레임당 한 번만 반영한다.
    this._scanPt = { x: cx, y: cy };
    if (this._scanRaf) return;
    this._scanRaf = requestAnimationFrame(() => { this._scanRaf = 0; this.flushScan(); });
  }

  /** 적어 둔 포인터 자리로 손전등과 흔적 표시를 한 번에 옮긴다. */
  flushScan() {
    const s3 = this.stage3d;
    const p = this._scanPt;
    const r = this._rect || this.measureScene();
    if (!s3 || !this._scanOn || !p || !r) return;
    const nx = ((p.x - r.left) / r.width) * 2 - 1;
    const ny = -(((p.y - r.top) / r.height) * 2 - 1);
    s3.aimTorch(nx, ny);
    this.scanPointer = { x: p.x - r.left, y: p.y - r.top };
    this.onScanMove?.(this.scanPointer, s3.scanPositions?.() || []);
  }

  scanPositions() {
    return this.stage3d?.scanPositions?.() || [];
  }

  markScanFound(id) {
    return this.stage3d?.markScanFound?.(id) || false;
  }

  stopScan() {
    this._scanOn = false;
    this.stage3d?.stopScan?.();
  }

  /** 방금 드래그였는지 — 드래그 끝의 클릭이 대사 넘김으로 새지 않게. */
  consumedDrag() {
    return this.stage3d?.look?.consumedDrag?.() || false;
  }

  /** 단서·소지품 획득, 인터랙션 성공 — 3D 광원이 크게 숨쉰다. */
  pulse(kind = 'gain') {
    this.stage3d?.pulse(kind);
  }

  /** 선택지 고를 때 살짝 다가가는 포커스 줌. */
  focusChoice(on) {
    this.stage3d?.focus(!!on);
  }

  /**
   * 무대 실루엣 — 뒷모습으로 서 있는 사람. 얼굴을 그리지 않고 윤곽 빛으로만 표정을 만든다.
   * (v9: 만화 같은 얼굴을 없애고, 그림에 녹아드는 어두운 실루엣으로 바꿨다)
   */
  mountCharacter(el) {
    if (!el || el.dataset.mounted === '1') return;
    el.dataset.mounted = '1';
    el.dataset.mood = 'calm';
    el.innerHTML = `
      <svg viewBox="0 0 200 400" fill="none" role="presentation" preserveAspectRatio="xMidYMax meet">
        <defs>
          <linearGradient id="ch-coat" x1="60" y1="100" x2="150" y2="400" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#15161a"/>
            <stop offset=".42" stop-color="#0c0d10"/>
            <stop offset="1" stop-color="#050608"/>
          </linearGradient>
          <linearGradient id="ch-rim" x1="40" y1="60" x2="86" y2="400" gradientUnits="userSpaceOnUse">
            <stop stop-color="var(--st-glow, #f0b466)" stop-opacity=".95"/>
            <stop offset=".45" stop-color="var(--st-glow, #f0b466)" stop-opacity=".35"/>
            <stop offset="1" stop-color="var(--st-glow, #f0b466)" stop-opacity="0"/>
          </linearGradient>
          <radialGradient id="ch-halo" cx=".5" cy=".5" r=".5">
            <stop stop-color="var(--st-glow, #f0b466)" stop-opacity=".2"/>
            <stop offset="1" stop-color="var(--st-glow, #f0b466)" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="ch-ground" cx=".5" cy=".5" r=".5">
            <stop stop-color="#000" stop-opacity=".75"/>
            <stop offset="1" stop-color="#000" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <ellipse cx="104" cy="392" rx="96" ry="20" fill="url(#ch-ground)"/>
        <ellipse class="ch-halo" cx="104" cy="180" rx="120" ry="180" fill="url(#ch-halo)"/>
        <g class="ch-breathe">
          <!-- 코트 -->
          <path d="M100 96 C83 96 71 105 63 119 C55 133 49 171 46 215 C43 259 41 322 41 400 L159 400 C159 322 157 259 154 215 C151 171 145 133 137 119 C129 105 117 96 100 96 Z" fill="url(#ch-coat)"/>
          <!-- 어깨 안쪽 -->
          <path d="M100 96 C90 96 82 100 76 106 C84 112 92 114 100 114 C108 114 116 112 124 106 C118 100 110 96 100 96 Z" fill="#191a1e" opacity=".75"/>
          <!-- 머리 -->
          <path d="M100 38 C86 38 76 49 76 64 C76 76 80 85 86 91 C90 95 96 97 100 97 C104 97 110 95 114 91 C120 85 124 76 124 64 C124 49 114 38 100 38 Z" fill="#080a0c"/>
          <path d="M78 60 C82 49 90 43 100 43 C110 43 118 49 122 60 C116 53 108 50 100 50 C92 50 84 53 78 60 Z" fill="#101215"/>
          <!-- 팔 -->
          <path d="M64 122 C58 152 54 192 54 234" stroke="#0a0b0e" stroke-width="15" stroke-linecap="round"/>
          <path d="M136 122 C142 152 146 192 146 234" stroke="#0e0f13" stroke-width="15" stroke-linecap="round"/>
          <!-- 가방 끈 + 가방 -->
          <path d="M80 112 L124 246" stroke="#1b1a1a" stroke-width="6"/>
          <path d="M80 112 L124 246" stroke="var(--st-glow)" stroke-width=".9" opacity=".22"/>
          <path d="M112 238 h40 a6 6 0 0 1 6 6 v30 a4 4 0 0 1 -4 4 h-44 a4 4 0 0 1 -4 -4 v-30 a6 6 0 0 1 6 -6 z" fill="#131110"/>
          <path d="M112 238 h40" stroke="#241f19" stroke-width="3"/>
          <!-- 윤곽 빛 -->
          <path d="M100 38 C86 38 76 49 76 64 C76 76 80 85 86 91" stroke="url(#ch-rim)" stroke-width="1.8" fill="none"/>
          <path d="M63 119 C55 133 49 171 46 215 C43 259 41 322 41 400" stroke="url(#ch-rim)" stroke-width="2.4" fill="none"/>
          <path d="M64 122 C58 152 54 192 54 234" stroke="url(#ch-rim)" stroke-width="1" fill="none" opacity=".5"/>
          <path d="M137 119 C145 133 151 171 154 215" stroke="var(--st-glow)" stroke-width=".8" fill="none" opacity=".18"/>
        </g>
      </svg>`;
  }

  /* ------------------------------ 수명주기 ------------------------------ */

  _on(target, type, fn, opts) {
    if (!target) return;
    target.addEventListener(type, fn, opts);
    this._listeners.push([target, type, fn, opts]);
  }

  _bind() {
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.sceneEl || this.root);
    this._on(document, 'visibilitychange', () => {
      if (document.hidden) this.stopLoop();
      else if (this.running) this.startLoop();
    });
    if (!this.reduce) {
      this._on(this.root, 'pointermove', (e) => this.point(e.clientX, e.clientY), { passive: true });
      this._on(this.root, 'touchmove', (e) => {
        const t = e.touches[0];
        if (t) this.point(t.clientX, t.clientY);
      }, { passive: true });
      if (window.DeviceOrientationEvent) {
        this._on(window, 'deviceorientation', (e) => {
          if (e.gamma == null || e.beta == null) return;
          this.pointer.tx = clamp(e.gamma / 26, -1, 1);
          this.pointer.ty = clamp((e.beta - 45) / 30, -1, 1);
        });
      }
      this._on(this.root, 'pointerleave', () => { this.pointer.tx = 0; this.pointer.ty = 0; });
    }
    this._on(document, 'pointerdown', () => window.__sfx?.unlock?.(), { once: true, passive: true });
  }

  point(x, y) {
    // 포인터가 움직일 때마다 화면을 다시 재면(layout 강제) 그 자리에서 프레임이 끊긴다 —
    // 크기가 바뀔 때만 재 두고 그 값을 쓴다.
    const r = this._rect || this.measureScene();
    if (!r || !r.width) return;
    this.pointer.tx = clamp(((x - r.left) / r.width - 0.5) * 2, -1, 1);
    this.pointer.ty = clamp(((y - r.top) / r.height - 0.5) * 2, -1, 1);
  }

  /** 무대 영역 재기 — 크기·회전이 바뀔 때만. (숨은 화면은 0 이므로 재지 않는다) */
  measureScene() {
    const r = this.sceneEl?.getBoundingClientRect();
    if (!r || r.width < 2) { this._rect = null; return null; }
    this._rect = { left: r.left, top: r.top, width: r.width, height: r.height };
    return this._rect;
  }

  resize() {
    if (!this.canvas || !this.sceneEl) return;
    const wide = window.matchMedia?.('(min-width: 768px)').matches || false;
    if (wide !== this.wide) { this.wide = wide; this.applyImg(); }
    const r = this.sceneEl.getBoundingClientRect();
    this._rect = r.width >= 2 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
    this.w = Math.max(1, Math.round(r.width));
    this.h = Math.max(1, Math.round(r.height));
    this.dpr = Math.min(this.w > 1000 ? 1 : 1.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    if (this.ctx) this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.build(this.weather);
    this.stage3d?.resize();
  }

  startLoop() {
    this.stage3d?.setPaused(false);
    if (this.raf) return;
    if (document.body.classList.contains('is-quiet')) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stopLoop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this._moveStop?.();
    this.stage3d?.setPaused(true);
  }

  destroy() {
    this.running = false;
    this.stopLoop();
    this.stage3d?.dispose?.();
    this.stage3d = null;
    this.clearCritical();
    for (const [t, ty, fn, opts] of this._listeners) t.removeEventListener(ty, fn, opts);
    this._listeners = [];
  }

  /* ------------------------------- 무대 설정 ------------------------------ */

  setEra(era) {
    this.era = PRESET[era] ? era : 'joseon';
    const p = PRESET[this.era];
    this.stage3d?.setEra(this.era, this.artKey);
    this.root.dataset.era = this.era;
    this.root.style.setProperty('--stage-glow', p.glow);
    this.root.style.setProperty('--st-glow', p.glow);
    this.root.style.setProperty('--stage-tint', p.tint);
  }

  /** 세로(모바일) 무대 배경. 한 판에 한 번. */
  setBackdrop(src, alt = '', key = '') {
    if (!src) return;
    this.portraitSrc = src;
    this.backdropAlt = alt;
    if (key) this.artKey = key;
    this.applyImg(true);
    this.stage3d?.setArt(this.root.querySelector('#scene-img')?.getAttribute('src') || src);
  }

  /** 화면 폭에 맞는 배경을 고른다 — 모바일은 세로 그림, 데스크톱은 16:9 그림. */
  applyImg(animate = false) {
    const img = this.root.querySelector('#scene-img');
    if (!img) return;
    // 데스크톱도 그 시대의 16:9 아트를 쓴다 — 장면 삽화(정사각 톤)보다 무대가 깊고 덜 답답하다.
    let want = this.wide ? wideWebp(this.portraitSrc || this.wideSrc) : (this.portraitSrc || this.wideSrc);
    if (this.wide && want && !this._wideFallback) want = wideWebp(want);
    if (img.dataset.fb !== '1') {
      img.dataset.fb = '1';
      img.addEventListener('error', () => {
        if (!this.wide || this._wideFallback) return;
        this._wideFallback = true;
        if (this.wideSrc) img.src = this.wideSrc;
      });
    }
    const mode = this.wide ? 'wide' : 'portrait';
    const changed = img.dataset.mode !== mode || img.getAttribute('src') !== want;
    if (!want || !changed) return;
    img.dataset.mode = mode;
    img.alt = this.backdropAlt || '';
    img.src = want;
    if (animate || changed) {
      this.root.classList.remove('is-scene-enter');
      void this.root.offsetWidth;
      this.root.classList.add('is-scene-enter');
    }
  }

  /**
   * 장면 전환 — 와이프·카메라·캡션. src 를 주면 그 장면으로 배경도 교체한다.
   */
  setScene({ src, alt = '', turn = 1, issue = false, caption = '', chapter = '', situation = '' } = {}) {
    const img = this.root.querySelector('#scene-img');
    const token = ++this._sceneToken;
    if (!img) return;
    const swap = () => {
      if (token !== this._sceneToken) return;
      if (src) this.wideSrc = src;
      this.applyImg();
      this.stage3d?.setArt(img.getAttribute('src') || '');
      const cam = CAM[(turn - 1) % CAM.length];
      const scale = this.wide ? Math.max(1, cam[0] - 0.05) : cam[0];
      img.style.transform = `translate(${cam[1]}%, ${cam[2]}%) scale(${scale})`;
    };
    this.wipeEl?.classList.remove('is-in');
    void this.wipeEl?.offsetWidth;
    this.root.classList.remove('is-scene-enter');
    void this.root.offsetWidth;
    this.root.classList.add('is-scene-enter');
    if (this.reduce || !this.wipeEl) {
      swap();
    } else {
      this.wipeEl.classList.add('is-in');
      setTimeout(swap, 170);
      setTimeout(() => this.wipeEl?.classList.remove('is-in'), 640);
      if (window.__sfx) window.__sfx.whoosh?.();
    }
    this.turn = turn;
    this.sceneText = `${caption || chapter || ''} ${situation || ''}`.trim();
    this.stage3d?.setScene({ text: this.sceneText, turn });
    const cap = this.root.querySelector('#scene-cap');
    if (cap) {
      // 장면 캡션 — 작품의 장면 이름이 있으면 그것을, 없으면 장(章) 표기를 쓴다.
      cap.textContent = caption || chapter || (issue ? `전환점 · ${turn}` : `${turn}장`);
      cap.classList.toggle('is-issue', !!issue);
    }
  }

  setWeather(kind) {
    const next = kind || 'dust';
    if (next === this.weather) return;
    this.weather = next;
    this.build(next);
    this.stage3d?.setWeather(next);
  }

  /** 턴에 따른 무대 조명 — 색온도·광원 위치·미세 줌을 바꾼다. */
  setPhase(turn = 1, total = 10) {
    const next = phaseFor(turn, total);
    if (next === this.phase) return;
    this.phase = next;
    this.root.dataset.phase = next;
    this.stage3d?.setPhase(next);
  }

  /** 스탯 분위기 — crisis(위기) · golden(순조) · ''(보통). */
  setClimate(kind = '') {
    const next = kind === 'crisis' || kind === 'golden' ? kind : '';
    if (next === this.climate) return;
    this.climate = next;
    if (next) this.root.dataset.climate = next;
    else delete this.root.dataset.climate;
  }

  /* ------------------------------- 파티클 -------------------------------- */

  build(weather) {
    if (!this.ctx) return;
    const area = this.w * this.h;
    const near = this.stage3d ? 0.34 : 1;
    const density = this.reduce ? 0 : Math.max(18, Math.round(clamp(Math.round(area / 14000), 28, 80) * near));
    this.particles = [];
    const p = PRESET[this.era];
    const accents = p.accents;
    for (let i = 0; i < density; i++) {
      this.particles.push(this.make(weather, true));
    }
    // 시대 고유 입자는 날씨와 별개로 조금 섞는다.
    const extra = this.reduce ? 0 : Math.round(density * 0.28);
    for (let i = 0; i < extra; i++) {
      const kind = accents[i % accents.length];
      if (kind === weather) continue;
      this.particles.push(this.make(kind, true));
    }
    this.weatherTint = WEATHER_TINT[weather] || WEATHER_TINT.dust;
  }

  make(kind, initial = false) {
    const w = this.w || 390;
    const h = this.h || 600;
    const depth = rand(0.35, 1);
    const base = {
      kind,
      x: rand(-20, w + 20),
      y: initial ? rand(-h * 0.2, h) : rand(-h * 0.25, -8),
      depth,
      vx: 0,
      vy: 0,
      r: 1,
      a: rand(0.25, 0.85),
      phase: rand(0, Math.PI * 2),
      spin: rand(-1, 1),
      life: 0,
      max: 0,
    };
    const speed = 0.4 + depth * 0.9;
    switch (kind) {
      case 'snow':
        base.r = rand(1.1, 2.9) * (0.6 + depth * 0.6);
        base.vy = rand(14, 34) * speed;
        base.vx = rand(-10, 10);
        break;
      case 'rain':
        base.vy = rand(420, 760) * (0.7 + depth * 0.35);
        base.vx = rand(-70, -30);
        base.r = rand(6, 16);
        base.a = rand(0.12, 0.34);
        base.y = initial ? rand(0, h) : rand(-h, 0);
        break;
      case 'dust':
        base.r = rand(0.7, 2.1);
        base.vy = rand(-6, 8);
        base.vx = rand(-8, 8);
        break;
      case 'ember':
        base.r = rand(1, 2.6);
        base.vy = rand(-34, -14);
        base.vx = rand(-10, 14);
        base.y = initial ? rand(0, h) : h + rand(0, 40);
        base.a = rand(0.35, 0.95);
        break;
      case 'firefly':
        base.r = rand(1.3, 2.6);
        base.vy = rand(-4, 4);
        base.vx = rand(-6, 6);
        base.a = rand(0.2, 0.9);
        base.max = rand(4, 11);
        break;
      case 'neon':
        base.r = rand(1, 2.2);
        base.vy = rand(-90, -30);
        base.vx = rand(-4, 4);
        base.y = initial ? rand(0, h) : h + rand(0, 60);
        base.a = rand(0.25, 0.8);
        base.max = rand(2, 6);
        break;
      case 'bokeh':
        base.r = rand(8, 26);
        base.vy = rand(-4, 2);
        base.vx = rand(-5, 5);
        base.a = rand(0.04, 0.14);
        break;
      case 'spark':
        base.r = rand(0.8, 1.8);
        base.vy = rand(-70, -20);
        base.vx = rand(-30, 30);
        base.y = initial ? rand(0, h) : h;
        base.a = rand(0.4, 0.9);
        base.max = rand(1, 3);
        break;
      case 'petal':
        base.r = rand(2, 4.6);
        base.vy = rand(16, 34);
        base.vx = rand(-22, 6);
        base.vy2 = 0;
        base.spin = rand(0.4, 1.6);
        break;
      case 'mist':
        base.r = rand(24, 64);
        base.vy = rand(-3, 1);
        base.vx = rand(-7, 4);
        base.a = rand(0.02, 0.06);
        break;
      default:
        base.vy = rand(4, 16);
    }
    return base;
  }

  sprite(color, size) {
    const key = `${color}|${Math.round(size)}`;
    let c = this.sprites.get(key);
    if (c) return c;
    const s = Math.max(2, Math.ceil(size * 2));
    c = document.createElement('canvas');
    c.width = s; c.height = s;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, color);
    grd.addColorStop(0.45, color.replace(/[\d.]+\)$/, '0.55)'));
    grd.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
    this.sprites.set(key, c);
    return c;
  }

  loop(now) {
    if (document.body.classList.contains('is-quiet')) { this.raf = 0; return; }
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.frames++;
    if (now - this.fpsAt > 500) {
      this.fps = Math.round((this.frames * 1000) / (now - this.fpsAt));
      this.frames = 0;
      this.fpsAt = now;
      // 느린 기기(또는 소프트웨어 렌더링)에서는 입자를 줄여 60fps 를 지킨다.
      // 3D 가 켜져 있으면 먼저 3D 품질을 낮춘다(2D 근경 입자는 그대로).
      if (this.stage3d) this.stage3d.noteFps(this.fps);
      if (this.fps < 42 && this.particles.length > 0 && now - (this._lastDrop || 0) > 2200) {
        this._drops = (this._drops || 0) + 1;
        this._lastDrop = now;
        if (this.fps < 30 && this._drops >= 2) {
          this.particles = [];
        } else if (this.particles.length > 24) {
          // 빈 배열에 length 를 주면 구멍(undefined)이 생긴다 — 개수를 줄일 때만.
          this.particles.length = Math.floor(this.particles.length * 0.72);
        }
        this.quality = (this.quality || 1) * 0.72;
      }
    }
    this.step(dt, now);
  }

  step(dt, now) {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.w;
    const h = this.h;
    // 3D 가 배경을 맡으면 2D 근경 입자는 한 프레임 걸러 그린다(같은 화면, 절반의 부하).
    //  거를 때는 지우지도 않는다 — 지우고 넘기면 입자가 30Hz 로 깜박인다(이전 그림을 그대로 둔다).
    if (this.stage3d) {
      this._fxPhase = ((this._fxPhase || 0) + 1) % 2;
      if (this._fxPhase === 0) return;
    }
    ctx.clearRect(0, 0, w, h);

    // 패럴랙스 — 목표값으로 부드럽게 따라간다.
    this.pointer.x += (this.pointer.tx - this.pointer.x) * 0.08;
    this.pointer.y += (this.pointer.ty - this.pointer.y) * 0.08;
    const px = this.pointer.x;
    const py = this.pointer.y;
    // 값이 실제로 움직였을 때만 스타일을 건드린다(가만히 있을 때 매 프레임 스타일 무효화를 막는다).
    if (Math.abs(px - (this._pxSet ?? 9)) > 0.004 || Math.abs(py - (this._pySet ?? 9)) > 0.004) {
      this._pxSet = px;
      this._pySet = py;
      this.root.style.setProperty('--px', px.toFixed(3));
      this.root.style.setProperty('--py', py.toFixed(3));
      this.root.style.setProperty('--tiltx', (py * -2.2).toFixed(2) + 'px');
      this.root.style.setProperty('--tilty', (px * 2.2).toFixed(2) + 'px');
    }

    if (this.reduce) return;

    const wind = Math.sin(now / 4200) * 0.6 + 0.4;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p) continue;
      p.life += dt;
      const depth = p.depth;
      switch (p.kind) {
        case 'snow':
          p.x += (p.vx + Math.sin(p.life * 1.1 + p.phase) * 14) * dt + wind * 8 * dt;
          p.y += p.vy * dt;
          break;
        case 'rain':
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          break;
        case 'dust':
          p.x += (p.vx + Math.sin(p.life * 0.5 + p.phase) * 6) * dt;
          p.y += p.vy * dt;
          break;
        case 'ember':
          p.x += (p.vx + Math.sin(p.life * 1.6 + p.phase) * 12) * dt;
          p.y += p.vy * dt;
          break;
        case 'firefly':
          p.x += (p.vx + Math.sin(p.life * 0.9 + p.phase) * 16) * dt;
          p.y += (p.vy + Math.cos(p.life * 0.7 + p.phase) * 12) * dt;
          break;
        case 'neon':
        case 'spark':
          p.x += (p.vx + Math.sin(p.life * 2 + p.phase) * 8) * dt;
          p.y += p.vy * dt;
          break;
        case 'bokeh':
        case 'mist':
          p.x += (p.vx + Math.sin(p.life * 0.3 + p.phase) * 4) * dt;
          p.y += p.vy * dt;
          break;
        case 'petal':
          p.x += (p.vx + Math.sin(p.life * 1.2 + p.phase) * 20) * dt;
          p.y += p.vy * dt;
          break;
        default:
          p.y += p.vy * dt;
      }
      const off = (p.depth - 0.6) * 10;
      p.x += (px * -off) * dt * 6;
      p.y += (py * -off) * dt * 6;

      // 화면 밖으로 나가면 반대편에서 다시 넣는다.
      if (p.y > h + 30 || (p.kind !== 'rain' && p.y < -40)) {
        p.y = p.kind === 'rain' ? -20 : (p.kind === 'ember' || p.kind === 'neon' || p.kind === 'spark' ? h + 20 : -20);
        p.x = rand(-20, w + 20);
      }
      if (p.x < -40) p.x = w + 20;
      if (p.x > w + 40) p.x = -20;

      const alpha = p.a * (p.kind === 'firefly' || p.kind === 'ember' || p.kind === 'neon' || p.kind === 'spark'
        ? 0.55 + 0.45 * Math.sin(now / 600 + p.phase)
        : 1);
      if (alpha <= 0.01) continue;

      if (p.kind === 'rain') {
        ctx.strokeStyle = `rgba(190,214,235,${alpha})`;
        ctx.lineWidth = 0.8 + depth * 0.8;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx * 0.018, p.y + p.r);
        ctx.stroke();
      } else if (p.kind === 'petal') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.life * p.spin + p.phase);
        ctx.fillStyle = `rgba(255,186,206,${alpha})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r, p.r * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        const color = p.kind === 'snow' ? `rgba(225,238,255,${alpha})`
          : p.kind === 'ember' ? `rgba(255,150,70,${alpha})`
            : p.kind === 'firefly' ? `rgba(214,255,150,${alpha})`
              : p.kind === 'neon' ? `rgba(110,230,255,${alpha})`
                : p.kind === 'spark' ? `rgba(190,245,255,${alpha})`
                  : p.kind === 'bokeh' ? `rgba(255,226,180,${alpha})`
                    : p.kind === 'mist' ? `rgba(210,220,230,${alpha})`
                      : `rgba(232,216,186,${alpha})`;
        const sp = this.sprite(color, p.r * (p.kind === 'bokeh' ? 2.4 : 2.2));
        const size = p.r * (p.kind === 'bokeh' ? 4.8 : 2.2);
        ctx.drawImage(sp, p.x - size / 2, p.y - size / 2, size, size);
      }
    }
  }

  /* ------------------------------- 연출 --------------------------------- */

  shake(power = 1) {
    if (this.reduce) return;
    const el = this.sceneEl;
    if (!el) return;
    el.classList.remove('is-shaking');
    void el.offsetWidth;
    el.style.setProperty('--shake', String(Math.min(3, power)));
    el.classList.add('is-shaking');
    setTimeout(() => el.classList.remove('is-shaking'), 620);
  }

  flash(color = 'gold', ms = 420) {
    const el = this.flashEl;
    if (!el || this.reduce) return;
    el.dataset.color = color;
    el.classList.remove('is-on');
    void el.offsetWidth;
    el.classList.add('is-on');
    setTimeout(() => el.classList.remove('is-on'), ms);
  }

  react(kind) {
    const el = this.charEl;
    if (!el) return;
    el.classList.remove('is-react-gain', 'is-react-loss', 'is-react-hit');
    void el.offsetWidth;
    if (kind === 'gain') { el.classList.add('is-react-gain'); this.setMood('joy', 2200); }
    else if (kind === 'loss') { el.classList.add('is-react-loss'); this.setMood('tense', 2000); }
    else if (kind === 'hit') { el.classList.add('is-react-hit'); this.setMood('tense', 1400); }
    setTimeout(() => el.classList?.remove('is-react-gain', 'is-react-loss', 'is-react-hit'), 900);
  }

  /**
   * 표정·자세 3단 — calm(평온) · tense(위기/긴장) · joy(환희/성공).
   * ms 를 주면 그 시간 뒤 calm 으로 돌아간다.
   */
  setMood(mood = 'calm', ms = 0) {
    const el = this.charEl;
    if (!el) return;
    const next = ['calm', 'tense', 'joy'].includes(mood) ? mood : 'calm';
    el.dataset.mood = next;
    clearTimeout(this._moodTimer);
    if (ms > 0 && next !== 'calm') {
      this._moodTimer = setTimeout(() => { if (el.dataset.mood === next) el.dataset.mood = 'calm'; }, ms);
    }
  }

  get mood() { return this.charEl?.dataset.mood || 'calm'; }

  /** 체력 25 이하 — 화면 가장자리가 심장박동처럼 붉어진다. */
  setCritical(on) {
    const next = !!on;
    if (next === this.critical) return;
    this.critical = next;
    document.body.classList.toggle('is-critical', next);
    if (next) this.pulse();
    else this.clearCritical();
  }

  pulse() {
    this.clearCritical();
    if (!this.critical) return;
    const beat = () => {
      if (!this.critical) return;
      document.body.classList.add('is-beat');
      setTimeout(() => document.body.classList.remove('is-beat'), 380);
      if (window.__sfx?.enabled) window.__sfx.heartbeat?.(0.85);
    };
    beat();
    this._hb = setInterval(beat, 1650);
  }

  clearCritical() {
    if (this._hb) clearInterval(this._hb);
    this._hb = 0;
    document.body.classList.remove('is-beat');
  }
}
