/**
 * stage.js — 2.5D 무대 엔진.
 *
 *  · 배경 이미지 위에 Canvas 파티클(눈·비·먼지·불티·반딧불·네온)을 60fps 로 뿌린다.
 *  · 포인터·터치·기울기에 반응하는 다층 패럴랙스(배경 < 실루엣 < 전경).
 *  · 장면 전환 와이프, 성공 섬광, 실패 셰이크, 위험(체력 25 이하) 심장박동 비네팅.
 *  · prefers-reduced-motion 이면 모든 움직임을 끄고 정지 화면으로 둔다.
 *  · 오디오 파일 없음. 파티클 스프라이트는 오프스크린 캔버스에 한 번만 그린다.
 */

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
  const t = `${game?.era_title || ''} ${game?.era_visual_style || ''}`;
  if (/우체국|편지|집배원/.test(t)) return 'modern-post';
  if (/인쇄|활판|활자/.test(t)) return 'modern-print';
  if (/공장|야간 반장|수출/.test(t)) return 'modern-factory';
  if (/PC통신|모뎀|동호회/.test(t)) return 'contemp-pc';
  if (/자취|인턴|원룸/.test(t)) return 'contemp-studio';
  if (/궤도|데이터|2086/.test(t)) return 'sci';
  if (/폐허|왕국|기사/.test(t)) return 'fantasy';
  if (/개경|고려|시전/.test(t)) return 'goryeo';
  if (/삼국|낙랑|철 장수/.test(t)) return 'ancient';
  if (/장시|보부상|필방|조선/.test(t)) return 'joseon';
  const era = game?.visual_era;
  if (era === 'sci_future') return 'sci';
  if (era === 'modern_korea') return 'modern-post';
  if (era === 'contemporary') return 'contemp-studio';
  return era && STAGE_BG[era] ? era : 'joseon';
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
    this._hb = 0;
    this._listeners = [];
    this._sceneToken = 0;

    this.mountCharacter(this.charEl);
    this._bind();
    this.resize();
    this.running = true;
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  /** 실루엣 캐릭터를 한 번만 붙인다. 뒤에서 빛을 받는 여행자. */
  mountCharacter(el) {
    if (!el || el.dataset.mounted === '1') return;
    el.dataset.mounted = '1';
    el.dataset.mood = 'calm';
    el.innerHTML = `
      <svg viewBox="0 0 300 260" fill="none" role="presentation" preserveAspectRatio="xMidYMax meet">
        <defs>
          <linearGradient id="ch-cloak" x1="80" y1="90" x2="230" y2="260">
            <stop offset="0" stop-color="#2c2a28"/>
            <stop offset=".45" stop-color="#17171a"/>
            <stop offset="1" stop-color="#080a0e"/>
          </linearGradient>
          <linearGradient id="ch-rim" x1="0" y1="0" x2="1" y2="1">
            <stop stop-color="var(--st-glow, #f0b466)" stop-opacity=".95"/>
            <stop offset=".5" stop-color="var(--st-glow, #f0b466)" stop-opacity=".22"/>
            <stop offset="1" stop-color="var(--st-glow, #f0b466)" stop-opacity="0"/>
          </linearGradient>
          <radialGradient id="ch-halo" cx=".5" cy=".5" r=".5">
            <stop stop-color="var(--st-glow, #f0b466)" stop-opacity=".26"/>
            <stop offset="1" stop-color="var(--st-glow, #f0b466)" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <ellipse class="ch-rim" cx="150" cy="150" rx="120" ry="110" fill="url(#ch-halo)"/>
        <g class="ch-breathe">
          <path d="M150 106 C118 106 100 114 86 132 C68 154 54 202 46 268 L254 268 C246 202 232 154 214 132 C200 114 182 106 150 106 Z" fill="url(#ch-cloak)"/>
          <path d="M86 132 C72 156 60 206 54 268 L110 268 C112 206 118 162 128 140 Z" fill="#1e1c1c"/>
          <path d="M214 132 C228 156 240 206 246 268 L190 268 C188 206 182 162 172 140 Z" fill="#0c0f13"/>
          <path d="M108 156 C102 188 99 224 98 268" stroke="#05070a" stroke-width="2.2" opacity=".55"/>
          <path d="M192 156 C198 188 201 224 202 268" stroke="#05070a" stroke-width="2.2" opacity=".55"/>
          <path d="M150 20 C131 20 116 30 110 47 C104 64 106 88 118 103 C129 116 171 116 182 103 C194 88 196 64 190 47 C184 30 169 20 150 20 Z" fill="#090a0c"/>
          <path d="M104 76 C97 94 99 116 110 132 L122 120 C112 106 109 92 113 78 Z" fill="#07090c"/>
          <path d="M129 100 C137 114 163 114 171 100 C162 94 138 94 129 100 Z" fill="#04050a"/>
          <path d="M118 98 C131 110 169 110 182 98" stroke="#1b222b" stroke-width="2" fill="none" opacity=".9"/>

          <!-- 표정 3단: 평온 · 위기 · 환희 (같은 실루엣 위에 빛으로만 그린다) -->
          <g class="ch-face ch-face--calm">
            <path d="M130 72 q7 -4 13 0" stroke="var(--ch-eye, #f0c07a)" stroke-width="2.6" stroke-linecap="round" opacity=".95"/>
            <path d="M157 72 q7 -4 13 0" stroke="var(--ch-eye, #f0c07a)" stroke-width="2.6" stroke-linecap="round" opacity=".95"/>
            <path d="M142 89 q8 2.5 16 0" stroke="var(--ch-eye, #f0c07a)" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>
          </g>
          <g class="ch-face ch-face--tense">
            <path d="M129 76 l15 -5" stroke="#ff9a6a" stroke-width="3" stroke-linecap="round"/>
            <path d="M171 76 l-15 -5" stroke="#ff9a6a" stroke-width="3" stroke-linecap="round"/>
            <path d="M142 91 q8 -3 16 0" stroke="#ff9a6a" stroke-width="2" stroke-linecap="round" opacity=".8"/>
            <path d="M112 58 q-6 12 -2 24" stroke="#ff7a52" stroke-width="2" opacity=".5"/>
            <path d="M188 58 q6 12 2 24" stroke="#ff7a52" stroke-width="2" opacity=".5"/>
          </g>
          <g class="ch-face ch-face--joy">
            <path d="M130 75 q6.5 -9 13 0" stroke="#ffe2a6" stroke-width="3" stroke-linecap="round"/>
            <path d="M157 75 q6.5 -9 13 0" stroke="#ffe2a6" stroke-width="3" stroke-linecap="round"/>
            <path d="M140 87 q10 9 20 0" stroke="#ffe2a6" stroke-width="2.4" stroke-linecap="round"/>
            <path d="M150 30 q14 -14 28 -2" stroke="#ffe2a6" stroke-width="1.6" opacity=".45"/>
            <path d="M150 30 q-14 -14 -28 -2" stroke="#ffe2a6" stroke-width="1.6" opacity=".45"/>
          </g>
          <path d="M121 110 L150 154 L179 110" stroke="#2a2724" stroke-width="8" fill="none" stroke-linecap="round"/>
          <path d="M94 138 L208 254" stroke="#2c2519" stroke-width="9"/>
          <path d="M94 138 L208 254" stroke="var(--st-glow)" stroke-width="1.3" opacity=".45"/>
          <path d="M198 230 h52 a6 6 0 0 1 6 6 v30 h-64 v-30 a6 6 0 0 1 6 -6 z" fill="#241e14" opacity=".92"/>
          <path d="M107 68 C107 42 124 22 150 22" stroke="var(--st-glow, #f0b466)" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".75"/>
          <path d="M107 68 C107 42 124 22 150 22" stroke="url(#ch-rim)" stroke-width="6" fill="none" stroke-linecap="round" opacity=".5"/>
          <path d="M104 76 C97 94 99 116 110 132" stroke="url(#ch-rim)" stroke-width="2.2" fill="none" opacity=".7"/>
          <path d="M86 132 C68 154 54 202 46 268" stroke="url(#ch-rim)" stroke-width="3" fill="none" opacity=".9"/>
          <path d="M214 132 C232 154 246 202 254 268" stroke="url(#ch-rim)" stroke-width="1.2" fill="none" opacity=".22"/>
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
    const r = this.sceneEl?.getBoundingClientRect();
    if (!r || !r.width) return;
    this.pointer.tx = clamp(((x - r.left) / r.width - 0.5) * 2, -1, 1);
    this.pointer.ty = clamp(((y - r.top) / r.height - 0.5) * 2, -1, 1);
  }

  resize() {
    if (!this.canvas || !this.sceneEl) return;
    const wide = window.matchMedia?.('(min-width: 768px)').matches || false;
    if (wide !== this.wide) { this.wide = wide; this.applyImg(); }
    const r = this.sceneEl.getBoundingClientRect();
    this.w = Math.max(1, Math.round(r.width));
    this.h = Math.max(1, Math.round(r.height));
    this.dpr = Math.min(this.w > 1000 ? 1 : 1.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    if (this.ctx) this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.build(this.weather);
  }

  startLoop() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stopLoop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  destroy() {
    this.running = false;
    this.stopLoop();
    this.clearCritical();
    for (const [t, ty, fn, opts] of this._listeners) t.removeEventListener(ty, fn, opts);
    this._listeners = [];
  }

  /* ------------------------------- 무대 설정 ------------------------------ */

  setEra(era) {
    this.era = PRESET[era] ? era : 'joseon';
    const p = PRESET[this.era];
    this.root.dataset.era = this.era;
    this.root.style.setProperty('--stage-glow', p.glow);
    this.root.style.setProperty('--st-glow', p.glow);
    this.root.style.setProperty('--stage-tint', p.tint);
  }

  /** 세로(모바일) 무대 배경. 한 판에 한 번. */
  setBackdrop(src, alt = '') {
    if (!src) return;
    this.portraitSrc = src;
    this.backdropAlt = alt;
    this.applyImg(true);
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
  setScene({ src, alt = '', turn = 1, issue = false } = {}) {
    const img = this.root.querySelector('#scene-img');
    const token = ++this._sceneToken;
    if (!img) return;
    const swap = () => {
      if (token !== this._sceneToken) return;
      if (src) this.wideSrc = src;
      this.applyImg();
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
    const cap = this.root.querySelector('#scene-cap');
    if (cap) {
      cap.textContent = issue ? `이슈 · ${turn}턴` : `${turn}턴`;
      cap.classList.toggle('is-issue', !!issue);
    }
  }

  setWeather(kind) {
    const next = kind || 'dust';
    if (next === this.weather) return;
    this.weather = next;
    this.build(next);
  }

  /* ------------------------------- 파티클 -------------------------------- */

  build(weather) {
    if (!this.ctx) return;
    const area = this.w * this.h;
    const density = this.reduce ? 0 : clamp(Math.round(area / 14000), 28, 80);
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
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
    this.last = now;
    this.frames++;
    if (now - this.fpsAt > 500) {
      this.fps = Math.round((this.frames * 1000) / (now - this.fpsAt));
      this.frames = 0;
      this.fpsAt = now;
      // 느린 기기(또는 소프트웨어 렌더링)에서는 입자를 줄여 60fps 를 지킨다.
      if (this.fps < 42 && this.particles.length > 0 && now - (this._lastDrop || 0) > 2200) {
        this._drops = (this._drops || 0) + 1;
        this._lastDrop = now;
        if (this.fps < 30 && this._drops >= 2) {
          this.particles = [];
        } else {
          this.particles.length = Math.max(24, Math.floor(this.particles.length * 0.72));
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
    ctx.clearRect(0, 0, w, h);

    // 패럴랙스 — 목표값으로 부드럽게 따라간다.
    this.pointer.x += (this.pointer.tx - this.pointer.x) * 0.08;
    this.pointer.y += (this.pointer.ty - this.pointer.y) * 0.08;
    const px = this.pointer.x;
    const py = this.pointer.y;
    this.root.style.setProperty('--px', px.toFixed(3));
    this.root.style.setProperty('--py', py.toFixed(3));
    this.root.style.setProperty('--tiltx', (py * -2.2).toFixed(2) + 'px');
    this.root.style.setProperty('--tilty', (px * 2.2).toFixed(2) + 'px');

    if (this.reduce) return;

    const wind = Math.sin(now / 4200) * 0.6 + 0.4;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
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
